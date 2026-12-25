/* Header, home page, sign-in, settings, and moving between pages. */
(function () {
  const { h, icon, button, person, store, auth } = Hub;
  const $ = (id) => document.getElementById(id);
  const main = $("main"), header = $("header"), footer = $("footer");
  let shown = null;

  // ---------- Everyone's color ----------
  const START_COLORS = CONFIG.people.map((p) => ({ id: p.id, color: p.color, line: p.line }));
  // Puts each person's pick in place of the color they started with. Nobody ever shares one:
  // if two people picked the same at the same moment, the first keeps it.
  function useColors() {
    const used = new Set(), picks = CONFIG.people.map((p) => store.get("site", "color-" + p.id)).filter(Boolean).sort((a, b) => a.updatedAt - b.updatedAt);
    const give = (id, c) => { const p = CONFIG.people.find((x) => x.id === id); p.color = c.color; p.line = c.line; used.add(c.color); done.add(id); };
    const done = new Set(), free = (c) => c && !used.has(c.color);
    for (const r of picks) { const c = CONFIG.colors.find((x) => x.id === r.color); if (free(c)) give(r.id.slice(6), c); }
    for (const s of START_COLORS) if (!done.has(s.id)) give(s.id, free(s) ? s : CONFIG.colors.find(free));
  }
  Hub.pickColor = () => {
    const d = Hub.dialog("Pick your color", h("div.stack", h("p", "It marks the places only you have been, and stands for you around the site."), h("div.swatches", CONFIG.colors.map((c) => {
      const owner = CONFIG.people.find((p) => p.color === c.color), mine = owner && owner.id === Hub.me();
      return h("button.swatch", { type: "button", disabled: !!owner && !mine, "aria-pressed": String(!!mine), onclick: async () => {
        if (mine) return d.close();
        try {
          await store.refresh(); useColors(); // someone may have just taken it
          if (CONFIG.people.some((p) => p.color === c.color)) { d.close(); Hub.toast(`Someone just took ${c.name}. Pick another.`); return Hub.pickColor(); }
          await store.save("site", { id: "color-" + Hub.me(), color: c.id });
          d.close(); Hub.toast(`Your color is ${c.name} now`);
        } catch (e) { console.error(e); Hub.toast("That didn't save. Try again."); }
      } }, h("i", { style: { background: c.color } }), h("b", c.name), owner && h("span.meta", mine ? "Yours now" : `${owner.name} has this`));
    }))), ".wide");
  };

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

  // ---------- Home page photo: one picture, framed separately for computers and phones ----------
  const WIDE = 2.1; // width / height of the computer frame
  const SHAPES = [{ id: 1.5, name: "Wide" }, { id: 1, name: "Square" }, { id: 0.8, name: "Tall" }];
  const heroRec = () => { const r = store.get("site", "hero"); return r && r.photos && r.photos[0] ? r : null; };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  // Turns a crop { x, y, zoom } into sizes that hold at any screen width.
  // x and y are the point of the photo (0 to 1) in the middle of the frame.
  function place(crop, photo, frame) {
    const w = crop.zoom * Math.max(1, photo / frame), h = crop.zoom * Math.max(1, frame / photo);
    const x = clamp(crop.x, 0.5 / w, 1 - 0.5 / w), y = clamp(crop.y, 0.5 / h, 1 - 0.5 / h);
    return { x, y, w: w * 100 + "%", h: h * 100 + "%", l: (0.5 - x * w) * 100 + "%", t: (0.5 - y * h) * 100 + "%" };
  }

  function hero(words) {
    const r = heroRec();
    if (!r || !r.ratio) return h("section.hero" + (r ? ".own" : ""), Hub.img(r ? r.photos[0] : "images/morning.jpg", { alt: "", loading: "eager" }), words);
    const a = place(r.wide, r.ratio, WIDE), b = place(r.phone, r.ratio, r.shape);
    return h("section.hero.framed", { style: { "--wide": WIDE, "--shape": r.shape, "--w": a.w, "--h": a.h, "--l": a.l, "--t": a.t, "--pw": b.w, "--ph": b.h, "--pl": b.l, "--pt": b.t } },
      h("div.frame", Hub.img(r.photos[0], { alt: "", loading: "eager" })), words);
  }

  function cropper(label, help, frame, crop, photo, src, extra) {
    const img = Hub.img(src, { alt: "", loading: "eager", draggable: "false" });
    const box = h("div.crop", { tabindex: "0", role: "application", "aria-label": `${label}: drag the photo, or use the arrow keys` }, img, extra);
    const zoom = h("input", { type: "range", min: "1", max: "4", step: "0.01", "aria-label": label + " zoom" });
    zoom.value = crop.zoom;
    const draw = () => {
      const f = frame(), p = place(crop, photo, f);
      crop.x = p.x; crop.y = p.y;
      box.style.setProperty("aspect-ratio", f);
      Object.assign(img.style, { width: p.w, height: p.h, left: p.l, top: p.t });
    };
    const nudge = (dx, dy) => { // in fractions of the frame
      const f = frame();
      crop.x -= dx / (crop.zoom * Math.max(1, photo / f)); crop.y -= dy / (crop.zoom * Math.max(1, f / photo));
      draw();
    };
    let from = null;
    box.addEventListener("pointerdown", (e) => { from = [e.clientX, e.clientY]; box.setPointerCapture(e.pointerId); });
    box.addEventListener("pointermove", (e) => { if (!from) return; const r = box.getBoundingClientRect(); nudge((e.clientX - from[0]) / r.width, (e.clientY - from[1]) / r.height); from = [e.clientX, e.clientY]; });
    ["pointerup", "pointercancel"].forEach((n) => box.addEventListener(n, () => (from = null)));
    box.addEventListener("keydown", (e) => { const k = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key]; if (k) { e.preventDefault(); nudge(...k); } });
    zoom.addEventListener("input", () => { crop.zoom = +zoom.value; draw(); });
    draw();
    return { draw, el: h("section.crop-set", h("h3", label), h("p.help", help), box, h("label.zoom-row", "Zoom", zoom)) };
  }

  function editHero() {
    const old = heroRec(), body = h("div.stack");
    let src = old && old.photos[0];
    const d = Hub.dialog("Home page photo", body, ".wide");
    const file = h("input", { type: "file", accept: "image/*,.heic,.heif", onchange: async () => {
      const f = file.files[0];
      file.value = "";
      if (!f) return;
      try { src = await Hub.shrink(f, 2600); show(false); }
      catch (e) { Hub.toast(`"${f.name}" couldn't be opened. Try saving it as a JPEG first.`); }
    } });
    const pick = () => h("div.actions", h("label.file", icon("upload"), src ? "Choose a different photo" : "Choose a photo", file),
      old && button("Go back to the mountains", null, () => Hub.confirm("Remove this photo from the home page?", "Remove it", async () => { await store.remove("site", "hero"); d.close(); }), ".linkish"));

    async function show(keep) {
      if (!src) { body.replaceChildren(h("p", "Pick a family photo for the top of the home page. You'll set how it's cropped next."), pick()); return; }
      body.replaceChildren(h("p", "Opening the photo"));
      const probe = new Image();
      try { probe.src = await store.photoUrl(src); await probe.decode(); }
      catch (e) { body.replaceChildren(h("p.error", "This photo couldn't be opened. Choose it again."), pick()); return; }
      const ratio = probe.naturalWidth / probe.naturalHeight, had = keep && old && old.ratio;
      const wide = had ? { ...old.wide } : { x: 0.5, y: 0.4, zoom: 1 }, phone = had ? { ...old.phone } : { x: 0.5, y: 0.5, zoom: 1 };
      let shape = had ? old.shape : ratio >= 1.25 ? 1.5 : ratio >= 0.9 ? 1 : 0.8;
      const me = Hub.me();
      const a = cropper("On a computer", "Drag the photo to move it. The words show where they'll sit.", () => WIDE, wide, ratio, src,
        [h("span.ghost.top", me ? `Hi ${person(me).name}, good to see you.` : "Everything we share", h("i", "See what's new")), h("span.ghost.low", CONFIG.siteName)]);
      const b = cropper("On a phone", "The words sit above and below the photo here, so nothing gets covered.", () => shape, phone, ratio, src);
      const shapes = h("div");
      const drawShapes = () => shapes.replaceChildren(Hub.chips(SHAPES, (x) => x === shape, (x) => { shape = x; drawShapes(); b.draw(); }, "Phone photo shape"));
      drawShapes();
      b.el.insertBefore(shapes, b.el.querySelector(".crop"));
      b.el.classList.add("phone");
      const save = button("Save photo", null, async () => {
        save.disabled = true;
        try { await store.save("site", { id: "hero", photos: [src], ratio, wide, phone, shape }); d.close(); Hub.toast("Home page photo saved"); }
        catch (e) { save.disabled = false; }
      }, ".primary");
      body.replaceChildren(pick(), a.el, b.el, h("div.actions", save, button("Cancel", null, () => d.close())));
    }
    show(true);
  }

  // ---------- Sign-in page photo: everyone can pick their own ----------
  // Family photos are locked until someone signs in, so each device keeps its own copy of
  // the photo for next time. Until then, or on a new device, the mountains stand in.
  const DOOR = "doorPhoto", stacked = matchMedia("(max-width: 900px)");
  const START = { x: 0.5, y: 0.4, zoom: 1 };
  const isAdmin = () => !!(person(Hub.me()) || {}).admin;
  const doorRec = (who = Hub.me()) => { const r = store.get("site", "door-" + who); return r && r.photos && r.photos[0] ? r : null; };
  // Their own photo, or else the one set for everyone, or else the home page one
  function doorPick() {
    const own = doorRec() || doorRec("everyone"), r = own || heroRec();
    return r && { src: r.photos[0], computer: (own ? r.computer : r.phone) || START, phone: (own ? r.phone : r.wide) || START };
  }
  function doorSaved() { try { return JSON.parse(localStorage.getItem(DOOR)); } catch (e) { return null; } }
  async function keepDoor() {
    if (!store.shared) return;
    try {
      const pick = doorPick(), have = doorSaved();
      if (!pick) return localStorage.removeItem(DOOR);
      if (have && have.src === pick.src) { localStorage.setItem(DOOR, JSON.stringify({ ...have, ...pick })); return; }
      const blob = await (await fetch(await store.photoUrl(pick.src))).blob(), pic = await createImageBitmap(blob);
      const k = Math.min(1, 1600 / Math.max(pic.width, pic.height)), c = h("canvas");
      c.width = Math.round(pic.width * k); c.height = Math.round(pic.height * k);
      c.getContext("2d").drawImage(pic, 0, 0, c.width, c.height);
      localStorage.setItem(DOOR, JSON.stringify({ ...pick, ratio: c.width / c.height, data: c.toDataURL("image/jpeg", 0.8) }));
    } catch (e) { console.warn("Sign-in photo not kept", e); }
  }
  function door() {
    const d = doorSaved();
    if (!d || !/^data:image\/jpeg/.test(d.data)) return h("div.door", Hub.img("images/morning.jpg", { alt: "", loading: "eager" }));
    const img = Hub.img(d.data, { alt: "", loading: "eager" }), box = h("div.door.framed", img);
    new ResizeObserver(() => {
      if (!box.clientHeight) return;
      const p = place(stacked.matches ? d.phone : d.computer, d.ratio, box.clientWidth / box.clientHeight);
      Object.assign(img.style, { width: p.w, height: p.h, left: p.l, top: p.t });
    }).observe(box);
    return box;
  }
  // who: a person, or "everyone" for the photo people see until they pick their own
  function editDoor(who) {
    const old = doorRec(who), body = h("div.stack"), all = who === "everyone", mine = who === Hub.me();
    const usual = () => (all ? null : doorRec("everyone")) || heroRec(); // what shows without one here
    let src = old && old.photos[0];
    const d = Hub.dialog(all ? "Everyone's sign-in page photo" : mine ? "Your sign-in page photo" : `${person(who).name}'s sign-in page photo`, body, ".wide");
    const file = h("input", { type: "file", accept: "image/*,.heic,.heif", onchange: async () => {
      const f = file.files[0];
      file.value = "";
      if (!f) return;
      try { src = await Hub.shrink(f, 2000); show(false); }
      catch (e) { Hub.toast(`"${f.name}" couldn't be opened. Try saving it as a JPEG first.`); }
    } });
    const pick = () => h("div.actions", h("label.file", icon("upload"), src ? "Choose a different photo" : "Choose a photo", file),
      old && button(!usual() ? "Go back to the mountains" : all || !doorRec("everyone") ? "Use the home page photo" : "Go back to everyone's photo", null, async () => {
        try { await store.remove("site", old.id); await keepDoor(); d.close(); Hub.toast("Sign-in page photo changed"); } catch (e) { /* the store already said so */ }
      }, ".linkish"));
    async function show(keep) {
      if (!src) { body.replaceChildren(h("p", all ? "Pick the photo everyone sees when they sign in, until they choose their own." : `${mine ? "You see" : person(who).name + " sees"} ${doorRec("everyone") ? "everyone's photo" : usual() ? "the home page photo" : "the mountains"} right now. Pick a different one here if you like.`), pick()); return; }
      body.replaceChildren(h("p", "Opening the photo"));
      const probe = new Image();
      try { probe.src = await store.photoUrl(src); await probe.decode(); }
      catch (e) { body.replaceChildren(h("p.error", "This photo couldn't be opened. Choose it again."), pick()); return; }
      const ratio = probe.naturalWidth / probe.naturalHeight, had = keep && old && old.computer;
      const computer = { ...(had ? old.computer : START) }, phone = { ...(had ? old.phone : START) };
      const a = cropper("On a computer", "Drag the photo to move it.", () => 0.9, computer, ratio, src);
      const b = cropper("On a phone", "It's a band across the top.", () => 1.4, phone, ratio, src);
      a.el.classList.add("phone"); b.el.classList.add("phone");
      const save = button("Save photo", null, async () => {
        save.disabled = true;
        try { await store.save("site", { id: "door-" + who, photos: [src], ratio, computer, phone }); await keepDoor(); d.close(); Hub.toast("Sign-in page photo saved"); }
        catch (e) { save.disabled = false; }
      }, ".primary");
      body.replaceChildren(pick(), h("div.crop-pair", a.el, b.el), h("div.actions", save, button("Cancel", null, () => d.close())));
    }
    show(true);
  }

  function home() {
    const me = Hub.me();
    main.replaceChildren(
      hero([h("div.hero-top", h("p", me ? `Hi ${person(me).name}, good to see you.` : "Everything we share, in one place."),
          h("a.btn.light", { href: "#" + Hub.pages[0].id }, "See what's new")),
        h("h1", CONFIG.siteName)]),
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
    useColors();
    const page = current(), id = page ? page.id : "", same = shown === id, y = scrollY;
    const k = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    drawHeader(page); drawFooter();
    if (!page) home();
    else {
      const el = h("div.page-body"), act = h("div.page-act");
      if (page.action) act.append(...[page.action()].flat());
      main.replaceChildren(h("div.wrap", h("header.page-head", h("div", h("h1", page.title), page.help && h("p", page.help)), act), samplesNote(page.collections || []), el));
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
      Hub.me() && h("section", h("h3", "Your color"), h("div.actions", button("Change my color", null, () => { d.close(); Hub.pickColor(); }))),
      h("section", h("h3", "Home page photo"), h("p", "Choose the photo, and crop it separately for computers and phones."),
        h("div.actions", button("Change or crop photo", null, () => { d.close(); editHero(); }))),
      store.shared && h("section", h("h3", "Sign-in page photo"), h("p", isAdmin() ? "Set the one everyone starts with, or change it for just one person." : "Just for you. It shows on any device you've signed in on before, even while you're signed out."),
        isAdmin() ? h("div.stack", h("div.people", [{ id: "everyone", name: "Everyone" }, ...CONFIG.people].map((p) => button(p.id === Hub.me() ? "Just me" : p.name, null, () => { d.close(); editDoor(p.id); }))),
            CONFIG.people.some((p) => doorRec(p.id)) && h("p.meta", `Picked their own: ${Hub.names(CONFIG.people.filter((p) => doorRec(p.id)).map((p) => p.id))}. `, button("Put everyone back on the main photo", null, () => Hub.confirm("Remove everyone's own sign-in photos? They'll see the main one until they pick again.", "Put everyone back", async () => {
              for (const p of CONFIG.people) if (doorRec(p.id)) await store.remove("site", "door-" + p.id, true);
              await keepDoor(); d.close(); Hub.refresh(); Hub.toast("Everyone's back on the main photo");
            }), ".linkish")))
          : h("div.actions", button("Change or crop photo", null, () => { d.close(); editDoor(Hub.me()); }))),
      h("section", h("h3", "Where things are saved"), h("p", store.shared ? "In the family's private database. Everyone who signs in sees the same thing."
        : store.persistent ? "In this browser, on this device only. Other family members can't see your changes yet."
        : "Nowhere permanent. This browser is blocking storage, so changes vanish when you close the page.")),
      h("section", h("h3", "Backup"), h("p", store.shared ? "A backup holds everything except the photo files and saved passwords." : "A backup holds everything you've added, except saved passwords."),
        h("div.actions", button("Download a backup", null, () => Hub.download("family-site-backup-" + Hub.today() + ".json", store.export())), h("label.file", "Restore a backup", file))),
      store.shared && h("section", h("div.actions", button("Sign out", null, auth.signOut)))));
  }

  function gate(content) {
    header.replaceChildren(); footer.replaceChildren();
    main.replaceChildren(h("div.signin", door(), h("div.signin-in", h("p.brand", CONFIG.siteName), content)));
  }
  function signIn() {
    const email = h("input", { type: "email", id: "em", autocomplete: "username", required: true });
    const pass = h("input", { type: "password", id: "pw", autocomplete: "current-password", required: true });
    let ended = false;
    try { ended = !!sessionStorage.getItem("signin-note"); sessionStorage.removeItem("signin-note"); } catch (e) { /* no note */ }
    const err = h("p.error", { role: "alert" }, ended ? "Your sign-in ran out. Sign in again to keep going." : null), ok = h("button.primary", { type: "submit" }, "Sign in");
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
    shown = null; render(); keepDoor();
    Hub.pages.forEach((p) => p.ready && p.ready());
  }
  boot().catch((e) => {
    console.error(e);
    if (e.offline) {
      addEventListener("online", () => location.reload());
      document.addEventListener("visibilitychange", () => { if (!document.hidden) location.reload(); });
    }
    gate(h("div.stack", h("h1", "Can't connect right now"), h("p", e.offline ? "You're still signed in. Check your connection, and this will open as soon as it's back." : "The family database didn't answer. If it hasn't been used in a while, Avery may need to wake it up."), button("Try again", null, () => location.reload(), ".primary")));
  });
})();
