/* Photos and news from the kids. Everyone can comment. */
(function () {
  const { h, icon, button, form, store, person, needMe } = Hub;
  const kids = CONFIG.people.filter((p) => p.kid);
  let only = null;
  const drafts = {}; // half-written comments survive the page redrawing
  const byDate = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.updatedAt - a.updatedAt);
  const posts = () => store.list("posts").sort(byDate);
  const of = (c, p) => store.list(c).filter((x) => x.post === p.id).sort((a, b) => a.updatedAt - b.updatedAt);

  const edit = (post) => form({
    title: post ? "Edit update" : "Share an update",
    value: post || { by: kids.some((k) => k.id === Hub.me()) ? Hub.me() : kids[0].id, date: Hub.today() },
    saveLabel: post ? "Save changes" : "Share",
    fields: [
      { key: "by", label: "Who is this from?", type: "select", options: kids },
      { key: "photos", label: "Photos", type: "photos" },
      { key: "text", label: "What's going on?", type: "textarea" },
      { key: "place", label: "Where" },
      { key: "date", label: "When", type: "date", required: true },
    ],
    onSave: (v) => (!v.text && !v.photos.length ? "Add a photo or a few words first." : store.save("posts", v)),
    onDelete: post && (async () => {
      for (const c of ["hearts", "comments"]) for (const x of of(c, post)) await store.remove(c, x.id, true);
      await store.remove("posts", post.id);
    }),
  });

  const byline = (p) => h("p.meta", h("b", person(p.by).name), ", " + Hub.date(p.date), p.place && ", " + p.place);

  function card(p) {
    const hearts = of("hearts", p), comments = of("comments", p), photos = p.photos || [];
    const mine = hearts.some((x) => x.by === Hub.me());
    const box = h("input", { type: "text", "aria-label": "Comment on this update", placeholder: "Write a comment", "data-k": "say" + p.id, value: drafts[p.id] || "", oninput: () => (drafts[p.id] = box.value) });
    return h("article.post-card",
      photos.length > 0 && h("div.photos" + (photos.length > 1 ? ".many" : ""), photos.map((s, i) => Hub.photo(s, `${person(p.by).name}'s photo ${i + 1}`))),
      byline(p),
      p.text && h("p.words", p.text),
      h("div.row",
        h("button.heart.plain", { type: "button", "data-k": "heart" + p.id, "aria-pressed": String(mine), onclick: () => needMe(() => store.toggle("hearts", { id: `${p.id}_${Hub.me()}`, post: p.id, by: Hub.me() })) },
          icon("heart"), hearts.length ? Hub.names(hearts.map((x) => x.by)) : "Love it"),
        button("Edit", null, () => edit(p), ".plain")),
      comments.length > 0 && h("ul.comments", comments.map((c) => h("li", h("b", person(c.by).name), " ", c.text,
        c.by === Hub.me() && h("button.linkish", { type: "button", "aria-label": "Delete your comment", onclick: () => store.remove("comments", c.id) }, "Delete")))),
      h("form.say", { onsubmit: (e) => {
        e.preventDefault();
        const text = box.value.trim();
        if (text) needMe(() => { delete drafts[p.id]; return store.save("comments", { post: p.id, by: Hub.me(), text }).catch(() => { drafts[p.id] = text; box.value = text; }); });
      } }, box, h("button", { type: "submit" }, "Send")));
  }

  Hub.page({
    id: "updates", title: "Photos and news", nav: "Updates", collections: ["posts", "hearts", "comments"],
    help: `What ${Hub.names(kids.map((k) => k.id))} have been up to lately.`,
    status: () => { const p = posts()[0]; return p ? `Newest from ${person(p.by).name}, ${Hub.date(p.date)}` : "Nothing shared yet"; },
    action: () => button("Share an update", null, () => edit(), ".primary"),
    home() {
      const l = posts().filter((p) => (p.photos || []).length).slice(0, 3);
      if (!l.length) return null;
      return h("section.wrap.latest", h("h2", "The latest"), h("div.latest-grid", l.map((p) => h("a", { href: "#updates" },
        Hub.img(p.photos[0], { alt: "" }), h("span.words", (p.text || "New photos").slice(0, 110)), byline(p)))));
    },
    render(el) {
      const list = posts().filter((p) => !only || p.by === only);
      el.append(
        Hub.chips([{ id: null, name: "Everyone" }, ...kids], (id) => id === only, (id) => { only = id; Hub.refresh(); }, "Show updates from", ".tabs"),
        list.length ? h("div.feed", list.map(card)) : h("p.empty", "Nothing here yet. Share the first update."));
    },
  });
})();
