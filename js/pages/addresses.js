/* The family address book. */
(function () {
  const { h, button, form, store } = Hub;
  let q = "";
  const all = () => store.list("addresses").sort((a, b) => a.name.localeCompare(b.name));
  const oneLine = (a) => a.address.split("\n").map((x) => x.trim()).filter(Boolean).join(", ");
  const maps = (a) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(oneLine(a));

  const edit = (a) => form({
    title: a ? "Edit address" : "Add an address", value: a, saveLabel: "Save address",
    fields: [
      { key: "name", label: "Name", required: true, help: "However you'd write it on the envelope, like The Smith Family." },
      { key: "address", label: "Address", type: "textarea", rows: 3, required: true, help: "Just like on an envelope, one line at a time." },
      { key: "phone", label: "Phone", type: "tel" },
      { key: "email", label: "Email", type: "email" },
      { key: "notes", label: "Notes", type: "textarea", rows: 2, help: "Kids' names, parking, anything handy. Everyone in the family can see this." },
    ],
    onSave: (v) => store.save("addresses", v),
    onDelete: a && (() => store.remove("addresses", a.id)),
  });
  const copy = async (a) => {
    try { await navigator.clipboard.writeText(a.name + "\n" + a.address); Hub.toast("Address copied"); }
    catch (e) { Hub.toast("Couldn't copy it. Press and hold the address to copy it yourself."); }
  };

  Hub.page({
    id: "addresses", title: "Addresses", collections: ["addresses"],
    help: "For cards, packages, and showing up at the right house.",
    status: () => { const n = all().length; return n ? `${n} ${n === 1 ? "address" : "addresses"}` : "Nobody added yet"; },
    action: () => button("Add an address", null, () => edit(), ".primary"),
    render(el) {
      if (!all().length) { el.append(h("p.empty", "No addresses yet. Add the first one.")); return; }
      const book = h("div.book");
      const draw = () => {
        const words = q.toLowerCase().split(/\s+/).filter(Boolean);
        const l = all().filter((a) => words.every((w) => [a.name, a.address, a.notes].join(" ").toLowerCase().includes(w)));
        book.replaceChildren(...(l.length ? l.map((a) => h("article", h("div.row", h("h2", a.name), button("Edit", null, () => edit(a), ".plain")),
          h("p.lines", a.address),
          a.phone && h("p", h("a", { href: "tel:" + a.phone.replace(/[^\d+]/g, "") }, a.phone)), a.email && h("p", h("a", { href: "mailto:" + a.email }, a.email)),
          a.notes && h("p.meta", a.notes),
          h("div.row", button("Copy", "copy", () => copy(a)), h("a.btn", { href: maps(a), target: "_blank", rel: "noopener noreferrer" }, "Open in Maps"))))
          : [h("p.empty", "Nobody matches that.")]));
      };
      const box = h("input", { type: "search", id: "aq", "data-k": "aq", value: q, placeholder: "Name or town", oninput: () => { q = box.value; draw(); } });
      el.append(h("div.field.find", h("label", { for: "aq" }, "Search"), box), book);
      draw();
    },
  });
})();
