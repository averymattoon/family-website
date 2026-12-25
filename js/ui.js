/* Small building blocks shared by every page. Text always goes in as text,
   never as HTML, so nothing anyone types can run as code. */
(function () {
  // h("button.primary", { onclick }, "Save") builds an element.
  const h = (sel, ...rest) => {
    const [tag, ...cls] = sel.split(".");
    const el = document.createElement(tag || "div");
    if (cls.length) el.className = cls.join(" ");
    const add = (k) => {
      if (k == null || k === false) return;
      if (Array.isArray(k)) return k.forEach(add);
      el.append(k.nodeType ? k : String(k));
    };
    rest.forEach((r, i) => {
      if (i === 0 && r && typeof r === "object" && !r.nodeType && !Array.isArray(r)) {
        for (const k in r) {
          const v = r[k];
          if (v == null || v === false) continue;
          if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
          else if (k === "style") for (const p in v) el.style.setProperty(p, v[p]);
          else if (k === "value" || k === "checked") el[k] = v;
          else el.setAttribute(k, v === true ? "" : v);
        }
      } else add(r);
    });
    return el;
  };

  const icon = (name) => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("class", "icon");
    s.setAttribute("aria-hidden", "true");
    s.innerHTML = window.ICONS[name] || ""; // fixed drawings from icons.js only
    return s;
  };

  const person = (id) => CONFIG.people.find((p) => p.id === id) || { id, name: "Someone", color: "#5b6b62" };
  // "Ann", "Ann and Bob", "Ann, Bob and Cy"
  const list = (n) => (n.length < 2 ? n.join("") : n.slice(0, -1).join(", ") + " and " + n[n.length - 1]);
  const names = (ids) => {
    const n = ids.map((i) => person(i).name);
    return n.length < 2 ? n.join("") : n.slice(0, -1).join(", ") + " and " + n[n.length - 1];
  };
  const who = (id) => h("span.who", h("i", { style: { background: person(id).color } }), person(id).name);

  const button = (label, ic, onclick, cls = "") =>
    h("button" + cls, { type: "button", onclick }, ic && icon(ic), label);

  // cls: ".tabs" for an underlined row, ".chips" for boxes
  const chips = (options, isOn, onPick, label, cls = ".chips") =>
    h("div" + cls, { role: "group", "aria-label": label }, options.map((o) =>
      h("button" + (cls === ".tabs" ? ".tab" : ".chip"), { type: "button", "data-k": label + o.id, "aria-pressed": String(!!isOn(o.id)), onclick: () => onPick(o.id) },
        o.color && h("i", { style: { background: o.color } }), o.name)));

  let toastTimer;
  const toast = (msg) => {
    const t = document.getElementById("toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 4500);
  };

  const dialog = (title, body, cls = "") => {
    const d = h("dialog" + cls, { "aria-label": title });
    d.append(h("div.dlg-head", h("h2", title),
      h("button.icon-btn", { type: "button", "aria-label": "Close", onclick: () => d.close() }, icon("close"))), body);
    d.addEventListener("close", () => d.remove());
    document.body.append(d);
    d.showModal();
    return d;
  };

  const confirm = (question, yes, fn) => {
    const d = dialog(question, h("div.actions",
      button(yes, null, async () => { d.close(); await fn(); }, ".danger"),
      button("Keep it", null, () => d.close())), ".small");
  };

  let heic = null; // the converter is big, so it's fetched the first time it's needed
  const loadHeic = () => (heic = heic || new Promise((ok, no) => {
    const s = h("script", { src: "vendor/heic-to.js" });
    s.onload = ok; s.onerror = () => { heic = null; no(new Error("converter")); };
    document.head.append(s);
  }));

  // Photos are shrunk before saving so phone pictures don't fill up storage.
  const shrink = async (file, max = 1400) => {
    let url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      try { await img.decode(); }
      catch (e) { // iPhone photos (HEIC) don't open in most browsers, so turn them into JPEGs first
        if (!/hei[cf]/i.test(file.type + file.name)) throw e;
        toast("Converting your iPhone photo");
        await loadHeic();
        const jpeg = await window.HEIC.to({ blob: file, type: "image/jpeg", quality: 0.92 });
        URL.revokeObjectURL(url);
        url = URL.createObjectURL(jpeg);
        img.src = url;
        await img.decode();
      }
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = h("canvas");
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", 0.82);
    } finally { URL.revokeObjectURL(url); }
  };

  const img = (src, attrs = {}) => {
    const el = h("img", { loading: "lazy", ...attrs });
    const url = Hub.store.photoUrl(src);
    if (typeof url === "string") el.src = url;
    else url.then((u) => (el.src = u), () => (el.alt = "This photo couldn't be loaded."));
    return el;
  };

  // cover: true lets people pick the photo that stands for the rest. The cover is simply the first one.
  const photoPicker = (start, cover, albums) => {
    // albums: { options, start } adds a "goes under" menu to each photo, kept in step with the list
    const list = [...(start || [])], tags = list.map((s, i) => (albums && albums.start && albums.start[i]) || "");
    const times = list.map((s, i) => (albums && albums.added && albums.added[i]) || 0); // when each photo was uploaded
    const says = list.map((s, i) => (albums && albums.captions && albums.captions[i]) || "");
    const strip = h("div.strip" + (albums ? ".roomy" : ""));
    const draw = () => strip.replaceChildren(...list.map((src, i) => h("div.thumb",
      img(src, { alt: "Photo " + (i + 1) }),
      h("button.icon-btn", { type: "button", "aria-label": "Remove photo " + (i + 1), onclick: () => { list.splice(i, 1); tags.splice(i, 1); times.splice(i, 1); says.splice(i, 1); draw(); } }, icon("close")),
      albums && h("input", { type: "text", maxlength: 120, placeholder: "Caption", "aria-label": `Caption for photo ${i + 1}`, value: says[i], oninput: (e) => (says[i] = e.target.value) }),
      albums && h("select", { "aria-label": `Where photo ${i + 1} goes`, onchange: (e) => (tags[i] = e.target.value) }, albums.options.map((o) => h("option", { value: o.id, selected: o.id === tags[i] }, o.name))),
      cover && (i === 0 ? h("span.cover-tag", icon("star"), "Cover")
        : h("button.linkish", { type: "button", "aria-label": `Use photo ${i + 1} as the cover`, onclick: () => { list.unshift(...list.splice(i, 1)); tags.unshift(...tags.splice(i, 1)); times.unshift(...times.splice(i, 1)); says.unshift(...says.splice(i, 1)); draw(); } }, "Use as cover")))));
    const input = h("input", { type: "file", accept: "image/*,.heic,.heif", multiple: true, onchange: async () => {
      const now = Date.now(); // photos chosen together count as one upload and keep their order
      for (const f of [...input.files]) {
        try { list.push(await shrink(f)); tags.push(""); times.push(now); says.push(""); }
        catch (e) { toast(`"${f.name}" couldn't be opened. Try saving it as a JPEG first.`); }
      }
      input.value = ""; draw();
    } });
    draw();
    return { el: h("div", strip, h("label.file", icon("upload"), "Choose photos", input)), get: () => list, tags: () => tags, times: () => times, says: () => says.map((s) => s.trim()) };
  };

  /* One form for everything. fields: [{ key, label, type, help, options, required }]
     types: text, textarea, date, number, url, select, people, photos */
  const form = ({ title, fields, value = {}, saveLabel = "Save", onSave, onDelete }) => {
    const get = {};
    const rows = fields.map((f) => {
      const v = value[f.key];
      const id = "f-" + f.key;
      if (f.type === "people") {
        const on = new Set(v || []);
        const box = h("div.chips", CONFIG.people.map((p) => {
          const c = h("input", { type: "checkbox", checked: on.has(p.id), onchange: () => (c.checked ? on.add(p.id) : on.delete(p.id)) });
          return h("label.chip.check", c, h("i", { style: { background: p.color } }), p.name);
        }));
        get[f.key] = () => CONFIG.people.map((p) => p.id).filter((i) => on.has(i));
        return h("fieldset", h("legend", f.label), f.help && h("p.help", f.help), box);
      }
      if (f.type === "custom") { // { el, get }: draws itself, and get() may return undefined to leave the value out
        const c = f.make(value);
        get[f.key] = c.get;
        return h("fieldset", h("legend", f.label), f.help && h("p.help", f.help), c.el);
      }
      if (f.type === "photos") {
        const p = photoPicker(v, f.cover, f.albums && { options: f.albums, start: value.albums, added: value.added, captions: f.captionsOf ? f.captionsOf(value) : value.captions });
        get[f.key] = p.get;
        if (f.albums) { get.albums = p.tags; get.added = p.times; get.captions = p.says; }
        return h("fieldset", h("legend", f.label), f.help && h("p.help", f.help), p.el);
      }
      const attrs = { id, name: f.key, required: f.required };
      let el;
      if (f.type === "textarea") el = h("textarea", { ...attrs, rows: f.rows || 4 });
      else if (f.type === "select") el = h("select", attrs, f.options.map((o) => h("option", { value: o.id }, o.name)));
      else el = h("input", { ...attrs, type: f.type || "text", autocomplete: "off", step: f.type === "number" ? "any" : null, list: f.suggest ? id + "-l" : null });
      if (v != null) el.value = v;
      get[f.key] = () => (f.type === "number" ? (el.value === "" ? null : +el.value) : el.value.trim());
      return h("div.field", h("label", { for: id }, f.label, !f.required && f.type !== "select" && h("span.opt", " (optional)")),
        f.help && h("p.help", f.help), el,
        f.suggest && h("datalist", { id: id + "-l" }, f.suggest.map((s) => h("option", { value: s }))));
    });
    const err = h("p.error", { role: "alert" });
    const f = h("form", { onsubmit: async (e) => {
      e.preventDefault();
      const out = { ...value };
      for (const k in get) out[k] = get[k]();
      delete out.sample;
      try {
        const problem = await onSave(out);
        if (typeof problem === "string") { err.textContent = problem; return; }
        d.close();
      } catch (x) { console.error(x); err.textContent = "That didn't save. Try again."; }
    } }, rows, err, h("div.actions",
      h("button.primary", { type: "submit" }, saveLabel),
      button("Cancel", null, () => d.close()),
      onDelete && button("Delete", null, () => confirm("Delete this for good?", "Delete", async () => { await onDelete(); d.close(); toast("Deleted"); }), ".danger.push")));
    const d = dialog(title, f);
    return d;
  };

  const lightbox = (src, alt) => dialog(alt || "Photo", img(src, { alt: alt || "", class: "full" }), ".wide");
  // Flip through photos: arrows, arrow keys, or a swipe. items: [{ src, title, note }]
  // extra(item, redraw, close) may return something to show under each photo
  const gallery = (items, at = 0, extra) => {
    const stage = h("div.stage"), title = h("b"), note = h("span.meta"), count = h("span.meta"), under = h("div.gallery-extra");
    const more = () => extra && under.replaceChildren(...[extra(items[at], more, () => d.close())].flat().filter(Boolean));
    const go = (n) => {
      at = (n + items.length) % items.length;
      const x = items[at];
      stage.replaceChildren(img(x.src, { alt: x.title || "Photo", loading: "eager" }));
      title.textContent = x.title || ""; note.textContent = x.note || ""; count.textContent = `${at + 1} of ${items.length}`;
      more();
      if (items.length > 1) img(items[(at + 1) % items.length].src, { loading: "eager" }); // have the next one ready
    };
    const arrow = (label, ic, by) => items.length > 1 && h("button.icon-btn", { type: "button", "aria-label": label, onclick: () => go(at + by) }, icon(ic));
    const d = dialog("Photos", h("div.gallery", { "aria-live": "polite" }, stage, h("div.gallery-bar", arrow("Previous photo", "left", -1), h("div.gallery-words", title, note, count), arrow("Next photo", "right", 1)), extra && under), ".wide.gallery-dialog" + (extra ? ".talky" : ""));
    d.addEventListener("keydown", (e) => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === "ArrowLeft") go(at - 1); if (e.key === "ArrowRight") go(at + 1); });
    let x0 = null;
    stage.addEventListener("touchstart", (e) => (x0 = e.touches.length === 1 ? e.touches[0].clientX : null), { passive: true });
    stage.addEventListener("touchend", (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 45) go(at + (dx < 0 ? 1 : -1)); x0 = null; });
    go(at);
    return d;
  };
  // Photos the whole family can see, from Updates and Travel. Private ones never count.
  const familyPhotos = () => [...new Set([...Hub.store.list("posts"), ...Hub.store.list("trips")].filter((r) => !r.seenBy).flatMap((r) => r.photos || []))].sort();
  // Where one of those came from, as short lines: "Avery: Girlhood", or "Mom and Dad's trip to Rome" and when
  function photoStory(src) {
    const has = (r) => !r.seenBy && (r.photos || []).includes(src);
    const p = Hub.store.list("posts").find(has);
    if (p) {
      const i = p.photos.indexOf(src), cap = p.captions ? p.captions[i] : i === 0 ? p.text : ""; // older posts had words for the whole set
      const by = p.by === "parents" ? CONFIG.people.filter((x) => !x.kid).map((x) => x.name).join(" + ") : person(p.by).name;
      if (cap) return [`${by}: ${cap}`];
      const who = by.replace(" + ", " and "); // no caption, so go by the section it's in
      return [{ friends: `${who} and friends`, work: `${who} and co. working hard`, outside: `${who} somewhere in the world`, life: `From ${who}'s life` }[Hub.albumOf(p, i)] || who];
    }
    const t = Hub.store.list("trips").find(has);
    if (!t) return [];
    const n = CONFIG.people.filter((x) => t.who.includes(x.id)).map((x) => x.name);
    const names = n.length > 2 ? n.slice(0, -1).join(", ") + ", and " + n[n.length - 1] : n.join(" and ");
    return [`${names}'s trip to ${t.place || t.country}`, t.date].filter(Boolean);
  }

  const photo = (src, alt) => h("button.photo", { type: "button", "aria-label": "Open photo: " + alt, onclick: () => lightbox(src, alt) }, img(src, { alt }));

  const day = (s) => (/^\d{4}-\d\d-\d\d$/.test(s || "") ? new Date(s + "T12:00") : new Date(s));
  const date = (s) => day(s).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
  const iso = (d) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const today = () => iso(new Date());
  const safeUrl = (u) => {
    if (!u) return null;
    try { const x = new URL(/^[a-z]+:/i.test(u) ? u : "https://" + u); return /^https?:$/.test(x.protocol) ? x.href : null; }
    catch (e) { return null; }
  };
  const link = (u, text, cls = "") => { const s = safeUrl(u); return s && h("a" + cls, { href: s, target: "_blank", rel: "noopener noreferrer" }, text); };

  const download = (name, text) => {
    const a = h("a", { href: URL.createObjectURL(new Blob([text], { type: "application/json" })), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  // Runs fn once we know who's here, asking first if we don't
  const needMe = (fn) => {
    if (Hub.me()) return fn();
    const d = dialog("Who's here?", h("div.stack", h("p", "Choose your name. This device will remember it."),
      h("div.people", CONFIG.people.map((p) => button(p.name, null, () => { Hub.setMe(p.id); d.close(); Hub.refresh(); fn(); })))), ".small");
  };

  Object.assign(Hub, { h, icon, person, names, list, who, button, chips, toast, dialog, confirm, form, photo, day, date, iso, today, link, download, img, shrink, needMe, gallery, familyPhotos, photoStory });

  /* Add a tab: see js/pages/_template.js */
  Hub.page = (p) => Hub.pages.push(p);
})();
