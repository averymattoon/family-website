/* Mom's dinner recipes: search, filter, pick, and ask for tonight. */
(function () {
  const { h, icon, button, form, store, needMe } = Hub;
  let q = "", cuisine = null, have = new Set(), filtersOpen = innerWidth > 900;

  const all = () => store.list("recipes").sort((a, b) => a.name.localeCompare(b.name));
  const lines = (s) => (s || "").split("\n").map((x) => x.trim()).filter(Boolean);
  const mains = (r) => (r.main || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  const uniq = (a) => [...new Set(a)].sort();

  const wants = (r) => store.list("wants").filter((w) => w.recipe === r.id);
  const wanted = () => all().filter((r) => wants(r).length).sort((a, b) => wants(b).length - wants(a).length);
  const askers = (r) => Hub.names(wants(r).map((w) => w.by));

  const edit = (r) => form({
    title: r ? "Edit recipe" : "Add a recipe", value: r || { by: "mom" }, saveLabel: "Save recipe",
    fields: [
      { key: "name", label: "Recipe name", required: true },
      { key: "cuisine", label: "Cuisine", required: true, suggest: uniq(all().map((x) => x.cuisine)) },
      { key: "main", label: "Main ingredients", required: true, help: "Separate with commas, like: chicken, rice, lemon. These become the filter buttons." },
      { key: "minutes", label: "Minutes to make", type: "number" },
      { key: "serves", label: "Serves", type: "number" },
      { key: "ingredients", label: "Shopping list", type: "textarea", rows: 7, help: "One per line, with amounts." },
      { key: "steps", label: "Steps", type: "textarea", rows: 7, help: "One per line." },
      { key: "notes", label: "Mom's notes", type: "textarea", rows: 2 },
      { key: "photos", label: "Photo", type: "photos" },
    ],
    onSave: (v) => store.save("recipes", v),
    onDelete: r && (async () => { for (const w of wants(r)) await store.remove("wants", w.id, true); await store.remove("recipes", r.id); }),
  });

  const facts = (r) => [r.cuisine, r.minutes && r.minutes + " min", r.serves && "serves " + r.serves].filter(Boolean).join(", ");

  const want = (r) => needMe(() => store.toggle("wants", { id: `${r.id}_${Hub.me()}`, recipe: r.id, by: Hub.me() }));
  // Recipes without a photo get a plain colored cover
  const TINTS = ["#dfe7e1", "#dde5eb", "#ebe0dd", "#e6e4da"];
  const cover = (r) => ((r.photos || []).length ? Hub.img(r.photos[0], { alt: "" }) : h("span.cover", { style: { background: TINTS[uniq(all().map((x) => x.cuisine)).indexOf(r.cuisine) % TINTS.length] } }, r.cuisine));

  function open(id) {
    const r = store.get("recipes", id);
    const d = Hub.dialog(r.name, h("div.recipe",
      (r.photos || []).length > 0 && Hub.img(r.photos[0], { alt: r.name, class: "full" }),
      h("p.meta", facts(r)),
      r.notes && h("p.note", r.notes),
      h("h3", "What you need"),
      h("ul.checks", lines(r.ingredients).map((x) => h("li", h("label", h("input", { type: "checkbox" }), h("span", x))))),
      h("h3", "What to do"),
      h("ol.steps", lines(r.steps).map((x) => h("li", x))),
      h("div.actions", button("Edit recipe", "edit", () => { d.close(); edit(r); }))), ".wide");
  }

  function results() {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return all().filter((r) => (!cuisine || r.cuisine === cuisine) && [...have].every((x) => mains(r).includes(x)) &&
      words.every((w) => [r.name, r.cuisine, r.main, r.ingredients].join(" ").toLowerCase().includes(w)));
  }

  const pick = () => { const l = results(); l.length ? open(l[Math.floor(Math.random() * l.length)].id) : Hub.toast("Nothing matches those choices."); };
  const asks = () => h("ul.asks", wanted().slice(0, 5).map((r) => h("li", button(r.name, null, () => open(r.id), ".linkish"), h("span.meta", "for " + askers(r)))));

  Hub.page({
    id: "recipes", title: "Mom's recipes", nav: "Recipes", collections: ["recipes", "wants"],
    help: "Find something by cuisine or by what's in the fridge, then ask for the one you want.",
    status: () => { const n = all().length; return n ? `${n} dinners to choose from` : "No recipes yet"; },
    action: () => [button("Add a recipe", null, () => edit(), ".primary"), button("Pick one for us", null, pick)],
    home: () => h("section.wrap.split", h("div", h("h2", "What's for dinner?"),
      h("p", wanted().length ? "Here's what people are asking for." : "Nobody has put in a request yet."), h("a.btn", { href: "#recipes" }, "Browse recipes")), asks()),
    render(el) {
      const grid = h("div.results");
      const draw = () => {
        const list = results();
        grid.replaceChildren(
          h("p.count", { role: "status" }, list.length === 1 ? "1 dinner" : `${list.length} dinners`),
          list.length ? h("div.recipes", list.map((r) => h("article",
            h("button.recipe-open", { type: "button", "data-k": "open" + r.id, onclick: () => open(r.id) }, cover(r), h("b", r.name), h("span.meta", facts(r))),
            h("button.want.plain", { type: "button", "data-k": "want" + r.id, "aria-pressed": String(wants(r).some((w) => w.by === Hub.me())), onclick: () => want(r) },
              icon("heart"), wants(r).length ? `Wanted by ${askers(r)}` : "I want this"))))
            : h("p.empty", all().length ? "Nothing matches all of that. Try removing one choice." : "No recipes yet. Add the first one."));
      };
      const search = h("input", { type: "search", id: "q", "data-k": "q", value: q, placeholder: "Chicken, tacos, lemon", oninput: () => { q = search.value; draw(); } });
      el.append(
        wanted().length ? h("section.asked", h("h2", "People are asking for"), asks(),
          button("Dinner's decided, clear requests", null, async () => { for (const w of store.list("wants")) await store.remove("wants", w.id, true); Hub.refresh(); }, ".linkish")) : "",
        h("div.shop",
          h("details.side", { open: filtersOpen, ontoggle: (e) => (filtersOpen = e.target.open) }, h("summary", "Filter recipes"),
            h("div.field", h("label", { for: "q" }, "Search"), search),
            h("div.field", h("h3", "Cuisine"), Hub.chips([{ id: null, name: "Any" }, ...uniq(all().map((r) => r.cuisine)).map((c) => ({ id: c, name: c }))], (c) => c === cuisine, (c) => { cuisine = c; Hub.refresh(); }, "Cuisine")),
            h("div.field", h("h3", "Made with"), Hub.chips(uniq([...all().flatMap(mains), ...have]).map((c) => ({ id: c, name: c })), (c) => have.has(c), (c) => { have.has(c) ? have.delete(c) : have.add(c); Hub.refresh(); }, "Ingredients")),
            (q || cuisine || have.size) ? button("Clear choices", null, () => { q = ""; cuisine = null; have = new Set(); Hub.refresh(); }, ".linkish") : ""),
          grid));
      draw();
    },
  });
})();
