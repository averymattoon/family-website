/* World map. Each record is one trip: a place, who went, when, photos. */
(function () {
  const { h, icon, button, form, store, person } = Hub;
  const COL = { all: "#d99a00", some: "#2f7fae" };
  const LABEL = { all: "All of us together", some: "Some of us" };
  const everyone = CONFIG.people.map((p) => p.id);
  const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  const kind = (t) => (same(t.who, everyone) ? "all" : "some");
  // Gold and blue for the whole family; one person's own color when they're picked
  const paint = (k) => (show && !(show in LABEL) ? person(show).color : COL[k]);

  // The map file shortens some names; show them in full
  const FULL = { "Dominican Rep.": "Dominican Republic", "Bosnia and Herz.": "Bosnia and Herzegovina", "Central African Rep.": "Central African Republic", "Dem. Rep. Congo": "Democratic Republic of the Congo", "Congo": "Republic of the Congo", "Eq. Guinea": "Equatorial Guinea", "S. Sudan": "South Sudan", "W. Sahara": "Western Sahara", "Solomon Is.": "Solomon Islands", "Marshall Is.": "Marshall Islands", "N. Mariana Is.": "Northern Mariana Islands", "U.S. Virgin Is.": "U.S. Virgin Islands", "British Virgin Is.": "British Virgin Islands", "Cayman Is.": "Cayman Islands", "Cook Is.": "Cook Islands", "Falkland Is.": "Falkland Islands", "Faeroe Is.": "Faroe Islands", "Turks and Caicos Is.": "Turks and Caicos Islands", "St. Vin. and Gren.": "Saint Vincent and the Grenadines", "St. Kitts and Nevis": "Saint Kitts and Nevis", "Antigua and Barb.": "Antigua and Barbuda", "Fr. Polynesia": "French Polynesia", "Wallis and Futuna Is.": "Wallis and Futuna", "Pitcairn Is.": "Pitcairn Islands", "N. Cyprus": "Northern Cyprus", "S. Geo. and the Is.": "South Georgia", "Br. Indian Ocean Ter.": "British Indian Ocean Territory", "Indian Ocean Ter.": "Indian Ocean Territories", "Fr. S. Antarctic Lands": "French Southern Lands", "Heard I. and McDonald Is.": "Heard and McDonald Islands", "Ashmore and Cartier Is.": "Ashmore and Cartier Islands" };
  const full = (n) => FULL[n] || n;
  const shapes = topojson.feature(WORLD, WORLD.objects.countries).features;
  shapes.forEach((f) => (f.properties.name = full(f.properties.name)));
  const saved = () => store.list("trips").map((t) => (FULL[t.country] ? { ...t, country: full(t.country) } : t)).filter((t) => byName.has(t.country));
  const borders = topojson.mesh(WORLD, WORLD.objects.countries, (a, b) => a !== b);
  const nameOf = (f) => f.properties.name;
  const byName = new Map(shapes.map((f) => [nameOf(f), f]));
  const countries = [...byName.keys()].sort();
  const W = 960, H = 480;
  const proj = d3.geoNaturalEarth1().fitExtent([[4, 4], [W - 4, H - 4]], { type: "Sphere" });
  const path = d3.geoPath(proj);

  let show = null, picked = null, spot = null, view = d3.zoomIdentity;

  const trips = () => saved().filter((t) => !show || (show in LABEL ? kind(t) === show : t.who.includes(show)));

  const edit = (t, preset) => form({
    title: t ? "Edit trip" : "Add a trip", value: t || { who: Hub.me() ? [Hub.me()] : [], ...preset }, saveLabel: "Save trip",
    fields: [
      { key: "country", label: "Country", type: "select", options: countries.map((c) => ({ id: c, name: c })) },
      { key: "place", label: "City or place", help: preset && preset.lonlat ? "The pin goes where you tapped the map." : "" },
      { key: "who", label: "Who went on this trip?", type: "people", help: "Tick everyone who was there together." },
      { key: "date", label: "When", help: "Any way you like, such as June 2019." },
      { key: "notes", label: "What do you remember?", type: "textarea", rows: 3 },
      { key: "photos", label: "Photos", type: "photos" },
    ],
    onSave: (v) => {
      if (!v.who.length) return "Tick at least one person.";
      if (!v.country) return "Choose a country.";
      // A pin only makes sense inside the country it was dropped in
      if (v.lonlat && !d3.geoContains(byName.get(v.country), v.lonlat)) delete v.lonlat;
      picked = v.country; spot = null;
      return store.save("trips", v);
    },
    onDelete: t && (() => store.remove("trips", t.id)),
  });

  const tripCard = (t) => h("article.trip", { style: { "border-color": paint(kind(t)) } },
    h("h3", t.place || t.country), h("p.meta", [t.place && t.country, t.date].filter(Boolean).join(", ")),
    h("p", Hub.names(t.who)), t.notes && h("p", t.notes),
    (t.photos || []).length > 0 && h("div.strip", t.photos.map((s, i) => Hub.photo(s, `${t.place || t.country}, photo ${i + 1}`))),
    button("Edit or add photos", null, () => edit(t), ".linkish"));

  // A country takes the color of its biggest gathering
  function colors(list) {
    const best = new Map(), rank = { some: 1, all: 2 };
    list.forEach((t) => { const k = kind(t); if (!best.has(t.country) || rank[k] > rank[best.get(t.country)]) best.set(t.country, k); });
    return best;
  }

  function draw(box) {
    const list = trips();
    const best = colors(list);

    const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img").attr("aria-label", "World map of family trips. The same trips are listed below the map.");
    const g = svg.append("g");
    g.append("path").attr("d", path({ type: "Sphere" })).attr("class", "sea");
    const tip = h("div.tip");
    const say = (e, name) => {
      const n = list.filter((t) => t.country === name);
      const people = everyone.filter((id) => n.some((t) => t.who.includes(id)));
      tip.replaceChildren(h("b", name), h("span", people.length ? Hub.names(people) : "Nobody yet"));
      const r = box.getBoundingClientRect();
      tip.style.left = Math.max(0, Math.min(e.clientX - r.left + 14, r.width - 190)) + "px"; tip.style.top = e.clientY - r.top + 14 + "px";
      tip.classList.add("show");
    };
    const pick = (e, name) => {
      spot = proj.invert(view.invert(d3.pointer(e, svg.node())));
      picked = name; Hub.refresh();
      if (innerWidth < 900) document.getElementById("picked").scrollIntoView({ block: "nearest" });
    };
    g.append("g").selectAll("path").data(shapes).join("path").attr("d", path)
      .attr("class", (f) => "land" + (nameOf(f) === picked ? " picked" : ""))
      .style("fill", (f) => (best.has(nameOf(f)) ? paint(best.get(nameOf(f))) : null))
      .on("pointermove", (e, f) => e.pointerType === "mouse" && say(e, nameOf(f))).on("pointerleave", () => tip.classList.remove("show"))
      .on("click", (e, f) => pick(e, nameOf(f)));
    g.append("path").datum(borders).attr("d", path).attr("class", "borders");
    const pins = g.append("g").selectAll("circle").data(list.filter((t) => t.lonlat || t.place)).join("circle")
      .attr("class", "pin").style("fill", (t) => paint(kind(t)))
      .attr("transform", (t) => `translate(${proj(t.lonlat || d3.geoCentroid(byName.get(t.country)))})`)
      .on("pointermove", (e, t) => e.pointerType === "mouse" && say(e, t.country)).on("pointerleave", () => tip.classList.remove("show"))
      .on("click", (e, t) => pick(e, t.country));
    const apply = (t) => {
      view = t; g.attr("transform", t);
      pins.attr("r", 5 / t.k).style("stroke-width", 2 / t.k);
      svg.style("touch-action", t.k > 1 ? "none" : "pan-y");
    };
    // Scrolling the page past the map shouldn't zoom it; the buttons and pinch do.
    const zoom = d3.zoom().scaleExtent([1, 14]).translateExtent([[0, 0], [W, H]])
      .filter((e) => (e.type === "wheel" ? e.ctrlKey || e.metaKey : e.touches ? e.touches.length > 1 || view.k > 1 : !e.button))
      .on("zoom", (e) => apply(e.transform));
    svg.call(zoom).on("dblclick.zoom", null).call(zoom.transform, view);
    const by = (k) => svg.transition().duration(matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 250).call(zoom.scaleBy, k);
    box.append(svg.node(), tip, h("div.zoom",
      h("button.icon-btn", { type: "button", "aria-label": "Zoom in", onclick: () => by(1.8) }, icon("plus")),
      h("button.icon-btn", { type: "button", "aria-label": "Zoom out", onclick: () => by(1 / 1.8) }, icon("minus")),
      h("button", { type: "button", onclick: () => svg.call(zoom.transform, d3.zoomIdentity) }, "Whole world")));
  }

  Hub.page({
    id: "map", title: "Where we've been", nav: "Travel", collections: ["trips"],
    help: "Tap a country to see its trips and photos, or to add one.",
    status: () => { const n = new Set(saved().map((t) => t.country)).size; return `${n} ${n === 1 ? "country" : "countries"} so far`; },
    action: () => button("Add a trip", null, () => edit(), ".primary"),
    home: () => {
      const best = colors(saved());
      const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H - 30}`).attr("aria-hidden", "true");
      svg.append("g").selectAll("path").data(shapes.filter((f) => nameOf(f) !== "Antarctica")).join("path").attr("d", path).attr("class", "land").style("fill", (f) => (best.has(nameOf(f)) ? COL[best.get(nameOf(f))] : null));
      svg.append("path").datum(borders).attr("d", path).attr("class", "borders");
      return h("section.world", h("div.wrap", h("div", h("h2", "Where we've been"), h("p", `${best.size} ${best.size === 1 ? "country" : "countries"} between the four of us.`), h("a.btn", { href: "#map" }, "Open the map")), h("div", svg.node())));
    },
    render(el) {
      const all = saved(), box = h("div.map");
      const count = (f) => new Set(all.filter(f).map((t) => t.country)).size;
      const here = picked && trips().filter((t) => t.country === picked);
      el.append(
        Hub.chips([{ id: null, name: `Everything (${count(() => true)})` },
          ...Object.keys(LABEL).map((k) => ({ id: k, name: `${LABEL[k]} (${count((t) => kind(t) === k)})`, color: COL[k] })),
          ...CONFIG.people.map((p) => ({ id: p.id, name: `${p.name} (${count((t) => t.who.includes(p.id))})`, color: p.color }))],
          (x) => x === show, (x) => { show = x; Hub.refresh(); }, "Show trips by"),
        h("div.map-wrap", box, h("aside", { id: "picked", "aria-live": "polite" },
          picked ? [h("h2", picked), here.length ? here.map(tripCard) : h("p", "No trips here yet."),
            button(`Add a trip to ${picked}`, null, () => edit(null, { country: picked, lonlat: spot || undefined }))]
            : [h("h2", "Pick a country"), h("p", "Its trips and photos show up here.")])),
        h("section", h("h2", "Every country"), trips().length ? h("ul.places", d3.groups(trips(), (t) => t.country).sort((a, b) => d3.ascending(a[0], b[0])).map(([c, ts]) =>
          h("li", h("button", { type: "button", "data-k": "c" + c, style: { "border-color": paint(colors(ts).get(c)) }, onclick: () => { picked = c; spot = null; Hub.refresh(); document.getElementById("picked").scrollIntoView({ block: "center" }); } },
            h("b", c), h("span.meta", colors(ts).get(c) === "all" ? "All of us" : Hub.names(everyone.filter((id) => ts.some((t) => t.who.includes(id))))))))) : h("p.empty", "No trips to show.")));
      draw(box);
    },
  });
})();
