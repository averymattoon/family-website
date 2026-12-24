/* Shared logins. Anyone signed in to the family site can see these; the database
   rules keep everyone else out. They are left out of backups on purpose.

   Earlier versions locked them behind a passphrase. If one of those vaults is still
   around, this page asks for the passphrase one last time and moves the logins over. */
(function () {
  const { h, icon, button, form, store } = Hub;
  let shown = new Set();
  const logins = () => store.list("logins").sort((a, b) => a.name.localeCompare(b.name));

  // ---------- Moving out of the old locked vault ----------
  const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const oldBox = () => store.get("vault", "box");
  const forgetKey = () => { try { indexedDB.deleteDatabase("family-key"); } catch (e) { /* nothing kept */ } };
  async function move(pass) {
    const box = oldBox(), raw = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: un64(box.salt), iterations: box.rounds }, raw, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    let list;
    try { list = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: un64(box.iv) }, key, un64(box.data)))); }
    catch (e) { throw new Error("passphrase"); }
    if (list.length) await store.saveMany("logins", list, true);
    await store.remove("vault", "box", true);
    forgetKey(); Hub.refresh();
    Hub.toast(list.length ? "Moved. No more passphrase." : "Done. No more passphrase.");
  }
  function moveForm() {
    const a = h("input", { type: "password", id: "pp", autocomplete: "off", required: true });
    const err = h("p.error", { role: "alert" }), ok = h("button.primary", { type: "submit" }, "Move my logins");
    return h("form.gate", { onsubmit: async (e) => {
      e.preventDefault(); err.textContent = ""; ok.disabled = true;
      try { await move(a.value); } catch (x) { err.textContent = x.message === "passphrase" ? "That's not the right passphrase." : "That didn't save. Try again."; }
      ok.disabled = false;
    } }, h("h2", "One last passphrase"), h("p", "This page doesn't need a passphrase anymore. Type the old one once and your saved logins will move over."),
      h("div.field", h("label", { for: "pp" }, "Family passphrase"), a), err, ok,
      button("Start fresh instead", null, () => Hub.confirm("Delete the old locked logins and start with an empty page?", "Delete them", async () => { await store.remove("vault", "box", true); forgetKey(); Hub.refresh(); }), ".linkish"));
  }

  // ---------- A little icon for each service ----------
  // Comes from the service's website, by way of DuckDuckGo's icon lookup, which only sees
  // the site's name (netflix.com). Until it loads, or if there isn't one, a colored letter.
  const SITES = { netflix: "netflix.com", hulu: "hulu.com", disney: "disneyplus.com", hbo: "hbomax.com", max: "hbomax.com", peacock: "peacocktv.com", paramount: "paramountplus.com", prime: "primevideo.com", amazon: "amazon.com", apple: "tv.apple.com", espn: "espn.com", youtube: "youtube.com", spotify: "spotify.com", strava: "strava.com", crunchyroll: "crunchyroll.com", starz: "starz.com", showtime: "paramountplus.com", discovery: "discoveryplus.com", britbox: "britbox.com", sling: "sling.com", fubo: "fubo.tv", audible: "audible.com", "new york times": "nytimes.com", nyt: "nytimes.com" };
  const TILES = ["#1f565c", "#7a4b8c", "#a8532f", "#2b6a9b", "#5a6b2a", "#9b2f57"];
  const icons = new Map(); // site -> true once it has loaded, false if it can't
  const site = (x) => {
    try { if (x.url) return new URL(/^https?:/i.test(x.url) ? x.url : "https://" + x.url).hostname.replace(/^www\./, ""); } catch (e) { /* not an address */ }
    const n = x.name.toLowerCase(), k = Object.keys(SITES).find((s) => new RegExp(`\\b${s}`).test(n));
    return k ? SITES[k] : null;
  };
  function badge(x) {
    const s = site(x), src = s && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(s) ? `https://icons.duckduckgo.com/ip3/${s}.ico` : null;
    const pic = () => h("span.badge", h("img", { src, alt: "", referrerpolicy: "no-referrer" }));
    if (src && icons.get(s)) return pic();
    const letter = h("span.badge.letter", { "aria-hidden": "true", style: { background: TILES[[...x.name].reduce((a, c) => a + c.charCodeAt(0), 0) % TILES.length] } }, (x.name.trim()[0] || "?").toUpperCase());
    if (src && !icons.has(s)) {
      const t = new Image();
      t.referrerPolicy = "no-referrer";
      t.onload = () => { icons.set(s, t.naturalWidth > 1); if (t.naturalWidth > 1) document.querySelectorAll(`[data-site="${s}"]`).forEach((e) => e.replaceChildren(pic())); };
      t.onerror = () => icons.set(s, false);
      t.src = src;
    }
    return h("span", { "data-site": s }, letter);
  }

  const edit = (x) => form({
    title: x ? "Edit login" : "Add a login", value: x, saveLabel: "Save login",
    fields: [
      { key: "name", label: "What's it for?", required: true, help: "Like Netflix or Hulu." },
      { key: "user", label: "Username or email" },
      { key: "pass", label: "Password", required: true },
      { key: "url", label: "Website" },
      { key: "notes", label: "Notes", type: "textarea", rows: 2, help: "Who pays, when it renews, which profile is whose." },
    ],
    onSave: (v) => store.save("logins", { ...v, changed: Hub.today() }),
    onDelete: x && (() => store.remove("logins", x.id)),
  });

  async function copy(text, what) {
    try { await navigator.clipboard.writeText(text); Hub.toast(what + " copied"); }
    catch (e) { Hub.toast("Copying is blocked here. Press Show and copy it by hand."); }
  }

  Hub.page({
    id: "vault", title: "Family passwords", nav: "Streaming Passwords", collections: ["logins"],
    help: "Shared logins for streaming and subscriptions. Only the four of us can see these.",
    status: () => { const n = logins().length; return n ? `${n} saved ${n === 1 ? "login" : "logins"}` : "Nothing saved yet"; },
    action: () => (oldBox() ? [] : button("Add a login", null, () => edit(), ".primary")),
    render(el) {
      if (oldBox()) { el.append(moveForm()); return; }
      const secret = (x) => {
        const on = shown.has(x.id);
        return h("div.login-row", h("span.k", "Password"), h("code", on ? x.pass : "••••••••••"),
          h("button", { type: "button", "data-k": "show" + x.id, "aria-label": `${on ? "Hide" : "Show"} ${x.name} password`, onclick: () => { on ? shown.delete(x.id) : shown.add(x.id); Hub.refresh(); } }, icon(on ? "hide" : "eye"), on ? "Hide" : "Show"),
          h("button", { type: "button", "aria-label": `Copy ${x.name} password`, onclick: () => copy(x.pass, "Password") }, icon("copy"), "Copy"));
      };
      el.append(logins().length ? h("div.logins", logins().map((x) => h("article",
        h("div.row", badge(x), h("h2", x.name), Hub.link(x.url, "Open website"), button("Edit", null, () => edit(x), ".plain.push")),
        x.user && h("div.login-row", h("span.k", "Username"), h("code", x.user), h("button", { type: "button", "aria-label": `Copy ${x.name} username`, onclick: () => copy(x.user, "Username") }, icon("copy"), "Copy")),
        secret(x), x.notes && h("p", x.notes), h("p.meta", "Last changed " + Hub.date(x.changed)))))
        : h("p.empty", "Nothing saved yet. Add your first login."));
    },
  });
  addEventListener("hashchange", () => { shown = new Set(); }); // hidden again next time the page is opened
})();
