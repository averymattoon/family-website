/* A daylist blended from everyone's own Spotify.

   Each person connects once. The "spotify" helper in Supabase keeps the connection
   locked away, reads everyone's top songs and recent plays every few hours, and saves
   a short summary for the family:
   listening/{person} = { tracks, artists, clock, lastPlay, checked, live, expired } */
(function () {
  const { h, icon, button, store, person, who, needMe } = Hub;
  const PARTS = [{ id: "morning", name: "Morning" }, { id: "afternoon", name: "Afternoon" }, { id: "evening", name: "Evening" }, { id: "late", name: "Late night" }];
  const partOf = (d) => { const t = d.getHours(); return t < 5 || t >= 22 ? "late" : t < 12 ? "morning" : t < 17 ? "afternoon" : "evening"; };
  const LOOK = { morning: "morning", afternoon: "pines", evening: "dusk", late: "blue" };
  const SIZE = 24;
  let part = partOf(new Date()), seed = 1, busy = false;

  // ---------- Signing in to Spotify ----------
  const ACCOUNTS = "https://accounts.spotify.com", tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
  const SCOPES = "user-top-read user-read-recently-played playlist-modify-private ugc-image-upload";
  const home = () => location.origin + location.pathname.replace(/index\.html$/, "");
  const slot = () => "spotify-" + Hub.me(); // where connections were kept before the helper
  const linked = () => { const l = Hub.me() && store.get("listening", Hub.me()); return !!(l && l.live); };
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const keep = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch (e) { /* this visit only */ } };
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const random = () => b64(crypto.getRandomValues(new Uint8Array(48)));

  async function connect() {
    const verifier = random(), state = random();
    keep("spotify-pending", { verifier, state, me: Hub.me() });
    const challenge = b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    location.assign(ACCOUNTS + "/authorize?" + new URLSearchParams({ client_id: CONFIG.spotifyClientId, response_type: "code", redirect_uri: home(), scope: SCOPES, state, code_challenge_method: "S256", code_challenge: challenge, show_dialog: "true" }));
  }

  // Asks the helper to do something with this person's Spotify
  async function ask(action, more) {
    let r;
    try { r = await store.helper("spotify", { action, ...more }); }
    catch (e) { throw new Error(e.signin ? "signin" : "setup"); }
    if (r.error) throw Object.assign(new Error(r.error), { who: r.who });
    return r;
  }

  const wrongAccount = (id) => Hub.dialog("That's the wrong Spotify account", h("div.stack",
    h("p", `This browser is signed in to ${person(id).name}'s Spotify, so nothing was added for ${person(Hub.me()).name}.`),
    h("p", "Sign out at spotify.com, then connect again. Or connect on your own phone or computer."),
    h("div.actions", Hub.link("https://www.spotify.com/logout/", "Sign out of Spotify", ".btn"))), ".small");
  const explain = (e) => e.message === "taken" ? wrongAccount(e.who) : Hub.toast({ reconnect: "Spotify needs you to connect again. It asks everyone to about twice a year.", refused: "Spotify didn't finish connecting. Try again.",
    signin: "Your sign-in to this site ran out. Sign out, sign back in, then try Spotify again.",
    setup: "The Spotify helper didn't answer. Try again, and tell Avery if it keeps happening.",
    notadded: "Spotify hasn't been told about your account yet. Ask Avery to add your Spotify email." }[e.message] || "Spotify didn't answer. Try again in a few minutes.");

  async function work(action, more, done) {
    if (busy) return;
    busy = true; Hub.refresh();
    try { await ask(action, more); if (done) Hub.toast(done); }
    catch (e) { console.warn(e); explain(e); }
    finally { busy = false; await store.refresh().catch(() => {}); Hub.refresh(); }
  }

  // Runs once each visit, after sign-in: finishes connecting, then freshens everyone's songs
  const ready = async () => {
    const q = new URLSearchParams(location.search), wait = read("spotify-pending");
    if (q.get("state") && wait && q.get("state") === wait.state) {
      keep("spotify-pending", null);
      history.replaceState(null, "", home() + "#music");
      Hub.refresh();
      if (q.get("error")) return Hub.toast("Spotify wasn't connected. You can try again any time.");
      if (wait.me !== Hub.me()) return Hub.toast("Someone else signed in partway through. Try connecting again.");
      keep(slot(), null);
      return work("connect", { code: q.get("code"), verifier: wait.verifier, redirect: home(), tz: tz() }, "Your songs are in the mix");
    }
    if (!store.shared) return;
    const old = Hub.me() && read(slot()), mine = Hub.me() && store.get("listening", Hub.me());
    if (old && (linked() || !mine)) keep(slot(), null); // already moved, or they disconnected somewhere else
    else if (old) {
      // Connections used to live in the browser. Hand this one to the helper, once.
      try { await ask("handoff", { refresh: old.refresh, scope: old.scope, tz: tz() }); keep(slot(), null); await store.refresh(); }
      catch (e) { console.warn(e); if (!["setup", "signin", "busy"].includes(e.message)) { keep(slot(), null); explain(e); Hub.refresh(); } }
      return;
    }
    sync();
    setInterval(() => document.hidden || sync(), 6e5);
  };

  // Freshens anyone who hasn't been checked in a couple of hours
  let asked = 0;
  async function sync() {
    if (!store.shared || busy || Date.now() - asked < 5 * 6e4 || !store.list("listening").some((l) => l.live && Date.now() - l.checked > 2 * 36e5)) return;
    asked = Date.now();
    try { const r = await ask("sync"); if (r.updated.length) await store.refresh(); } catch (e) { console.warn(e); }
  }

  // ---------- Blending ----------
  const connected = () => CONFIG.people.filter((p) => { const l = store.get("listening", p.id); return l && l.tracks.length; });
  let chosen = new Set(); // empty means everyone
  const people = () => { const all = connected(), some = all.filter((p) => chosen.has(p.id)); return some.length ? some : all; };
  const everyone = () => people().length === connected().length;
  function choose(id) {
    if (!id) chosen = new Set();
    else { chosen.has(id) ? chosen.delete(id) : chosen.add(id); if (everyone()) chosen = new Set(); }
    Hub.refresh();
  }
  const picker = () => h("div", h("h3", { style: { "margin-bottom": ".7rem" } }, "Who's this mix for?"),
    Hub.chips([{ id: null, name: "Everyone" }, ...connected()], (id) => (id ? !everyone() && chosen.has(id) : everyone()), choose, "Mix for"));

  function shared() { // artists that two or more people love
    const m = new Map();
    people().forEach((p) => { const l = store.get("listening", p.id); new Set([...l.artists, ...l.tracks.flatMap((t) => t.artists)]).forEach((a) => m.set(a, [...(m.get(a) || []), p.id])); });
    return new Map([...m].filter(([, ids]) => ids.length > 1).sort((a, b) => b[1].length - a[1].length));
  }

  // Same day and time of day gives everyone the same mix and cover. Shuffle moves to another.
  const turn = () => seed * 7919 + PARTS.findIndex((p) => p.id === part) * 101 + Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
  // A family photo from Updates or Travel; the mountains stand in until there are some
  const cover = () => { const l = Hub.familyPhotos(); return l.length ? l[Math.floor(d3.randomLcg(((turn() * 31) % 9973) / 9973)() * l.length)] : `images/${LOOK[part]}.jpg`; };

  function mix() {
    const n = turn();
    const rnd = d3.randomLcg((n % 9973) / 9973), both = shared();
    const piles = people().map((p) => {
      const l = store.get("listening", p.id);
      return l.tracks.map((t, i) => {
        const c = t.artists.map((a) => (l.clock || {})[a] || {}).reduce((s, x) => ({ now: s.now + (x[part] || 0), all: s.all + d3.sum(Object.values(x)) }), { now: 0, all: 0 });
        const timely = (c.now + 1) / (c.all + PARTS.length);                       // 0.25 when we know nothing
        const loved = 1 - (i / l.tracks.length) * 0.7;                              // higher for favorites
        const common = t.artists.some((a) => both.has(a)) ? 1.6 : 1;                // bonus for shared taste
        return { ...t, by: p.id, score: timely * loved * common * (0.4 + rnd()) };
      }).sort((a, b) => b.score - a.score);
    });
    // Take turns, so one person never runs the playlist
    const order = d3.shuffler(rnd)(piles), out = [], used = new Set(), count = {};
    for (let i = 0; out.length < SIZE && order.some((p) => p[i]); i++) for (const p of order) {
      const t = p.find((x) => !used.has(x.id) && (count[x.artists[0]] || 0) < 2);
      if (!t || out.length >= SIZE) continue;
      used.add(t.id); count[t.artists[0]] = (count[t.artists[0]] || 0) + 1;
      out.push(t);
    }
    return out;
  }

  // "Mattoon Thursday night"
  const SAY = { morning: "morning", afternoon: "afternoon", evening: "night", late: "late night" };
  const heading = () => `${CONFIG.shortName} ${new Date().toLocaleDateString("en-US", { weekday: "long" })} ${SAY[part]}`;

  // Spotify wants a JPEG under 256 KB once it's written out as text
  async function coverData(src) {
    const blob = await (await fetch(await store.photoUrl(src))).blob(), pic = await createImageBitmap(blob);
    const side = Math.min(pic.width, pic.height);
    for (const [size, q] of [[640, 0.85], [640, 0.7], [500, 0.65], [300, 0.6]]) {
      const c = h("canvas"); c.width = c.height = size;
      c.getContext("2d").drawImage(pic, (pic.width - side) / 2, (pic.height - side) / 2, side, side, 0, 0, size, size);
      const text = c.toDataURL("image/jpeg", q).split(",")[1];
      if (text.length < 250000) return text;
    }
    throw new Error("cover");
  }
  async function savePlaylist() {
    const list = mix(), name = heading(), pic = cover();
    Hub.toast("Making your playlist");
    try {
      const photo = await coverData(pic).catch((e) => { console.warn(e); return null; });
      const { url, allowed, covered } = await ask("playlist", { name, description: `A mix of ${Hub.names(people().map((x) => x.id))}, ${Hub.date(Hub.today())}.`, uris: list.map((t) => "spotify:track:" + t.id), cover: photo });
      const d = Hub.dialog("It's in your Spotify", h("div.stack", h("p", `Look for "${name}" in your library.`),
        !allowed ? h("p", "To put the family photo on it too, connect your Spotify once more and allow playlist covers. ", button("Connect again", null, () => { d.close(); askConnect(); }, ".linkish"))
          : !covered && h("p", "The cover photo didn't go through this time. Spotify will use the album covers instead."), h("div.actions", Hub.link(url, "Open the playlist", ".btn"))), ".small");
      return d;
    } catch (e) { explain(e); }
  }

  const askConnect = () => needMe(() => {
    const d = Hub.dialog("Connect your Spotify", h("div.stack",
      h("p", "You'll sign in on Spotify's own page. This site never sees your password."),
      h("p", "Check that the name on Spotify's page is yours. If it isn't, choose \"Not you?\" there first."),
      h("p", "It reads your top songs, top artists, and recent plays every few hours, even when you don't open the site. The family will see songs you've been listening to in the mix, with your name beside them."),
      h("p", "When you save a mix, it can also put one of the family's photos on that playlist's cover."),
      h("p", "You can disconnect at any time, which removes your songs."),
      h("div.actions", button("Continue to Spotify", null, connect, ".primary"), button("Not now", null, () => d.close()))), ".small");
  });
  const disconnect = () => Hub.confirm("Disconnect your Spotify? Your songs will leave the mix.", "Disconnect", async () => {
    keep(slot(), null);
    const l = store.get("listening", Hub.me());
    if (l && l.live) return work("disconnect", {}, "Your Spotify is disconnected");
    if (l) await store.remove("listening", Hub.me()); else Hub.refresh();
  });

  function roster() {
    const ready = CONFIG.spotifyClientId && /^https?:$/.test(location.protocol);
    return h("section", h("h2", "Who's in the mix"), h("ul.roster", CONFIG.people.map((p) => {
      const l = store.get("listening", p.id), me = p.id === Hub.me();
      return h("li", who(p.id), h("span.meta", !l ? "Not connected yet" : l.sample ? "Example" : l.expired ? "Needs to connect again" : !l.live ? "Not live yet"
        : "Live, checked " + new Date(l.checked).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })),
        me && ready && h("span.row", busy ? "Working on it" : linked() ? button("Disconnect", null, disconnect, ".linkish")
          : [button(l && !l.sample ? "Reconnect my Spotify" : "Connect my Spotify", null, askConnect), l && !l.sample && button("Remove my songs", null, disconnect, ".linkish")]));
    })),
    !ready && h("p.note", CONFIG.spotifyClientId ? "Spotify can only connect once the site is at its web address, not when it's opened as a file." : "Spotify isn't set up yet. Once it is, a connect button shows up next to your name."));
  }

  Hub.page({
    id: "music", title: "Family daylist", nav: "Spotify", collections: ["listening"], ready,
    help: "One playlist blended from what everyone's really listening to. It changes with the time of day.",
    status: () => (people().length ? heading() : "Waiting for the first Spotify"),
    action: () => (people().length ? [linked() && button("Save to my Spotify", null, savePlaylist, ".primary"), button("Shuffle", null, () => { seed++; Hub.refresh(); })].filter(Boolean) : []),
    render(el) {
      sync();
      const list = mix(), both = [...shared()].slice(0, 8), pic = cover(), story = Hub.photoStory(pic);
      el.append(...[
        connected().length > 1 && picker(),
        list.length > 0 && Hub.chips(PARTS, (x) => x === part, (x) => { part = x; Hub.refresh(); }, "Time of day", ".tabs"),
        list.length > 0 && h("section.daylist", h("div.sleeve", h("figure", Hub.img(pic, { alt: story.join(". "), loading: "eager" }), story.length > 0 && h("figcaption", story.map((x) => h("span", x)))), h("div", h("h2", heading()), h("p.meta", `${list.length} songs from ${Hub.names(people().map((p) => p.id))}`))),
          h("ol", list.map((s) => h("li", s.img ? h("img.art", { src: s.img, alt: "", loading: "lazy" }) : h("span.art", icon("music")),
            h("div", h("b", s.title), h("span", s.artists.join(", "))), who(s.by), Hub.link(s.url, "Play on Spotify")))),
          h("p.meta", "Songs and covers come from Spotify.")),
        both.length > 0 && h("section", h("h2", "Artists you share"), h("ul.asks", both.map(([a, ids]) => h("li", h("b", a), h("span.meta", Hub.names(ids)))))),
        roster(),
      ].filter(Boolean));
    },
  });
})();
