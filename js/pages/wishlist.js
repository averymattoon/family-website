/* A list per person. Bought items stay secret from the person who asked. */
(function () {
  const { h, icon, button, form, store, person, needMe } = Hub;
  let open = null;
  const priority = [{ id: "", name: "Would be nice" }, { id: "yes", name: "Really want it" }];
  const items = (id) => store.list("wishes").filter((w) => w.for === id).sort((a, b) => (b.top ? 1 : 0) - (a.top ? 1 : 0) || b.updatedAt - a.updatedAt);

  const edit = (w, who) => form({
    title: w ? "Edit wish" : `Add to ${person(who).name}'s list`, value: w || { for: who }, saveLabel: w ? "Save changes" : "Add to list",
    fields: [
      { key: "name", label: "What is it?", required: true },
      { key: "url", label: "Link to buy it" },
      { key: "price", label: "About how much?" },
      { key: "size", label: "Size, color, or other details" },
      { key: "top", label: "How much do they want it?", type: "select", options: priority },
    ],
    onSave: (v) => store.save("wishes", v),
    onDelete: w && (() => store.remove("wishes", w.id)),
  });

  Hub.page({
    id: "wishlist", title: "Wish lists", nav: "Wish Lists", collections: ["wishes", "purchases"],
    help: "Add things any time of year. When you buy something, mark it so nobody doubles up. The person getting it won't see that.",
    status: () => `${store.list("wishes").length} gift ideas`,
    action: () => { const id = open || CONFIG.people[0].id; return button(`Add to ${person(id).name}'s list`, null, () => edit(null, id), ".primary"); },
    render(el) {
      const me = Hub.me();
      const id = open || CONFIG.people[0].id;
      const list = items(id);
      const secret = !me || me === id;
      // Kept apart from the wish. The shared database never sends it to the person the gift is for.
      const buyer = (w) => { const p = !secret && store.get("purchases", w.id); return p ? p.by : null; };
      el.append(
        Hub.chips(CONFIG.people, (x) => x === id, (x) => { open = x; Hub.refresh(); }, "Whose list", ".tabs"),
        !me ? h("p.note", button("Choose your name", null, () => needMe(() => {}), ".linkish"), " to see what's already been bought.") : me === id ? h("p.note", "This is your list, so what's been bought is hidden from you.") : "",
        list.length ? h("ul.wishes", list.map((w) => h("li" + (buyer(w) ? ".bought" : ""),
          h("div", h("b", w.name), w.top && h("span.top", icon("star"), "Really wants it"),
            h("p.meta", [w.price, w.size].filter(Boolean).join(", ")), Hub.link(w.url, "See it online")),
          h("div.row",
            !secret && (buyer(w) && buyer(w) !== me ? h("span.tag", `${person(buyer(w)).name} has this one`)
              : h("button", { type: "button", "data-k": "buy" + w.id, "aria-pressed": String(!!buyer(w)), onclick: () => store.toggle("purchases", { id: w.id, for: id, by: me }) },
                buyer(w) && icon("check"), buyer(w) ? "You're getting this" : "I'll get this")),
            button("Edit", null, () => edit(w), ".plain")))))
          : h("p.empty", `${person(id).name}'s list is empty. Add the first idea.`));
    },
  });
})();
