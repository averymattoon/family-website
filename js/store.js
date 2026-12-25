/* Where everything is saved. Pages only use Hub.store and Hub.auth.

   A record is { id, updatedAt, ...anything }. A collection is a name such as
   "posts" or "recipes"; new ones need no setup. If a record has a `photos`
   list, new photos in it are filed for you. */
window.Hub = { pages: [] };

(function () {
  const shared = !!(CONFIG.supabaseUrl && CONFIG.supabaseKey);

  // ---- Saved in this browser ----
  const local = (() => {
    let db;
    const run = (mode, fn) => new Promise((ok, no) => {
      const t = db.transaction("items", mode), out = fn(t.objectStore("items"));
      t.oncomplete = () => ok(out && out.result);
      t.onerror = t.onabort = () => no(t.error);
    });
    return {
      async loadAll() {
        db = db || await new Promise((ok, no) => {
          const r = indexedDB.open("family-site", 1);
          r.onupgradeneeded = () => r.result.createObjectStore("items");
          r.onsuccess = () => ok(r.result);
          r.onerror = () => no(r.error);
        });
        return run("readonly", (s) => s.getAll());
      },
      put: (c, items) => run("readwrite", (s) => { items.forEach((item) => s.put({ collection: c, item }, c + "/" + item.id)); }),
      del: (c, id) => run("readwrite", (s) => s.delete(c + "/" + id)),
    };
  })();

  // ---- Shared through Supabase ----
  const cloud = shared && (() => {
    const sb = supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, { auth: { detectSessionInUrl: false } });
    const must = ({ data, error }) => { if (error) throw error; return data; };
    const urls = new Map();
    return {
      sb,
      async loadAll() {
        const out = [], size = 1000;
        for (let from = 0; ; from += size) {
          const rows = must(await sb.from("records").select("collection,data").order("collection").order("id").range(from, from + size - 1));
          rows.forEach((r) => out.push({ collection: r.collection, item: r.data }));
          if (rows.length < size) return out;
        }
      },
      async put(c, items) {
        for (let i = 0; i < items.length; i += 500)
          must(await sb.from("records").upsert(items.slice(i, i + 500).map((item) => ({ collection: c, id: item.id, data: item, updated_at: new Date().toISOString() }))));
      },
      del: async (c, id) => must(await sb.from("records").delete().eq("collection", c).eq("id", id)),
      async addPhoto(dataUrl) {
        const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (x) => x.charCodeAt(0));
        const name = crypto.randomUUID() + ".jpg";
        must(await sb.storage.from("photos").upload(name, new Blob([bytes], { type: "image/jpeg" }), { contentType: "image/jpeg" }));
        return "photo:" + name;
      },
      async dropPhotos(refs) { await sb.storage.from("photos").remove(refs.map((r) => r.slice(6))); },
      // Private photos are shown through links that expire after a day.
      photoUrl(ref) {
        const hit = urls.get(ref);
        if (hit && hit.until > Date.now()) return hit.url;
        const url = sb.storage.from("photos").createSignedUrl(ref.slice(6), 86400).then((r) => must(r).signedUrl);
        url.catch(() => urls.delete(ref));
        urls.set(ref, { url, until: Date.now() + 8e7 });
        return url;
      },
    };
  })();

  const backend = cloud || local;
  let cache = {}, persistent = true, writes = 0;
  const listeners = [];
  const bucket = (c) => (cache[c] = cache[c] || new Map());
  const changed = () => listeners.forEach((f) => f());
  const fill = (rows) => { cache = {}; rows.forEach((r) => bucket(r.collection).set(r.item.id, r.item)); };
  const snapshot = () => JSON.stringify(Object.keys(cache).sort().map((c) => [c, [...cache[c].values()].sort((a, b) => (a.id < b.id ? -1 : 1))]));
  // A photo file goes only when nothing else still uses it
  const unused = (refs) => { const kept = new Set(Object.values(cache).flatMap((b) => [...b.values()].flatMap(filed))); return refs.filter((r) => !kept.has(r)); };
  const filed = (i) => ((i && i.photos) || []).filter((p) => p.startsWith("photo:"));

  let running = 0; // saves and helper calls that haven't finished
  async function write(fn) {
    writes++; running++;
    if (!persistent) return;
    try { await fn(); }
    catch (e) {
      console.error(e);
      Hub.toast(shared ? "That didn't save. Check your connection and try again." : "That didn't save. This browser may be out of storage space.");
      throw e;
    } finally { writes++; running--; }
  }

  // Tidies data saved by the first version of the site
  async function upgrade() {
    const seen = Hub.store.get("meta", "seeded");
    if (seen && seen.v === 2) return;
    const hadSamples = !seen || Hub.store.hasSamples();
    for (const c of Object.keys(cache)) for (const i of Hub.store.list(c)) {
      if (i.sample) { await Hub.store.remove(c, i.id, true); continue; }
      const n = JSON.parse(JSON.stringify(i).replaceAll('"brother"', '"ryland"'));
      const { hearts, comments, wanted, boughtBy, ...rest } = n;
      if (c === "meta" || c === "vault") continue;
      for (const by of hearts || []) await Hub.store.save("hearts", { id: `${n.id}_${by}`, post: n.id, by }, true);
      for (const k of comments || []) await Hub.store.save("comments", { post: n.id, ...k }, true);
      for (const by of wanted || []) await Hub.store.save("wants", { id: `${n.id}_${by}`, recipe: n.id, by }, true);
      if (boughtBy) await Hub.store.save("purchases", { id: n.id, for: n.for, by: boughtBy }, true);
      await Hub.store.save(c, rest, true);
    }
    if (Hub.me() === "brother") Hub.setMe("ryland");
    const s = hadSamples && window.SAMPLE ? window.SAMPLE() : {};
    for (const c in s) await Hub.store.saveMany(c, s[c].map((i) => ({ ...i, sample: true })), true);
    await Hub.store.save("meta", { id: "seeded", v: 2 }, true);
  }

  Hub.store = {
    shared,
    privacy: false,
    get persistent() { return persistent; },
    async start() {
      if (shared) {
        fill(await backend.loadAll());
        const r = await cloud.sb.rpc("privacy_ready");
        this.privacy = r.data === true; // set up by supabase/4-private.sql
        return;
      }
      try { fill(await backend.loadAll()); } catch (e) { persistent = false; } // private window: memory only
      await upgrade();
    },
    // Picks up what other people changed. Skipped if something was saved meanwhile.
    async refresh() {
      if (!shared) return;
      const w = writes, rows = await backend.loadAll();
      if (w !== writes) return;
      const before = snapshot();
      fill(rows);
      if (snapshot() !== before) changed();
    },
    list: (c) => [...bucket(c).values()],
    get: (c, id) => bucket(c).get(id),
    async saveMany(c, items, quiet) {
      const recs = items.map((i) => ({ ...i, id: i.id || crypto.randomUUID(), updatedAt: (i.sample && i.updatedAt) || Date.now() }));
      const gone = [];
      await write(async () => {
        if (backend.addPhoto) for (const r of recs) if (r.photos) {
          r.photos = await Promise.all(r.photos.map((p) => (p.startsWith("data:image/jpeg") ? backend.addPhoto(p) : p)));
          gone.push(...filed(bucket(c).get(r.id)).filter((p) => !r.photos.includes(p)));
        }
        await backend.put(c, recs);
      });
      recs.forEach((r) => bucket(c).set(r.id, r));
      const drop = unused(gone);
      if (drop.length) backend.dropPhotos(drop);
      if (!quiet) changed();
      return recs;
    },
    save: async (c, item, quiet) => (await Hub.store.saveMany(c, [item], quiet))[0],
    async remove(c, id, quiet) {
      const held = filed(bucket(c).get(id));
      await write(() => backend.del(c, id));
      bucket(c).delete(id);
      const drop = unused(held);
      if (drop.length && backend.dropPhotos) backend.dropPhotos(drop);
      if (!quiet) changed();
    },
    // Adds or removes a one-person mark, such as a heart
    toggle(c, rec) { return this.get(c, rec.id) ? this.remove(c, rec.id) : this.save(c, rec); },
    hasSamples: (cs) => (cs || Object.keys(cache)).some((c) => [...bucket(c).values()].some((i) => i.sample)),
    async clearSamples(cs) {
      for (const c of cs || Object.keys(cache)) for (const i of this.list(c)) if (i.sample) await this.remove(c, i.id, true);
      changed();
    },
    // Runs a helper that lives in Supabase, for jobs that need a private key
    async helper(name, body) {
      running++;
      try { return await this.callHelper(name, body); } finally { running--; }
    },
    busy: () => running > 0,
    async callHelper(name, body) {
      const call = () => cloud.sb.functions.invoke(name, { body });
      let { data, error } = await call();
      if (error && error.context && error.context.status === 401) {
        // The helper didn't accept this sign-in. Renew it and try once more.
        const renewed = await cloud.sb.auth.refreshSession();
        const no = renewed.error && renewed.error.status;
        if (no >= 400 && no < 500 && no !== 429) {
          // It really has ended, so clear it and go back to the sign-in page instead of failing
          await cloud.sb.auth.signOut({ scope: "local" });
          try { sessionStorage.setItem("signin-note", "1"); } catch (e) { /* no note */ }
          location.reload();
          return new Promise(() => {});
        }
        if (renewed.error) throw Object.assign(new Error("signin"), { signin: true });
        ({ data, error } = await call());
        if (error && error.context && error.context.status === 401) throw Object.assign(new Error("signin"), { signin: true });
      }
      if (error) throw error;
      return data;
    },
    photoUrl: (p) => (p.startsWith("photo:") && backend.photoUrl ? backend.photoUrl(p) : p),
    // Saved passwords stay out: a backup is a plain file that could end up anywhere.
    export: () => JSON.stringify({ familySite: 2, saved: new Date().toISOString(),
      data: Object.fromEntries(Object.keys(cache).filter((c) => c !== "meta" && c !== "logins").map((c) => [c, [...cache[c].values()].filter((i) => !i.sample)])) }),
    async import(text) {
      const b = JSON.parse(text);
      if (!b.familySite || typeof b.data !== "object") throw new Error("Not a backup file");
      if (!shared) await this.clearSamples(Object.keys(b.data));
      for (const c in b.data) {
        if (c === "purchases" && shared) continue; // only the buyer may record one
        // An old backup never makes something private visible again
        await this.saveMany(c, b.data[c].filter((i) => i.seenBy || !(this.get(c, i.id) || {}).seenBy), true);
      }
      changed();
    },
    onChange: (f) => listeners.push(f),
  };

  // ---- Who is here ----
  let person = null, mem = null;
  Hub.auth = {
    async check() { // "ready", "signin", or "unlinked"
      if (!shared) return "ready";
      const { data, error } = await cloud.sb.auth.getSession();
      // Not being able to renew because there's no signal isn't the same as being signed out
      if (!data.session && error && !(error.status >= 400 && error.status < 500 && error.status !== 429)) throw Object.assign(new Error("offline"), { offline: true });
      if (!data.session) return "signin";
      const r = await cloud.sb.from("members").select("person").eq("user_id", data.session.user.id).maybeSingle();
      if (r.error) throw r.error;
      person = r.data && r.data.person;
      return person ? "ready" : "unlinked";
    },
    async signIn(email, password) { const { error } = await cloud.sb.auth.signInWithPassword({ email, password }); if (error) throw error; },
    async signOut() { await cloud.sb.auth.signOut({ scope: "local" }); location.reload(); },
    async setPassword(password) { const { error } = await cloud.sb.auth.updateUser({ password }); if (error) throw error; },
  };
  Hub.me = () => { if (shared) return person; try { return localStorage.getItem("me") || null; } catch (e) { return mem; } };
  Hub.setMe = (id) => { mem = id; try { localStorage.setItem("me", id); } catch (e) { /* memory only */ } };
})();
