/* Photos and news from the family. Everyone can comment. */
(function () {
  const { h, icon, button, form, store, person, needMe } = Hub;
  const kids = CONFIG.people.filter((p) => p.kid);
  const folks = CONFIG.people.filter((p) => !p.kid);
  // Mom and Dad share a tab. A post there can be from one of them or both.
  const both = { id: "parents", name: folks.map((p) => p.name).join(" + ") };
  const authors = [...kids, ...folks, both], tabs = [...kids, both];
  const from = (id) => (id === both.id ? both : person(id));
  const inTab = (p, tab) => p.by === tab || (tab === both.id && folks.some((f) => f.id === p.by));
  let only = null;
  // The sections of the page. A photo goes where someone put it, or else where its post's words point.
  const ALBUMS = [
    { id: "friends", name: "Friends", words: /\b(friends?|besties?|roommates?|housemates?|crew|the (girls|boys|guys|gang)|party|reunion|teammates?|hang(ing)? out|hung out|girls'? night|game night)\b/gi },
    { id: "work", name: "Working hard or hardly working", short: "Working hard", words: /\b(work(ing)?|jobs?|office|intern(ship)?|class(es)?|school|college|campus|stud(y|ying|ied)|exams?|finals|midterms?|thesis|research|labs?|library|graduat\w*|degree|present(ed|ing|ation)|conference|interview|project|teach(ing)?|tutor(ing)?|meeting|promotion|homework|professor|semester)\b/gi },
    { id: "outside", name: "Outside", words: /\b(outside|outdoors?|hik(e|es|ed|ing)|trails?|trek|camp(ing|ed)?|backpack\w*|beach(es)?|ocean|sea|lakes?|rivers?|waterfall|mountains?|summit|forest|woods|parks?|garden|sunsets?|sunrise|snow|ski(ing|ed)?|surf\w*|kayak\w*|sail(ing|ed)?|bik(e|ing)|travel\w*|trip|vacation|flight|airport|abroad|island|desert|national park|nature|views?)\b/gi },
    { id: "life", name: "Life", words: null },
  ];
  const guess = (p) => {
    const say = `${p.text || ""} ${p.place || ""}`;
    const best = ALBUMS.map((a) => [a.id, a.words ? (say.match(a.words) || []).length : 0]).sort((a, b) => b[1] - a[1])[0];
    return best[1] ? best[0] : "life";
  };
  const album = (p, i) => (p.albums && ALBUMS.some((a) => a.id === p.albums[i]) ? p.albums[i] : guess(p));
  const choices = [{ id: "", name: "Sort it for me" }, ...ALBUMS.map((a) => ({ id: a.id, name: a.short || a.name }))];
  const SHOW = 6, all = new Set(), talking = new Set(); // sections opened up, posts with the comment box out
  const drafts = {}; // half-written comments survive the page redrawing
  const byDate = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.updatedAt - a.updatedAt);
  const posts = () => store.list("posts").sort(byDate);
  const of = (c, p) => store.list(c).filter((x) => x.post === p.id).sort((a, b) => a.updatedAt - b.updatedAt);

  const edit = (post) => form({
    title: post ? "Edit update" : "Share an update",
    value: post || { by: only === both.id && !folks.some((f) => f.id === Hub.me()) ? both.id : Hub.me() || kids[0].id, date: Hub.today() },
    saveLabel: post ? "Save changes" : "Share",
    fields: [
      { key: "by", label: "Who is this from?", type: "select", options: authors },
      { key: "photos", label: "Photos", type: "photos", albums: choices, help: "Pick a section for each one, or let the words you write decide." },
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

  const byline = (p) => h("p.meta", h("b", from(p.by).name), ", " + Hub.date(p.date), p.place && ", " + p.place);

  // Words, hearts and comments. Shown once per post, under its first photo.
  function talk(p) {
    const hearts = of("hearts", p), comments = of("comments", p);
    const mine = hearts.some((x) => x.by === Hub.me()), open = talking.has(p.id) || !!drafts[p.id];
    const box = h("input", { type: "text", "aria-label": "Comment on this update", placeholder: "Write a comment", "data-k": "say" + p.id, value: drafts[p.id] || "", oninput: () => (drafts[p.id] = box.value) });
    return [
      p.text && h("p.words", p.text),
      byline(p),
      h("div.row",
        h("button.heart.plain", { type: "button", "data-k": "heart" + p.id, "aria-pressed": String(mine), onclick: () => needMe(() => store.toggle("hearts", { id: `${p.id}_${Hub.me()}`, post: p.id, by: Hub.me() })) },
          icon("heart"), hearts.length ? Hub.names(hearts.map((x) => x.by)) : "Love it"),
        !open && button("Comment", null, () => { talking.add(p.id); Hub.refresh(); const el = document.querySelector(`[data-k="say${p.id}"]`); if (el) el.focus(); }, ".plain"),
        button("Edit", null, () => edit(p), ".plain")),
      comments.length > 0 && h("ul.comments", comments.map((c) => h("li", h("b", person(c.by).name), " ", c.text,
        c.by === Hub.me() && h("button.linkish", { type: "button", "aria-label": "Delete your comment", onclick: () => store.remove("comments", c.id) }, "Delete")))),
      open && h("form.say", { onsubmit: (e) => {
        e.preventDefault();
        const text = box.value.trim();
        if (text) needMe(() => { delete drafts[p.id]; return store.save("comments", { post: p.id, by: Hub.me(), text }).catch(() => { drafts[p.id] = text; box.value = text; }); });
      } }, box, h("button", { type: "submit" }, "Send"))];
  }

  // ---------- Fitting photos into clean rectangles ----------
  // Each row's photos share one height and fill the width, so the photo's shape has to be known first.
  const shapes = new Map(); // photo -> width / height
  const measure = async (src) => {
    if (shapes.has(src)) return;
    const pic = new Image();
    try { pic.src = await store.photoUrl(src); await pic.decode(); shapes.set(src, Math.min(2.4, Math.max(0.55, pic.naturalWidth / pic.naturalHeight))); }
    catch (e) { shapes.set(src, 1); }
  };
  const shape = (t) => shapes.get(t.src) || 1;
  const small = matchMedia("(max-width: 700px)");
  small.addEventListener("change", () => location.hash === "#updates" && Hub.refresh());

  // ---------- One row height for the whole page ----------
  // TALL: how many times wider than tall a full row is. ROOM: how much of that the photos get, after the gaps.
  const medium = matchMedia("(max-width: 1000px)");
  medium.addEventListener("change", () => location.hash === "#updates" && Hub.refresh());
  const TALL = () => (medium.matches ? 3 : 3.92), ROOM = () => TALL() * 0.945;
  const width = (l) => d3.sum(l, shape);
  // How far a row is from filling the page at the standard height. 0 is perfect; past that, edges get trimmed.
  const off = (w) => Math.abs(Math.log(w / ROOM()));
  const FILLS = 0.7; // a row this full or fuller gets stretched all the way across

  // Splits photos into full rows without changing their order. Only the last row may come up short.
  function pack(list, most = Infinity) {
    const best = [{ cost: 0, from: 0, rows: 0 }];
    for (let end = 1; end <= list.length; end++) {
      best[end] = { cost: Infinity, from: 0, rows: 0 };
      for (let start = end - 1, w = 0; start >= 0; start--) {
        w += shape(list[start]);
        const last = end === list.length, short = w < ROOM() * FILLS;
        const cost = best[start].cost + (short ? (last ? 0.1 : 9) : off(w) ** 2), n = best[start].rows + 1;
        if (n <= most && cost < best[end].cost) best[end] = { cost, from: start, rows: n };
      }
    }
    const out = [];
    for (let end = list.length; end > 0; end = best[end].from) out.unshift(list.slice(best[end].from, end));
    return out;
  }
  // The newest photos that fill one or two rows best. The rest wait behind "See all".
  function starters(list) {
    if (small.matches) return list.slice(0, SHOW);
    let pick = list, low = Infinity;
    for (let c = 1; c <= Math.min(12, list.length); c++) {
      const r = pack(list.slice(0, c), 2);
      if (r.some((l) => width(l) < ROOM() * FILLS)) continue;
      const score = d3.max(r, (l) => off(width(l))) - c * 0.02;
      if (score < low) { low = score; pick = list.slice(0, c); }
    }
    return pick;
  }

  // For phones: splits photos into rows, keeping their order, so every row is close to the ideal shape
  function rows(list, ideal, least) {
    const best = [{ cost: 0, from: 0 }];
    for (let end = 1; end <= list.length; end++) {
      best[end] = { cost: Infinity, from: 0 };
      for (let start = end - 1, sum = 0; start >= 0; start--) {
        sum += shape(list[start]);
        const cost = best[start].cost + Math.log(sum / ideal) ** 2 + (sum < least ? 5 : 0);
        if (cost < best[end].cost) best[end] = { cost, from: start };
      }
    }
    const out = [];
    for (let end = list.length; end > 0; end = best[end].from) out.unshift(list.slice(best[end].from, end));
    return out;
  }

  function section(a, tiles, n) {
    const pics = tiles.filter((t) => t.src), first = all.has(a.id) ? pics : pics.slice(0, 12); // sizes needed up front
    const slides = pics.map((t) => ({ src: t.src, id: t.id, title: t.p.text ? t.p.text.slice(0, 140) : from(t.p.by).name, note: [from(t.p.by).name, Hub.date(t.p.date), t.p.place].filter(Boolean).join(", ") }));
    const flip = (id) => Hub.gallery(slides, slides.findIndex((s) => s.id === id));
    const leads = tiles.filter((t) => t.lead);
    const wall = h("div.wall"), body = h("div.album-body", wall,
      leads.length > 0 && h("div.album-words", leads.map((t) => h("article.tile" + (t.src ? "" : ".note"),
        t.src && leads.length > 1 && h("button.photo.mini-photo", { type: "button", "aria-label": `Open ${from(t.p.by).name}'s photo`, onclick: () => flip(t.id) }, Hub.img(t.src, { alt: "" })),
        h("div.tile-words", talk(t.p))))));
    const more = pics.length > 1 && button(all.has(a.id) ? "Show fewer" : `See all ${pics.length}`, null, () => { all.has(a.id) ? all.delete(a.id) : all.add(a.id); Hub.refresh(); }, ".linkish");
    const draw = () => {
      if (!pics.length) return;
      const shown = all.has(a.id) ? pics : starters(pics), phone = small.matches;
      if (more && !all.has(a.id)) more.hidden = shown.length === pics.length;
      const only = width(shown) / ROOM(), beside = !phone && only < FILLS, share = beside ? Math.min(only, 0.68) : 1;
      // Too few photos to cross the page at the standard height, so their words sit next to them
      body.classList.toggle("beside", beside);
      wall.style.width = beside ? `${share * 100}%` : "";
      if (beside && !leads.length) body.append(h("div.album-words", [...new Set(shown.map((t) => t.p))].map((p) => h("div.tile-words", p.text && h("p.words", p.text), byline(p)))));
      wall.replaceChildren(...(phone ? rows(shown, 1.45, 0.7) : pack(shown)).map((r) => { const part = beside || width(r) >= ROOM() * FILLS ? 1 : width(r) / ROOM(); return h("div.wall-row" + (phone ? "" : ".set"), { style: phone ? {} : { width: `${part * 100}%`, "aspect-ratio": String(share * part * TALL()) } },
        r.map((t) => h("button.photo", { type: "button", "aria-label": `Open ${from(t.p.by).name}'s photo`, style: { flex: `${shape(t) * 100} 1 0`, ...(phone && { "aspect-ratio": String(shape(t)) }) }, onclick: () => flip(t.id) },
          Hub.img(t.src, { alt: `${from(t.p.by).name}'s photo` })))); }));
    };
    if (first.every((t) => shapes.has(t.src))) draw();
    else { wall.style.minHeight = "40vh"; Promise.all(first.map((t) => measure(t.src))).then(() => { wall.style.minHeight = ""; draw(); }); }
    return h("section.album" + (n % 2 ? ".flip" : ""), { "aria-label": a.name },
      h("div.album-head", h("h2", a.name), more),
      body);
  }

  // Every photo on one sheet, each with a menu for where it goes
  function sorter() {
    const list = posts().filter((p) => (!only || inTab(p, only)) && (p.photos || []).length), picks = new Map();
    const save = button("Save", null, async () => {
      save.disabled = true;
      const changed = list.filter((p) => picks.has(p.id)).map((p) => {
        const now = store.get("posts", p.id); // someone may have edited it meanwhile
        return now && { ...now, albums: (now.photos || []).map((src, i) => { const k = picks.get(p.id).get(src); return k === undefined ? (now.albums || [])[i] || "" : k; }) };
      }).filter(Boolean);
      try { if (changed.length) await store.saveMany("posts", changed); d.close(); Hub.refresh(); Hub.toast("Photos sorted"); }
      catch (e) { console.error(e); save.disabled = false; Hub.toast("That didn't save. Try again."); }
    }, ".primary");
    const d = Hub.dialog("Sort photos", h("div.stack", h("p", "Choose where each photo goes."),
      h("div.sorter", list.flatMap((p) => p.photos.map((src, i) => h("div", Hub.img(src, { alt: `${from(p.by).name}'s photo` }),
        h("select", { "aria-label": `Where ${from(p.by).name}'s photo ${i + 1} goes`, onchange: (e) => { if (!picks.has(p.id)) picks.set(p.id, new Map()); picks.get(p.id).set(src, e.target.value); } },
          ALBUMS.map((a) => h("option", { value: a.id, selected: a.id === album(p, i) }, a.short || a.name))))))),
      h("div.actions", save, button("Cancel", null, () => d.close()))), ".wide");
  }

  function sections(list) {
    const told = new Set(), tiles = new Map(ALBUMS.map((a) => [a.id, []]));
    const byAlbum = ALBUMS.map((a) => [a, list.flatMap((p) => ((p.photos || []).length ? p.photos : [null]).map((src, i) => ({ p, src, i, id: p.id + "/" + i })).filter((t) => album(p, t.i) === a.id))]);
    // Newest upload first. Photos from before upload times were kept go by their post's date.
    const when = (t) => (t.p.added || [])[t.i] || Math.min(+Hub.day(t.p.date), Date.now());
    for (const [, l] of byAlbum) l.sort((x, y) => when(y) - when(x));
    for (const [a, l] of byAlbum) for (const t of l) { t.lead = !told.has(t.p.id); told.add(t.p.id); tiles.get(a.id).push(t); }
    return ALBUMS.filter((a) => tiles.get(a.id).length).map((a, n) => section(a, tiles.get(a.id), n));
  }

  Hub.page({
    id: "updates", title: "Photos and news", nav: "Updates", collections: ["posts", "hearts", "comments"],
    help: "What everyone has been up to lately.",
    status: () => { const p = posts()[0]; return p ? `Newest from ${from(p.by).name}, ${Hub.date(p.date)}` : "Nothing shared yet"; },
    action: () => [button("Share an update", null, () => edit(), ".primary"), posts().some((p) => (p.photos || []).length) && button("Sort photos", null, sorter)].filter(Boolean),
    home() {
      const l = posts().filter((p) => (p.photos || []).length).slice(0, 3);
      if (!l.length) return null;
      return h("section.wrap.latest", h("h2", "The latest"), h("div.latest-grid", l.map((p) => h("a", { href: "#updates" },
        Hub.img(p.photos[0], { alt: "" }), h("span.words", (p.text || "New photos").slice(0, 110)), byline(p)))));
    },
    render(el) {
      const list = posts().filter((p) => !only || inTab(p, only));
      el.append(
        Hub.chips([{ id: null, name: "Everyone" }, ...tabs], (id) => id === only, (id) => { only = id; Hub.refresh(); }, "Show updates from", ".tabs"),
        list.length ? h("div.albums", sections(list)) : h("p.empty", "Nothing here yet. Share the first update."));
    },
  });
})();
