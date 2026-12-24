/* Copy this file, rename it, and add a <script> line for it in index.html.
   The menu, home page, saving, sharing, and backups all pick it up from there. */
Hub.page({
  id: "birthdays",                       // used in the web address: #birthdays
  title: "Birthdays",
  nav: "Birthdays",                      // a short name for the menu
  help: "One sentence on what to do here.",
  collections: ["birthdays"],            // where its records are saved
  status: () => `${Hub.store.list("birthdays").length} saved`, // small text on the home page
  action: () => Hub.button("Add a birthday", null, () => Hub.birthdayForm(), ".primary"), // main button, top right
  // home: () => Hub.h("section.wrap", ...),                   // optional: a section on the home page
  render(el) {
    const { h, button, form, store } = Hub;
    Hub.birthdayForm = (item) => form({
      title: item ? "Edit birthday" : "Add a birthday",
      value: item,
      fields: [
        { key: "name", label: "Name", required: true },
        { key: "date", label: "Date", type: "date", required: true },
      ],
      onSave: (v) => store.save("birthdays", v),
      onDelete: item && (() => store.remove("birthdays", item.id)),
    });
    el.append(h("ul", store.list("birthdays").map((b) => h("li", b.name, " ", Hub.date(b.date), " ", button("Edit", null, () => Hub.birthdayForm(b), ".plain")))));
  },
});
