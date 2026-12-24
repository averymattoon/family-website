/* Family passwords.
   One family passphrase -> PBKDF2 (600,000 rounds, SHA-256) -> AES-256-GCM.
   Only the scrambled result is ever saved. The passphrase is never stored,
   and nobody, including whoever runs the site, can recover it. */
(function () {
  const { h, icon, button, form, store } = Hub;
  const ROUNDS = 600000, MIN = 14;
  let key = null, salt = null, items = null, timer = null;
  let shownPw = new Set();
  let trusted = false, tried = false;

  // "Keep it open on this device": the browser holds on to a key that can't be
  // copied out of it. The database still only has the scrambled version.
  const device = async (mode, fn) => {
    const db = await new Promise((ok, no) => { const q = indexedDB.open("family-key", 1); q.onupgradeneeded = () => q.result.createObjectStore("k"); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    try { return await new Promise((ok, no) => { const t = db.transaction("k", mode), out = fn(t.objectStore("k")); t.oncomplete = () => ok(out.result); t.onerror = () => no(t.error); }); }
    finally { db.close(); }
  };
  const remember = async () => { try { await device("readwrite", (s) => s.put({ key, salt }, "key")); trusted = true; clearTimeout(timer); } catch (e) { trusted = false; touch(); } };
  const forget = async () => { trusted = false; try { await device("readwrite", (s) => s.delete("key")); } catch (e) { /* nothing kept */ } };
  async function reopen() {
    tried = true;
    try {
      const k = await device("readonly", (s) => s.get("key"));
      if (!k) return;
      items = await openBox(k.key); key = k.key; salt = k.salt; trusted = true;
      Hub.refresh();
    } catch (e) { await forget(); } // the passphrase was changed elsewhere
  }
  const signOut = Hub.auth.signOut;
  Hub.auth.signOut = async () => { await forget(); return signOut(); };

  const b64 = (buf) => { let s = ""; new Uint8Array(buf).forEach((x) => (s += String.fromCharCode(x))); return btoa(s); };
  const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  async function derive(pass, slt, rounds) {
    const raw = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: slt, iterations: rounds }, raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function saveBox(list, k = key, s = salt) {
    const iv = crypto.getRandomValues(new Uint8Array(12)); // a fresh one every save
    const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(JSON.stringify(list)));
    await store.save("vault", { id: "box", v: 1, rounds: ROUNDS, salt: b64(s), iv: b64(iv), data: b64(data) }, true);
    items = list; key = k; salt = s;
    Hub.refresh();
  }
  const openBox = async (k) => {
    const box = store.get("vault", "box");
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: un64(box.iv) }, k, un64(box.data))));
  };
  // Start from the newest saved copy, so two people adding logins don't undo each other
  async function change(fn) {
    await store.refresh();
    let now;
    try { now = await openBox(key); }
    catch (e) { await forget(); lock(); throw new Error("passphrase changed"); }
    await saveBox(fn(now));
  }
  async function unlock(pass, stay) {
    const box = store.get("vault", "box");
    const s = un64(box.salt);
    const k = await derive(pass, s, box.rounds);
    items = await openBox(k); key = k; salt = s;
    if (stay) await remember(); else touch();
    Hub.refresh();
  }
  function lock() {
    key = salt = items = null; shownPw = new Set(); clearTimeout(timer);
    document.querySelectorAll("dialog.vault-dialog").forEach((d) => d.close());
    if (location.hash === "#vault") Hub.refresh();
  }
  const touch = () => { if (key && !trusted) { clearTimeout(timer); timer = setTimeout(lock, CONFIG.vaultLockMinutes * 6e4); } };
  ["click", "keydown"].forEach((e) => addEventListener(e, touch));

  const sorted = () => [...items].sort((a, b) => a.name.localeCompare(b.name));

  function edit(x) {
    form({
      title: x ? "Edit login" : "Add a login", value: x, saveLabel: "Save login",
      fields: [
        { key: "name", label: "What's it for?", required: true, help: "Like Netflix or the electric company." },
        { key: "user", label: "Username or email" },
        { key: "pass", label: "Password", required: true },
        { key: "url", label: "Website" },
        { key: "notes", label: "Notes", type: "textarea", rows: 2, help: "Who pays, when it renews, which profile is whose." },
      ],
      onSave: (v) => {
        if (!key) return "The vault locked itself. Unlock it and try again.";
        const rec = { ...v, id: v.id || crypto.randomUUID(), changed: Hub.today() };
        return change((l) => [...l.filter((i) => i.id !== rec.id), rec]).then(() => Hub.toast("Saved and encrypted"));
      },
      onDelete: x && (() => change((l) => l.filter((i) => i.id !== x.id))),
    }).classList.add("vault-dialog");
  }

  async function copy(text, what) {
    try { await navigator.clipboard.writeText(text); Hub.toast(what + " copied"); }
    catch (e) { Hub.toast("Copying is blocked here. Press Show and copy it by hand."); }
  }

  function passForm({ title, text, label, twice, go }) {
    const a = h("input", { type: "password", id: "pp1", autocomplete: twice ? "new-password" : "current-password", required: true });
    const b = twice && h("input", { type: "password", id: "pp2", autocomplete: "new-password", required: true });
    const stay = h("input", { type: "checkbox", checked: true });
    const err = h("p.error", { role: "alert" });
    const ok = h("button.primary", { type: "submit" }, label);
    return h("form.gate", { onsubmit: async (e) => {
      e.preventDefault(); err.textContent = "";
      if (twice && a.value.length < MIN) { err.textContent = `Use at least ${MIN} characters. Four or five random words works well.`; return; }
      if (twice && a.value !== b.value) { err.textContent = "Those two don't match."; return; }
      ok.disabled = true;
      try { await go(a.value, stay.checked); }
      catch (x) { err.textContent = twice ? "That didn't save. Try again." : "That's not the right passphrase."; }
      ok.disabled = false;
    } }, title && h("h2", title), text, h("div.field", h("label", { for: "pp1" }, "Family passphrase"), a),
      twice && h("div.field", h("label", { for: "pp2" }, "Type it again"), b),
      h("label.stay", stay, h("span", "Keep it open on this device")), err, ok);
  }
  const warning = () => h("p.note", "Write the passphrase down and keep it somewhere safe at home. If it's lost, the saved passwords can't be recovered by anyone.");
  const setNew = async (pass, list, stay) => { const s = crypto.getRandomValues(new Uint8Array(16)); await saveBox(list, await derive(pass, s, ROUNDS), s); if (stay) await remember(); else { await forget(); touch(); } Hub.refresh(); };

  Hub.page({
    id: "vault", title: "Family passwords", nav: "Passwords", collections: ["vault"],
    help: "Shared logins for streaming, subscriptions, and household accounts, locked behind one family passphrase.",
    status: () => (key ? "Unlocked" : "Locked"),
    render(el) {
      if (!(window.crypto && crypto.subtle)) { el.append(h("p.empty", "This browser can't encrypt here. Open the site at its https address.")); return; }
      if (!store.get("vault", "box")) {
        el.append(passForm({ title: "Set the family passphrase", twice: true, label: "Create the vault",
          text: h("div.stack", h("p", "Everyone in the family uses the same one. Four or five random words is strong and easy to remember."), warning()),
          go: async (p, stay) => { await store.refresh(); if (store.get("vault", "box")) return Hub.refresh(); await setNew(p, [], stay); } }));
        return;
      }
      if (!key && !tried) { reopen().then(() => key || Hub.refresh()); return; }
      if (!key) { el.append(passForm({ title: "Unlock", label: "Unlock", go: unlock })); return; }
      const secret = (x) => {
        const on = shownPw.has(x.id);
        return h("div.login-row", h("span.k", "Password"), h("code", on ? x.pass : "••••••••••"),
          h("button", { type: "button", "data-k": "show" + x.id, "aria-label": `${on ? "Hide" : "Show"} ${x.name} password`, onclick: () => { on ? shownPw.delete(x.id) : shownPw.add(x.id); Hub.refresh(); } }, icon(on ? "hide" : "eye"), on ? "Hide" : "Show"),
          h("button", { type: "button", "aria-label": `Copy ${x.name} password`, onclick: () => copy(x.pass, "Password") }, icon("copy"), "Copy"));
      };
      el.append(
        h("div.toolbar", button("Add a login", null, () => edit(), ".primary"), button("Lock now", null, async () => { await forget(); lock(); }),
          button("Change passphrase", null, () => {
            const d = Hub.dialog("Change the family passphrase", h("div.stack", warning(), passForm({ twice: true, label: "Change passphrase", go: async (p, stay) => {
              if (!key) throw new Error("locked");
              await store.refresh(); await setNew(p, await openBox(key), stay); d.close(); Hub.toast("Passphrase changed. Tell the family."); } })), ".vault-dialog");
          }, ".plain")),
        h("p.meta", trusted ? "Open on this device. Press Lock now on a shared or public computer." : `Locks by itself after ${CONFIG.vaultLockMinutes} minutes.`),
        items.length ? h("div.logins", sorted().map((x) => h("article",
          h("div.row", h("h2", x.name), Hub.link(x.url, "Open website"), button("Edit", null, () => edit(x), ".plain.push")),
          x.user && h("div.login-row", h("span.k", "Username"), h("code", x.user), h("button", { type: "button", "aria-label": `Copy ${x.name} username`, onclick: () => copy(x.user, "Username") }, icon("copy"), "Copy")),
          secret(x), x.notes && h("p", x.notes), h("p.meta", "Last changed " + Hub.date(x.changed)))))
          : h("p.empty", "Nothing saved yet. Add your first login."));
    },
  });
})();
