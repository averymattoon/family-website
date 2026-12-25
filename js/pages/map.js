/* World map. Each record is one trip: a place, who went, when, photos. */
(function () {
  const { h, icon, button, form, store, person } = Hub;
  const COL = { all: "#F2CB74", some: "#97C1E0" };
  const PIN = { all: "#b98211", some: "#2b73a0" }; // deeper, so pins stand out from the countries
  const LABEL = { all: "All of us together", some: "Some of us" };
  const everyone = CONFIG.people.map((p) => p.id);
  const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  // "all" for everyone together, "some" for a few, or one person's id when it was only them
  const kind = (t) => (same(t.who, everyone) ? "all" : t.who.length === 1 ? t.who[0] : "some");
  function standing(ts) {
    const been = [...new Set(ts.flatMap((t) => t.who))];
    return ts.some((t) => kind(t) === "all") ? "all" : been.length === 1 ? been[0] : "some";
  }
  // Gold for all of us, blue for a few, and one person's own color when it was only them, or when they're picked
  const paint = (k) => (show && !(show in LABEL) ? person(show).color : COL[k] || person(k).color);
  const pinPaint = (k) => (show && !(show in LABEL) ? person(show).line : PIN[k] || person(k).line);

  // The map file shortens some names; show them in full
  const FULL = { "Dominican Rep.": "Dominican Republic", "Bosnia and Herz.": "Bosnia and Herzegovina", "Central African Rep.": "Central African Republic", "Dem. Rep. Congo": "Democratic Republic of the Congo", "Congo": "Republic of the Congo", "Eq. Guinea": "Equatorial Guinea", "S. Sudan": "South Sudan", "W. Sahara": "Western Sahara", "Solomon Is.": "Solomon Islands", "Marshall Is.": "Marshall Islands", "N. Mariana Is.": "Northern Mariana Islands", "U.S. Virgin Is.": "U.S. Virgin Islands", "British Virgin Is.": "British Virgin Islands", "Cayman Is.": "Cayman Islands", "Cook Is.": "Cook Islands", "Falkland Is.": "Falkland Islands", "Faeroe Is.": "Faroe Islands", "Turks and Caicos Is.": "Turks and Caicos Islands", "St. Vin. and Gren.": "Saint Vincent and the Grenadines", "St. Kitts and Nevis": "Saint Kitts and Nevis", "Antigua and Barb.": "Antigua and Barbuda", "Fr. Polynesia": "French Polynesia", "Wallis and Futuna Is.": "Wallis and Futuna", "Pitcairn Is.": "Pitcairn Islands", "N. Cyprus": "Northern Cyprus", "S. Geo. and the Is.": "South Georgia", "Br. Indian Ocean Ter.": "British Indian Ocean Territory", "Indian Ocean Ter.": "Indian Ocean Territories", "Fr. S. Antarctic Lands": "French Southern Lands", "Heard I. and McDonald Is.": "Heard and McDonald Islands", "Ashmore and Cartier Is.": "Ashmore and Cartier Islands" };
  const full = (n) => FULL[n] || n;
  const shapes = topojson.feature(WORLD, WORLD.objects.countries).features;
  shapes.forEach((f) => (f.properties.name = full(f.properties.name)));
  // Private photos and notes live in their own record ("tripPrivate", same id), which the
  // database only sends to the people listed in seenBy. It also keeps a copy of the trip,
  // so nothing is lost if someone else deletes the public half.
  const saved = () => {
    const open = store.list("trips"), ids = new Set(open.map((t) => t.id));
    return [...open.map((t) => { const p = store.get("tripPrivate", t.id); return p ? { ...t, photos: p.photos, notes: p.notes, seenBy: p.seenBy, privacy: "photos" } : t.seenBy ? { ...t, privacy: "trip" } : t; }),
      ...store.list("tripPrivate").filter((p) => !ids.has(p.id)).map((p) => ({ ...p, privacy: "trip" }))]
      .map((t) => (FULL[t.country] ? { ...t, country: full(t.country) } : t)).filter((t) => byName.has(t.country));
  };
  const borders = topojson.mesh(WORLD, WORLD.objects.countries, (a, b) => a !== b);
  const nameOf = (f) => f.properties.name;
  const byName = new Map(shapes.map((f) => [nameOf(f), f]));
  const countries = [...byName.keys()].sort();
  const W = 960, H = 480;
  const proj = d3.geoNaturalEarth1().fitExtent([[4, 4], [W - 4, H - 4]], { type: "Sphere" });
  const path = d3.geoPath(proj);

  // What each button zooms to: west, south, east, north
  const REGIONS = [["North America", -168, 7, -52, 74], ["South America", -82, -56, -34, 13], ["Europe", -25, 34, 45, 71.5], ["Africa", -19, -36, 52, 38], ["Asia", 26, -11, 150, 60], ["Oceania", 110, -48, 179.5, 1]];
  // The map curves, so measure points all along the edges
  function frame([, w, s, e, n]) {
    const pts = d3.range(0, 1.01, 0.1).flatMap((t) => [[w + (e - w) * t, s], [w + (e - w) * t, n], [w, s + (n - s) * t], [e, s + (n - s) * t]]).map(proj);
    const [x0, x1] = d3.extent(pts, (p) => p[0]), [y0, y1] = d3.extent(pts, (p) => p[1]);
    const k = Math.min(W / (x1 - x0), H / (y1 - y0)), keep = (v, size) => Math.min(0, Math.max(size * (1 - k), v)); // never past the map's edge
    return d3.zoomIdentity.translate(keep(W / 2 - (k * (x0 + x1)) / 2, W), keep(H / 2 - (k * (y0 + y1)) / 2, H)).scale(k);
  }

  let show = null, picked = null, pinned = null, view = d3.zoomIdentity;

  const trips = () => {
    const list = saved();
    if (show !== "some") return list.filter((t) => !show || (show === "all" ? kind(t) === "all" : t.who.includes(show)));
    const best = colors(list);
    return list.filter((t) => best.get(t.country) === "some");
  };

  // ---------- Finding a place by name ----------
  // The list of towns is big, so it only loads when this page needs it.
  let towns = null;
  const loadTowns = () => (towns = towns || new Promise((ok) => {
    const s = h("script", { src: "data/cities.js" });
    s.onload = () => ok(window.CITIES || {}); s.onerror = () => ok({});
    document.head.append(s);
  }).then((c) => (window.CITIES = c)));
  const plain = (x) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[ðÐ]/g, "d").replace(/[øØ]/g, "o").replace(/ł/g, "l").replace(/['’.]/g, "").replace(/-/g, " ").trim().toLowerCase();
  const lists = {};
  const townsIn = (c) => lists[c] || !window.CITIES ? lists[c] || [] : (lists[c] = (CITIES[c] || "").split(";").filter(Boolean).map((r) => { const [name, x, y] = r.split("|"); return { name, key: plain(name), at: [+x, +y] }; }));
  function find(country, text) {
    const list = townsIn(country);
    // "Portland, OR" first, then the parts of "Rome and Florence" or "Rome, Italy"
    for (const t of [text, ...text.split(/,|&|\/|\band\b|\bnear\b/i)].map(plain).filter((x) => x.length > 1)) {
      const hit = list.find((c) => c.key === t) || list.find((c) => c.key.startsWith(t + ",")) || (t.length > 3 && list.find((c) => c.key.startsWith(t + " ")));
      if (hit) return hit;
    }
    return null;
  }
  // A pin placed on purpose wins; otherwise look the place up. No match means no pin, never a guess.
  const pinOf = (t) => (t.pin === false ? null : t.pin ? t.pin : t.place ? (find(t.country, t.place) || {}).at : null) || null;

  // ---------- Adding and editing ----------
  function pinField(value) {
    const W2 = 520, H2 = 300, note = h("p.pin-note", { role: "status" }), box = h("div.mini"), off = button("Remove the pin", null, () => { pin = null; own = false; gone = true; draw(); }, ".linkish");
    let country = value.country || countries[0], place = value.place || "", pin = value.pin || null, own = !!value.pin, gone = value.pin === false, name = "", k = 1;
    const mainland = () => { const f = byName.get(country), g = f.geometry; return g.type === "Polygon" ? f : g.coordinates.map((c) => ({ type: "Feature", geometry: { type: "Polygon", coordinates: c } })).sort((a, b) => d3.geoArea(b) - d3.geoArea(a))[0]; };
    function draw() {
      const land = mainland(), c = d3.geoCentroid(land), far = pin && d3.geoDistance(c, pin) > 0;
      const p = d3.geoAzimuthalEqualArea().rotate([-c[0], -c[1]]).fitExtent([[24, 24], [W2 - 24, H2 - 24]], { type: "FeatureCollection", features: [land, ...(far ? [{ type: "Feature", geometry: { type: "Point", coordinates: pin } }] : [])] });
      if (k > 1) { const at = p(pin || c); p.scale(p.scale() * k); const q = p(pin || c), t = p.translate(); p.translate([t[0] + W2 / 2 - q[0], t[1] + H2 / 2 - q[1]]); }
      p.clipExtent([[0, 0], [W2, H2]]);
      const d = d3.geoPath(p), svg = d3.create("svg").attr("viewBox", `0 0 ${W2} ${H2}`).attr("role", "img").attr("aria-label", `Map of ${country}. Tap to place the pin.`);
      svg.append("rect").attr("width", W2).attr("height", H2).attr("class", "sea");
      svg.append("g").selectAll("path").data(shapes).join("path").attr("d", d).attr("class", (f) => "land" + (nameOf(f) === country ? " here" : ""));
      svg.append("path").datum(borders).attr("d", d).attr("class", "borders");
      if (pin) svg.append("path").attr("d", DROP).attr("class", "drop").attr("transform", `translate(${p(pin)}) scale(1.5)`);
      svg.on("click", (e) => { const at = p.invert(d3.pointer(e)); if (at) { pin = at.map((v) => +v.toFixed(3)); own = true; gone = false; draw(); } });
      box.replaceChildren(svg.node(), h("div.zoom", h("button.icon-btn", { type: "button", "aria-label": "Zoom in", onclick: () => { k = Math.min(32, k * 2); draw(); } }, icon("plus")), h("button.icon-btn", { type: "button", "aria-label": "Zoom out", onclick: () => { k = Math.max(1, k / 2); draw(); } }, icon("minus"))));
      note.textContent = pin ? (own ? "Pin placed by hand. Tap the map to move it." : `Pin on ${name}. If that's not right, tap the map to move it.`)
        : place && !gone ? `"${place}" isn't in the list of places. Tap the map to put the pin where it belongs.` : "No pin yet. Type a city above, or tap the map.";
      off.hidden = !pin;
    }
    const look = () => { if (own || gone) return draw(); const hit = place && find(country, place); pin = hit ? hit.at : null; name = hit ? hit.name : ""; draw(); };
    draw();
    return {
      el: h("div", box, note, off),
      get: () => (own ? pin : gone ? false : null), // a looked-up pin follows the name; only hand-placed or removed ones are stored
      start(form) {
        const c = form.querySelector("#f-country"), t = form.querySelector("#f-place"), hints = h("datalist", { id: "towns" });
        t.setAttribute("list", "towns"); t.after(hints);
        const suggest = () => { const q = plain(t.value); hints.replaceChildren(...(q.length < 2 ? [] : townsIn(country).filter((x) => x.key.startsWith(q)).slice(0, 8).map((x) => h("option", { value: x.name })))); };
        c.addEventListener("change", () => { country = c.value; own = false; gone = false; k = 1; suggest(); look(); });
        t.addEventListener("input", () => { place = t.value.trim(); own = false; gone = false; suggest(); look(); });
        country = c.value; loadTowns().then(look);
      },
    };
  }

  // ---------- Who can see it ----------
  function privacyField(value) {
    const me = Hub.me();
    if (!store.privacy) return { el: h("p.meta", store.shared ? "Everyone in the family. Private trips need one more setup step from Avery." : "Everyone. Private trips work once the family has sign-ins."), get: () => undefined };
    let mode = value.privacy || "all", who = new Set(value.seenBy || [me, ...(value.who || [])]);
    who.add(me);
    const sel = h("select", { id: "f-privacy", "aria-label": "Who can see this?" }, [["all", "Everyone in the family"], ["photos", "Everyone sees the trip, but photos and notes are private"], ["trip", "The whole trip is private"]].map(([v, n]) => h("option", { value: v }, n)));
    sel.value = mode;
    const rest = h("div"), line = h("p.meta", { role: "status" });
    const tell = () => { const l = everyone.filter((id) => who.has(id)); line.textContent = l.length === 1 ? "Only you will see it." : `Only ${Hub.names(l)} will see ${mode === "trip" ? "this trip" : "the photos and notes"}.`; };
    const draw = () => {
      rest.replaceChildren(...(mode === "all" ? [] : [h("p.pick-who", "Who can see " + (mode === "trip" ? "it" : "them") + "?"), h("div.chips", CONFIG.people.map((p) => {
        const c = h("input", { type: "checkbox", checked: who.has(p.id), disabled: p.id === me, onchange: () => { c.checked ? who.add(p.id) : who.delete(p.id); tell(); } });
        return h("label.chip.check", c, h("i", { style: { background: p.color } }), p.id === me ? "You" : p.name);
      })), line]));
      tell();
    };
    sel.addEventListener("change", () => { mode = sel.value; draw(); });
    draw();
    return { el: h("div", sel, rest), get: () => ({ mode, seenBy: everyone.filter((id) => who.has(id)) }) };
  }

  // Whatever the order, private things are never public for a moment and photos are never orphaned
  async function saveTrip(v, rule) {
    const { privacy, seenBy, ...t } = v, id = t.id || crypto.randomUUID(), had = store.get("tripPrivate", id);
    delete t.lonlat; // older trips kept a rough spot here
    if (!rule) rule = { mode: privacy || "all", seenBy };
    if (rule.mode === "photos") {
      const p = await store.save("tripPrivate", { ...t, id, seenBy: rule.seenBy }, true);
      await store.save("trips", { ...t, id, photos: [], notes: "" }, true);
      return p;
    }
    await store.save("trips", { ...t, id, ...(rule.mode === "trip" && { seenBy: rule.seenBy }) }, true);
    if (had) await store.remove("tripPrivate", id, true);
  }

  function edit(t, preset) {
    let field;
    const d = form({
      title: t ? "Edit trip" : "Add a trip", value: t || { who: Hub.me() ? [Hub.me()] : [], ...preset }, saveLabel: "Save trip",
      fields: [
        { key: "country", label: "Country", type: "select", options: countries.map((c) => ({ id: c, name: c })) },
        { key: "place", label: "City or place", help: "Start typing and pick from the list." },
        { key: "pin", label: "Pin on the map", type: "custom", make: (v) => (field = pinField(v)) },
        { key: "who", label: "Who went on this trip?", type: "people", help: "Tick everyone who was there together." },
        { key: "date", label: "When", help: "Any way you like, such as June 2019." },
        { key: "notes", label: "What do you remember?", type: "textarea", rows: 3 },
        { key: "photos", label: "Photos", type: "photos", cover: true, help: "The cover is the one that shows when you point at the pin." },
        { key: "rule", label: "Who can see this?", type: "custom", make: privacyField },
      ],
      onSave: async (v) => {
        if (!v.who.length) return "Tick at least one person.";
        const { rule, ...trip } = v;
        await saveTrip(trip, rule);
        picked = v.country; pinned = null;
        Hub.refresh();
      },
      onDelete: t && (async () => {
        if (store.get("tripPrivate", t.id)) await store.remove("tripPrivate", t.id, true);
        if (store.get("trips", t.id)) await store.remove("trips", t.id, true);
        Hub.refresh();
      }),
    });
    field.start(d);
  }

  const tripCard = (t) => h("article.trip", { style: { "border-color": paint(kind(t)) } },
    h("h3", t.place || t.country), h("p.meta", [t.place && t.country, t.date].filter(Boolean).join(", ")),
    h("p", Hub.names(t.who)), t.privacy && h("p.private", icon("lock"), `${t.privacy === "photos" ? "Photos and notes: only" : "Only"} ${t.seenBy.length === 1 ? "you" : Hub.names(t.seenBy)}`), t.notes && h("p", t.notes),
    (t.photos || []).length > 0 && h("div.strip", t.photos.map((s, i) => h("button.photo", { type: "button", "aria-label": `Open photo ${i + 1} of ${t.place || t.country}`, onclick: () => Hub.gallery(t.photos.map((src) => ({ src, title: t.place || t.country, note: t.date || "" })), i) }, Hub.img(s, { alt: "" })))),
    t.place && t.pin !== false && window.CITIES && !pinOf(t) && h("p.meta", "No pin yet. Edit this trip to place it on the map."),
    button("Edit or add photos", null, () => edit(t), ".linkish"));

  const colors = (list) => new Map(d3.groups(list, (t) => t.country).map(([c, ts]) => [c, standing(ts)]));

  const DROP = "M0 0C-1.6-4.2-6.5-7.6-6.5-12.6A6.5 6.5 0 0 1 6.5-12.6C6.5-7.6 1.6-4.2 0 0Z"; // a map pin whose tip is the exact spot

  function draw(box) {
    const list = trips();
    const best = colors(list);

    const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img").attr("aria-label", "World map of family trips. The same trips are listed below the map.");
    const g = svg.append("g");
    g.append("path").attr("d", path({ type: "Sphere" })).attr("class", "sea");
    const tip = h("div.tip");
    const showTip = (e, ...rows) => {
      tip.replaceChildren(...rows.filter(Boolean));
      const r = box.getBoundingClientRect();
      tip.style.left = Math.max(0, Math.min(e.clientX - r.left + 14, r.width - 250)) + "px"; tip.style.top = e.clientY - r.top + 14 + "px";
      tip.classList.add("show");
    };
    const hide = () => tip.classList.remove("show");
    const say = (e, name) => {
      const n = list.filter((t) => t.country === name), people = everyone.filter((id) => n.some((t) => t.who.includes(id)));
      showTip(e, h("b", name), h("span", people.length ? Hub.names(people) : "Nobody yet"));
    };
    // Everything the pin stands for: the place, then each trip there
    const sayPin = (e, ts) => {
      const cover = ts.flatMap((t) => t.photos || [])[0];
      showTip(e, cover && Hub.img(cover, { alt: "", loading: "eager" }), h("b", ts[0].place || ts[0].country), ts[0].place && h("span.dim", ts[0].country),
        ...ts.slice(0, 4).map((t) => h("span", Hub.names(t.who) + (t.date ? `, ${t.date}` : ""))), ts.length === 1 && ts[0].notes && h("span.dim", ts[0].notes.length > 90 ? ts[0].notes.slice(0, 88) + "..." : ts[0].notes));
    };
    const clear = () => { if (picked) { picked = pinned = null; Hub.refresh(); } };
    const pick = (name, pin) => {
      picked = name; pinned = pin || null; Hub.refresh();
      if (innerWidth < 1250) document.getElementById("picked").scrollIntoView({ block: "nearest" });
    };
    g.append("g").selectAll("path").data(shapes).join("path").attr("d", path)
      .attr("class", "land")
      .style("fill", (f) => (best.has(nameOf(f)) ? paint(best.get(nameOf(f))) : null))
      .on("pointermove", (e, f) => e.pointerType === "mouse" && say(e, nameOf(f))).on("pointerleave", hide)
      .on("click", (e, f) => { e.stopPropagation(); pick(nameOf(f)); });
    svg.on("click", clear); // the sea, or the space around the globe
    g.append("path").datum(borders).attr("d", path).attr("class", "borders");
    // Drawn last and in one piece, so it looks the same along coasts and land borders
    if (picked) g.append("path").datum(byName.get(picked)).attr("d", path).attr("class", "outline");
    // Trips to the same spot share one pin. The biggest group picks its color.
    const spots = d3.groups(list.map((t) => ({ t, at: pinOf(t) })).filter((x) => x.at), (x) => x.at.map((v) => v.toFixed(1)).join()).map(([, l]) => ({ at: l[0].at, trips: l.map((x) => x.t) }));
    const pins = g.append("g").selectAll("g").data(spots).join("g")
      .attr("class", (d) => "pin" + (pinned && d.trips.some((t) => pinned.includes(t.id)) ? " on" : "")).attr("tabindex", 0).attr("role", "button")
      .attr("aria-label", (d) => `${d.trips[0].place || d.trips[0].country}: ${d.trips.map((t) => Hub.names(t.who)).join("; ")}`)
      .on("pointerenter pointermove", (e, d) => e.pointerType === "mouse" && sayPin(e, d.trips)).on("pointerleave", hide)
      .on("click", (e, d) => { e.stopPropagation(); pick(d.trips[0].country, d.trips.map((t) => t.id)); })
      .on("keydown", (e, d) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(d.trips[0].country, d.trips.map((t) => t.id)); } });
    pins.append("circle").attr("r", 13).attr("cy", -9).attr("class", "hit"); // easier to tap
    pins.append("path").attr("d", DROP).style("fill", (d) => pinPaint(standing(d.trips)));
    pins.append("circle").attr("r", 2.3).attr("cy", -12.6).attr("class", "dot");
    const apply = (t) => {
      view = t; g.attr("transform", t);
      pins.attr("transform", (d) => `translate(${proj(d.at)}) scale(${1 / t.k})`);
      svg.style("touch-action", t.k > 1 ? "none" : "pan-y");
    };
    // Scrolling the page past the map shouldn't zoom it; the buttons and pinch do.
    const zoom = d3.zoom().scaleExtent([1, 14]).translateExtent([[0, 0], [W, H]])
      .filter((e) => (e.type === "wheel" ? e.ctrlKey || e.metaKey : e.touches ? e.touches.length > 1 || view.k > 1 : !e.button))
      .on("zoom", (e) => apply(e.transform));
    svg.call(zoom).on("dblclick.zoom", null).call(zoom.transform, view);
    const glide = (ms) => svg.transition().duration(matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms);
    const by = (k) => glide(250).call(zoom.scaleBy, k), go = (t) => glide(600).call(zoom.transform, t);
    box.append(svg.node(), tip, h("div.zoom",
      h("button.icon-btn", { type: "button", "aria-label": "Zoom in", onclick: () => by(1.8) }, icon("plus")),
      h("button.icon-btn", { type: "button", "aria-label": "Zoom out", onclick: () => by(1 / 1.8) }, icon("minus")),
      h("button", { type: "button", onclick: () => go(d3.zoomIdentity) }, "Whole world"),
      REGIONS.map((x) => h("button", { type: "button", onclick: () => go(frame(x)) }, x[0]))));
  }

  // ---------- One person's trips ----------
  // Shows photos everyone may see. Private ones stay inside the trip itself.
  const year = (t) => +((String(t.date || "").match(/\b(19|20)\d\d\b/) || [0])[0]);
  function reel(p) {
    const open = (t) => (t.privacy ? [] : t.photos || []);
    const list = trips().filter((t) => open(t).length || t.place || t.date || t.notes)
      .sort((a, b) => !!open(b).length - !!open(a).length || year(b) - year(a) || b.updatedAt - a.updatedAt);
    const where = (t) => [t.place && t.country, t.date].filter(Boolean).join(", ");
    const slides = list.flatMap((t) => open(t).map((src) => ({ src, trip: t.id, title: t.place || t.country, note: [where(t), Hub.names(t.who)].filter(Boolean).join(". ") })));
    if (!list.length) return h("section.reel", { id: "reel" }, h("h2", `${p.name}'s trips`), h("p.empty", `No trip details for ${p.name} yet. Add a trip with a place or some photos and it shows up here.`));
    const row = h("ul.reel-row", { tabindex: "0", "aria-label": `${p.name}'s trips` }, list.map((t) => {
      const n = open(t).length;
      return h("li", h("button.reel-card", { type: "button", onclick: () => {
        if (n) return Hub.gallery(slides, slides.findIndex((s) => s.trip === t.id));
        picked = t.country; pinned = [t.id]; Hub.refresh(); document.getElementById("picked").scrollIntoView({ block: "center" });
      } },
        n ? h("span.reel-photo", Hub.img(open(t)[0], { alt: "" }), n > 1 && h("span.reel-count", `${n} photos`)) : h("span.reel-photo.plain", { style: { background: p.color } }, t.country),
        h("b", t.place || t.country), h("span.meta", where(t) || " "), h("span.meta", t.privacy ? "Private photos, open to see" : t.who.length > 1 ? "With " + Hub.names(t.who.filter((x) => x !== p.id)) : "")));
    }));
    const slide = (by) => row.scrollBy({ left: by * row.clientWidth * 0.8, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    return h("section.reel", { id: "reel" }, h("div.reel-head", h("h2", `${p.name}'s trips`),
      h("div.row", slides.length > 0 && button("Flip through all photos", null, () => Hub.gallery(slides, 0)),
        h("button.icon-btn", { type: "button", "aria-label": "Earlier in the row", onclick: () => slide(-1) }, icon("left")), h("button.icon-btn", { type: "button", "aria-label": "Further along the row", onclick: () => slide(1) }, icon("right")))), row);
  }

  const hasPhotos = (t) => (t.photos || []).length > 0;

  Hub.page({
    id: "map", title: "Where we've been", nav: "Travel", collections: ["trips", "tripPrivate"],
    help: "Tap a country or a pin to see its trips and photos, or to add one.",
    status: () => { const n = new Set(saved().map((t) => t.country)).size; return `${n} ${n === 1 ? "country" : "countries"} so far`; },
    action: () => button("Add a trip", null, () => edit(), ".primary"),
    home: () => {
      const best = colors(saved());
      const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H - 30}`).attr("aria-hidden", "true");
      svg.append("g").selectAll("path").data(shapes.filter((f) => nameOf(f) !== "Antarctica")).join("path").attr("d", path).attr("class", "land").style("fill", (f) => (best.has(nameOf(f)) ? COL[best.get(nameOf(f))] || person(best.get(nameOf(f))).color : null));
      svg.append("path").datum(borders).attr("d", path).attr("class", "borders");
      return h("section.world", h("div.wrap", h("div", h("h2", "Where we've been"), h("p", `${best.size} ${best.size === 1 ? "country" : "countries"} between the four of us.`), h("a.btn", { href: "#map" }, "Open the map")), h("div", svg.node())));
    },
    render(el) {
      const all = saved(), box = h("div.map");
      const count = (f) => new Set(all.filter(f).map((t) => t.country)).size;
      // Trips at the pin you tapped come first
      const first = (t) => (pinned && pinned.includes(t.id) ? 0 : hasPhotos(t) ? 1 : 2); // then ones with photos
      const visit = (c) => { picked = c; pinned = null; Hub.refresh(); document.getElementById("picked").scrollIntoView({ block: "start" }); };
      const one = show && !(show in LABEL) ? person(show) : null;
      const here = picked && trips().filter((t) => t.country === picked).sort((a, b) => first(a) - first(b));
      if (!window.CITIES && all.some((t) => t.place)) loadTowns().then(() => location.hash === "#map" && !document.querySelector("dialog[open]") && Hub.refresh());
      el.append(
        Hub.chips([{ id: null, name: `Everything (${count(() => true)})` },
          ...Object.keys(LABEL).map((k) => ({ id: k, name: `${LABEL[k]} (${[...colors(all).values()].filter((v) => v === k).length})`, color: COL[k] })),
          ...CONFIG.people.map((p) => ({ id: p.id, name: `${p.name} (${count((t) => t.who.includes(p.id))})`, color: p.color }))],
          (x) => x === show, (x) => { show = x; Hub.refresh(); }, "Show trips by"),
        Hub.me() ? h("p.my-color", h("i", { style: { background: person(Hub.me()).color } }), "This is your color.", button("Change it", null, Hub.pickColor, ".linkish")) : "",
        h("div.map-wrap", box, h("aside", { id: "picked", "aria-live": "polite" },
          picked ? [h("div.picked-head", h("h2", picked), h("button.icon-btn", { type: "button", "aria-label": `Close ${picked}`, onclick: () => { picked = pinned = null; Hub.refresh(); } }, icon("close"))), here.length ? here.map(tripCard) : h("p", "No trips here yet."),
            button(`Add a trip to ${picked}`, null, () => edit(null, { country: picked }))]
            : one ? [h("h2", one.name), h("p", `${count((t) => t.who.includes(one.id))} countries. Pick one on the map, or scroll through the trips below.`)]
            : [h("h2", "Pick a country"), h("p", "Its trips and photos show up here.")])),
        one ? reel(one) : "",
        h("section", h("h2", one ? `Everywhere ${one.name} has been` : "Every country"), trips().length ? h("ul.places", d3.groups(trips(), (t) => t.country).sort((a, b) => d3.ascending(a[0], b[0])).map(([c, ts]) =>
          h("li", { style: { "border-color": paint(colors(ts).get(c)) } }, h("button", { type: "button", "data-k": "c" + c, onclick: () => visit(c) },
            h("b", c), h("span.meta", colors(ts).get(c) === "all" ? "All of us" : Hub.names(everyone.filter((id) => ts.some((t) => t.who.includes(id)))))),
            !show && ts.some(hasPhotos) && button("See photos", null, () => visit(c), ".linkish.see")))) : h("p.empty", "No trips to show.")));
      draw(box);
    },
  });
  // Clicking any empty part of the page lets go of the country too
  document.addEventListener("click", (e) => {
    if (!picked || location.hash !== "#map" || !e.target.isConnected || e.target.closest("button, a, input, select, label, svg, .trip, .photo, header, footer, dialog")) return;
    picked = pinned = null; Hub.refresh();
  });
})();
