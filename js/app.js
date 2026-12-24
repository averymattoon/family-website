/* Header, home page, sign-in, settings, and moving between pages. */
(function () {
  const { h, icon, button, person, store, auth } = Hub;
  const $ = (id) => document.getElementById(id);
  const main = $("main"), header = $("header"), footer = $("footer");
  let shown = null;

  const current = () => Hub.pages.find((p) => p.id === location.hash.slice(1)) || null;
  const navLink = (p, page) => h("a", { href: "#" + p.id, "data-k": "nav" + p.id, "aria-current": page === p ? "page" : null }, p.nav || p.title);

  function drawHeader(page) {
    const me = Hub.me();
    const menu = h("button.menu-btn", { type: "button", "aria-expanded": "false", "aria-controls": "nav", onclick: () => {
      const open = header.classList.toggle("open");
      document.body.classList.toggle("no-scroll", open);
      menu.setAttribute("aria-expanded", String(open));
      menu.replaceChildren(icon(open ? "close" : "menu"), open ? "Close" : "Menu");
    } }, icon("menu"), "Menu");
    header.classList.remove("open"); document.body.classList.remove("no-scroll");
    header.classList.toggle("over", !page);
    header.replaceChildren(h("a.brand", { href: "#" }, CONFIG.siteName),
      h("nav", { id: "nav", "aria-label": "Pages" }, h("a.home-link", { href: "#", "aria-current": page ? null : "page" }, "Home"), Hub.pages.map((p) => navLink(p, page)),
        h("button.account", { type: "button", "data-k": "me", onclick: settings }, me ? person(me).name : "Who's here?")),
      menu);
  }

  function drawFooter() {
    footer.replaceChildren(h("div.wrap",
      h("p.foot-name", CONFIG.siteName),
      h("ul", Hub.pages.map((p) => h("li", h("a", { href: "#" + p.id }, p.title)))),
      h("ul", h("li", button("Settings", null, settings, ".linkish")),
        store.shared && h("li", button("Sign out", null, auth.signOut, ".linkish")))));
  }

  const heroSrc = () => { const r = store.get("site", "hero"); return (r && r.photos && r.photos[0]) || "images/morning.jpg"; };

  function home() {
    const me = Hub.me();
    main.replaceChildren(
      h("section.hero" + (heroSrc().startsWith("images/") ? "" : ".own"), Hub.img(heroSrc(), { alt: "", loading: "eager" }),
        h("div.hero-top", h("p", me ? `Hi ${person(me).name}, good to see you.` : "Everything we share, in one place."),
          h("a.btn.light", { href: "#" + Hub.pages[0].id }, "See what's new")),
        h("h1", CONFIG.siteName)),
      h("div.wrap", samplesNote()),
      h("section.wrap.index", h("h2", "Where would you like to go?"),
        h("ul", Hub.pages.map((p) => h("li", h("a", { href: "#" + p.id }, h("b", p.title), h("span", p.status ? p.status() : p.help)))))),
      Hub.pages.map((p) => p.home && p.home()).filter(Boolean).reduce((out, s) => { out.append(s); return out; }, document.createDocumentFragment()));
  }

  function samplesNote(cs) {
    if (!store.hasSamples(cs)) return "";
    return h("p.samples", h("span", cs ? "This page has a few made-up examples." : "The site is filled with made-up examples for now."),
      button("Clear examples", null, () => Hub.confirm(cs ? "Clear the examples on this page?" : "Clear every example?", "Clear them", () => store.clearSamples(cs)), ".linkish"));
  }

  function render() {
    const page = current(), id = page ? page.id : "", same = shown === id, y = scrollY;
    const k = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    drawHeader(page); drawFooter();
    if (!page) home();
    else {
      const el = h("div.page-body"), act = h("div.page-act");
      if (page.action) act.append(...[page.action()].flat());
      main.replaceChildren(h("div.wrap", h("header.page-head", h("div", h("h1", page.title), h("p", page.help)), act), samplesNote(page.collections || []), el));
      page.render(el);
    }
    document.title = (page ? page.title + " | " : "") + CONFIG.siteName;
    if (same) {
      scrollTo(0, y);
      const f = k && [...document.querySelectorAll("[data-k]")].find((e) => e.dataset.k === k);
      if (f) { f.focus({ preventScroll: true }); if (f.type === "text" || f.type === "search") f.setSelectionRange(f.value.length, f.value.length); }
    } else if (shown !== null) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
    shown = id;
  }
  Hub.refresh = render;

  function settings() {
    const file = h("input", { type: "file", accept: ".json,application/json", onchange: async () => {
      try { await store.import(await file.files[0].text()); d.close(); Hub.toast("Backup restored"); }
      catch (e) { Hub.toast("That file couldn't be restored. Check that it's a backup from this site."); }
    } });
    const pw = h("input", { type: "password", id: "newpw", autocomplete: "new-password", minlength: 10, required: true });
    const pwForm = store.shared && h("form", { onsubmit: async (e) => {
      e.preventDefault();
      try { await auth.setPassword(pw.value); pw.value = ""; Hub.toast("Password changed"); } catch (x) { Hub.toast(x.message || "That didn't work. Try again."); }
    } }, h("div.field", h("label", { for: "newpw" }, "New password for this site"), pw), h("button", { type: "submit" }, "Change password"));
    const d = Hub.dialog(store.shared ? `Signed in as ${person(Hub.me()).name}` : "Settings", h("div.stack",
      !store.shared && h("section", h("h3", "Who's here?"), h("div.people", CONFIG.people.map((p) =>
        h("button", { type: "button", "aria-pressed": String(Hub.me() === p.id), onclick: () => { Hub.setMe(p.id); d.close(); render(); } }, p.name)))),
      store.shared && h("section", pwForm),
      h("section", h("h3", "Home page photo"), h("p", "Pick a wide family photo to fill the top of the home page."),
        h("div.actions", button("Change photo", null, () => { d.close(); Hub.form({ title: "Home page photo", value: store.get("site", "hero") || { id: "hero" }, fields: [{ key: "photos", label: "Photo", type: "photos", help: "The first photo is used." }], onSave: (v) => store.save("site", v) }); }))),
      h("section", h("h3", "Where things are saved"), h("p", store.shared ? "In the family's private database. Everyone who signs in sees the same thing."
        : store.persistent ? "In this browser, on this device only. Other family members can't see your changes yet."
        : "Nowhere permanent. This browser is blocking storage, so changes vanish when you close the page.")),
      h("section", h("h3", "Backup"), h("p", store.shared ? "A backup holds everything except the photo files. Passwords stay encrypted inside it." : "A backup holds everything you've added. Passwords stay encrypted inside it."),
        h("div.actions", button("Download a backup", null, () => Hub.download("family-site-backup-" + Hub.today() + ".json", store.export())), h("label.file", "Restore a backup", file))),
      store.shared && h("section", h("div.actions", button("Sign out", null, auth.signOut)))));
  }

  function gate(content) {
    header.replaceChildren(); footer.replaceChildren();
    main.replaceChildren(h("div.signin", Hub.img("images/morning.jpg", { alt: "", loading: "eager" }), h("div.signin-in", h("p.brand", CONFIG.siteName), content)));
  }
  function signIn() {
    const email = h("input", { type: "email", id: "em", autocomplete: "username", required: true });
    const pass = h("input", { type: "password", id: "pw", autocomplete: "current-password", required: true });
    const err = h("p.error", { role: "alert" }), ok = h("button.primary", { type: "submit" }, "Sign in");
    gate(h("form", { onsubmit: async (e) => {
      e.preventDefault(); err.textContent = ""; ok.disabled = true;
      try { await auth.signIn(email.value.trim(), pass.value); await boot(); }
      catch (x) { err.textContent = x.status === 400 ? "That email and password don't match." : "Couldn't reach the family database. Check your connection and try again."; }
      ok.disabled = false;
    } }, h("h1", "Welcome home"), h("div.field", h("label", { for: "em" }, "Email"), email), h("div.field", h("label", { for: "pw" }, "Password"), pass), err, ok,
      h("p.help", "Forgot it? Ask Avery to set a new one for you.")));
  }

  let live = false;
  async function boot() {
    const state = await auth.check();
    if (state === "signin") return signIn();
    if (state === "unlinked") return gate(h("div.stack", h("h1", "Almost there"), h("p", "This sign-in isn't linked to a family member yet. Ask Avery to finish setting it up."), button("Sign out", null, auth.signOut)));
    await store.start();
    if (!live) {
      live = true;
      store.onChange(render);
      addEventListener("hashchange", render);
      // Look for other people's changes, but never while someone is in the middle of something
      const sync = () => {
        const a = document.activeElement;
        if (document.hidden || document.querySelector("dialog[open]") || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) return;
        store.refresh().catch(() => {});
      };
      if (store.shared) { setInterval(sync, 45000); document.addEventListener("visibilitychange", sync); }
    }
    shown = null; render();
    Hub.pages.forEach((p) => p.ready && p.ready());
  }
  boot().catch((e) => {
    console.error(e);
    gate(h("div.stack", h("h1", "Can't connect right now"), h("p", "The family database didn't answer. If it hasn't been used in a while, Avery may need to wake it up."), button("Try again", null, () => location.reload(), ".primary")));
  });
})();
