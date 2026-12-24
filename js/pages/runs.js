/* The whole family's running and walking, side by side. Records are
   { person, sport: "run" or "walk", date, name, miles, minutes, climb (feet) }.
   Strava connections are handled by the helper in supabase/functions/strava. */
(function () {
  const { h, icon, button, store, person, needMe } = Hub;
  const EVEREST = 29032, MARATHON = 26.2188;
  // Approximate miles from Springer Mountain along the Appalachian Trail
  const TRAIL = [[0, "Springer Mountain, GA"], [470, "Damascus, VA"], [1025, "Harpers Ferry, WV"], [1865, "Mount Washington, NH"], [2197, "Katahdin, ME"]];
  const SPORTS = [{ id: "run", name: "Runs" }, { id: "walk", name: "Walks and hikes" }, { id: "both", name: "Both" }];
  const RANGES = [{ id: 28, name: "Last 4 weeks" }, { id: 84, name: "Last 12 weeks" }, { id: 365, name: "Last 12 months" }];
  const sportOf = (t) => (/run/i.test(t || "") ? "run" : /walk|hike/i.test(t || "") ? "walk" : null);
  let days = 84, sport = "run", chosen = new Set(), busy = false, connecting = false, asked = 0;

  const f1 = d3.format(",.1f"), f0 = d3.format(",.0f");
  const pace = (m) => { const s = Math.round(m * 60); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const clock = (m) => { const t = Math.round(m); return `${Math.floor(t / 60)} hr ${t % 60} min`; };
  const all = () => store.list("runs").filter((r) => (sport === "both" || (r.sport || "run") === sport) && Hub.day(r.date) >= Date.now() - days * 864e5);

  // ---------- Who's being compared ----------
  const active = () => { const ids = new Set(store.list("runs").map((r) => r.person)); return CONFIG.people.filter((p) => ids.has(p.id)); };
  const people = () => { const a = active(), some = a.filter((p) => chosen.has(p.id)); return some.length ? some : a; };
  const everyone = () => people().length === active().length;
  function choose(id) {
    if (!id) chosen = new Set();
    else { chosen.has(id) ? chosen.delete(id) : chosen.add(id); if (everyone()) chosen = new Set(); }
    Hub.refresh();
  }

  function stats(list) {
    const miles = d3.sum(list, (r) => r.miles), mins = d3.sum(list, (r) => r.minutes);
    const paced = list.filter((r) => r.miles >= 1 && r.minutes);
    const set = [...new Set(list.map((r) => r.date))].sort();
    let best = 0, n = 0;
    set.forEach((d, i) => { n = i && Math.round((Hub.day(d) - Hub.day(set[i - 1])) / 864e5) === 1 ? n + 1 : 1; best = Math.max(best, n); });
    return { miles, runs: list.length, longest: d3.max(list, (r) => r.miles) || 0, pace: miles ? mins / miles : null,
      fastest: d3.min(paced, (r) => r.minutes / r.miles) || null, climb: d3.sum(list, (r) => r.climb || 0), streak: best };
  }

  /* To add a contest: one line. low: true means the smaller number wins. */
  const CONTESTS = [
    { name: "Most miles", key: "miles", fmt: (v) => f1(v) + " mi" },
    { name: "Most outings", key: "runs", fmt: f0 },
    { name: "Longest single outing", key: "longest", fmt: (v) => f1(v) + " mi" },
    { name: "Fastest outing", key: "fastest", fmt: (v) => pace(v) + " a mile", low: true },
    { name: "Most climbing", key: "climb", fmt: (v) => f0(v) + " ft" },
    { name: "Longest daily streak", key: "streak", fmt: (v) => v + (v === 1 ? " day" : " days") },
  ];
  // The one person out in front, or null for a tie
  const top = (ps, val, low) => {
    const l = ps.map((p) => [p, val(p)]).filter((x) => x[1]).sort((a, b) => (low ? a[1] - b[1] : b[1] - a[1]));
    return ps.length > 1 && l.length && (l.length === 1 || l[0][1] !== l[1][1]) ? l[0][0] : null;
  };

  function weekly(list, ps) {
    const start = d3.timeMonday.ceil(new Date(Date.now() - days * 864e5));
    return d3.timeMonday.range(start, new Date()).map((w) => {
      const end = d3.timeMonday.offset(w, 1), wk = list.filter((r) => Hub.day(r.date) >= w && Hub.day(r.date) < end);
      return { w, ...Object.fromEntries(ps.map((p) => [p.id, d3.sum(wk.filter((r) => r.person === p.id), (r) => r.miles)])) };
    });
  }

  function chart(box, data, ps) {
    const W = Math.max(320, box.clientWidth || 800), H = 280, m = { t: 12, r: 78, b: 28, l: 34 };
    const x = d3.scaleTime(d3.extent(data, (d) => d.w), [m.l, W - m.r]);
    const y = d3.scaleLinear([0, d3.max(data, (d) => d3.max(ps, (p) => d[p.id])) || 1], [H - m.b, m.t]).nice(4);
    const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img").attr("aria-label", "Miles each week. The numbers are in the table below.");
    svg.append("g").attr("class", "grid").selectAll("line").data(y.ticks(4)).join("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y).attr("y2", y);
    svg.append("g").attr("class", "axis").selectAll("text").data(y.ticks(4)).join("text").attr("x", m.l - 8).attr("y", y).attr("dy", ".35em").attr("text-anchor", "end").text((d) => d);
    svg.append("g").attr("class", "axis").selectAll("text").data(data.map((d) => d.w).filter((_, i) => (data.length - 1 - i) % Math.ceil(data.length / (W < 520 ? 3 : 6)) === 0)).join("text").attr("x", x).attr("y", H - 6).attr("text-anchor", "middle").text(d3.timeFormat(days > 100 ? "%b" : "%b %-d"));
    ps.forEach((p) => svg.append("path").datum(data).attr("fill", "none").attr("stroke", p.color).attr("stroke-width", 2).attr("stroke-linejoin", "round").attr("d", d3.line((d) => x(d.w), (d) => y(d[p.id]))));
    // Names at the line ends, spread out so they never overlap
    const last = data[data.length - 1], ends = ps.map((p) => ({ p, y: y(last[p.id]) })).sort((a, b) => a.y - b.y);
    ends.forEach((e, i) => { if (i) e.y = Math.max(e.y, ends[i - 1].y + 18); });
    for (let i = ends.length - 1, max = H - m.b; i >= 0; i--, max -= 18) ends[i].y = Math.min(ends[i].y, max);
    ends.forEach((e) => svg.append("text").attr("class", "end").attr("x", W - m.r + 10).attr("y", e.y).attr("dy", ".35em").text(e.p.name));
    const cross = svg.append("g").style("display", "none");
    const vline = cross.append("line").attr("class", "cross").attr("y1", m.t).attr("y2", H - m.b);
    const dots = ps.map((p) => cross.append("circle").attr("r", 5).attr("fill", p.color).attr("class", "ring"));
    const tip = h("div.tip");
    svg.on("pointermove", (e) => {
      const mx = d3.pointer(e)[0], d = d3.least(data, (q) => Math.abs(x(q.w) - mx));
      cross.style("display", null); vline.attr("x1", x(d.w)).attr("x2", x(d.w));
      ps.forEach((p, i) => dots[i].attr("cx", x(d.w)).attr("cy", y(d[p.id])));
      tip.replaceChildren(h("b", "Week of " + d3.timeFormat("%b %-d")(d.w)), ...ps.map((p) => h("span", Hub.who(p.id), " " + f1(d[p.id]) + " mi")));
      tip.style.left = Math.min(x(d.w) + 12, W - 180) + "px"; tip.style.top = "10px"; tip.classList.add("show");
    }).on("pointerleave", () => { cross.style("display", "none"); tip.classList.remove("show"); });
    box.replaceChildren(svg.node(), tip);
  }

  // ---------- Live Strava ----------
  const home = () => location.origin + location.pathname.replace(/index\.html$/, "");
  const live = () => CONFIG.stravaClientId && store.shared && /^https?:$/.test(location.protocol);
  const linked = (id) => store.get("strava", id);
  const pending = (v) => { try { if (v === undefined) return sessionStorage.getItem("strava-state"); v ? sessionStorage.setItem("strava-state", v) : sessionStorage.removeItem("strava-state"); } catch (e) { return null; } };

  function connect() {
    const state = "strava-" + Hub.me() + "-" + crypto.randomUUID();
    pending(state);
    location.assign("https://www.strava.com/oauth/authorize?" + new URLSearchParams({ client_id: CONFIG.stravaClientId, response_type: "code", redirect_uri: home(), approval_prompt: "force", scope: "read,activity:read", state }));
  }
  const askConnect = () => needMe(() => {
    const d = Hub.dialog("Connect your Strava", h("div.stack",
      h("p", "You'll approve this on Strava's own page. This site never sees your password."),
      h("p", "It reads your runs, walks, and hikes from the last year, and new ones as they come in. The whole family will see the distance, time, climbing, and date. Activities you've set to Only You stay private, and routes are never copied."),
      h("p", "Using someone else's computer? Check that the Strava page shows your account first."),
      h("div.actions", button("Continue to Strava", null, connect, ".primary"), button("Not now", null, () => d.close()))), ".small");
  });
  const disconnect = () => Hub.confirm("Disconnect your Strava? Your activities will leave this page.", "Disconnect", async () => {
    try { await store.helper("strava", { action: "disconnect" }); await store.refresh(); Hub.toast("Strava disconnected"); }
    catch (e) { console.error(e); Hub.toast("That didn't work. Try again in a minute."); }
    Hub.refresh();
  });
  const problem = (r) => ({ taken: `That Strava account is already connected for ${person(r.who).name}. Sign out of Strava, then try again.`,
    scope: "Strava didn't share your activities. Connect again and leave the activity box ticked.", refused: "Strava didn't accept that. Try connecting again." }[r.error] || "Strava didn't answer. Try again in a few minutes.");

  async function sync() {
    if (!live() || busy || connecting || Date.now() - asked < 5 * 6e4 || !store.list("strava").length) return;
    busy = true; asked = Date.now();
    try { const r = await store.helper("strava", { action: "sync" }); if (r.updated && r.updated.length) await store.refresh(); }
    catch (e) { console.warn(e); }
    finally { busy = false; }
  }
  async function ready() {
    const q = new URLSearchParams(location.search), state = q.get("state");
    if (state && state.startsWith("strava-") && state === pending()) {
      pending(null);
      history.replaceState(null, "", home() + "#runs");
      Hub.refresh();
      if (q.get("error")) return Hub.toast("Strava wasn't connected. You can try again any time.");
      if (!state.startsWith("strava-" + Hub.me() + "-")) return Hub.toast("Someone else signed in partway through. Try connecting again.");
      connecting = true; Hub.refresh();
      Hub.toast("Bringing in your activities");
      try { const r = await store.helper("strava", { action: "connect", code: q.get("code") }); await store.refresh(); Hub.toast(r.ok ? "Strava is connected" : problem(r)); }
      catch (e) { console.error(e); Hub.toast(problem({})); }
      connecting = false; asked = Date.now(); return Hub.refresh();
    }
    sync();
    setInterval(() => document.hidden || sync(), 6e5);
  }

  function roster() {
    return h("section", h("h2", "Strava connections"), h("ul.roster", CONFIG.people.map((p) => {
      const l = linked(p.id), me = p.id === Hub.me();
      return h("li", Hub.who(p.id), h("span.meta", l ? "Live, checked " + new Date(l.checked).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : store.list("runs").some((r) => r.person === p.id) ? "Not live yet" : "Not connected yet"),
        me && live() && h("span.row", connecting ? h("span.meta", "Working on it") : l ? button("Disconnect", null, disconnect, ".linkish") : button("Connect my Strava", null, askConnect)));
    })),
    !live() && h("p.note", CONFIG.stravaClientId ? "Strava can only connect at the site's web address, after signing in." : "Live Strava isn't set up yet. Once it is, a connect button shows up next to your name."),
    button("Use a Strava download instead", null, importDialog, ".linkish"));
  }

  // Strava's own "Download your data" export: activities.csv inside the zip.
  async function importCsv(file, who) {
    const rows = d3.csvParseRows(await file.text());
    const head = (rows.shift() || []).map((x) => x.replace(/^\uFEFF/, "").trim());
    const first = (n) => head.indexOf(n), last = (n) => head.lastIndexOf(n); // repeated columns: the later one is in metres and seconds
    const c = { id: first("Activity ID"), date: first("Activity Date"), name: first("Activity Name"), type: first("Activity Type"), dist: last("Distance"), time: first("Moving Time"), el: last("Elapsed Time"), up: first("Elevation Gain") };
    if (c.date < 0 || c.type < 0 || c.dist < 0 || first("Distance") === c.dist) throw new Error("columns");
    const num = (r, i) => (i < 0 ? 0 : +String(r[i] || "").replace(/,/g, "") || 0);
    return rows.filter((r) => sportOf(r[c.type])).map((r) => {
      const t = new Date(r[c.date] + " UTC");
      return isNaN(t) ? null : { id: `strava-${who}-${r[c.id]}`, person: who, sport: sportOf(r[c.type]), date: Hub.iso(t), name: r[c.name], miles: num(r, c.dist) / 1609.344, minutes: (num(r, c.time) || num(r, c.el)) / 60, climb: num(r, c.up) * 3.28084 };
    }).filter((r) => r && r.miles > 0);
  }
  function importDialog() {
    let who = Hub.me() || CONFIG.people[0].id;
    const sel = h("select", { id: "imp-who", onchange: () => (who = sel.value) }, CONFIG.people.map((p) => h("option", { value: p.id }, p.name)));
    const err = h("p.error", { role: "alert" });
    const input = h("input", { type: "file", accept: ".csv,text/csv", onchange: async () => {
      err.textContent = "";
      try {
        const got = await importCsv(input.files[0], who);
        if (!got.length) { err.textContent = "No runs or walks found in that file."; return; }
        await store.clearSamples(["runs"]);
        await store.saveMany("runs", got);
        d.close(); Hub.toast(`Added ${got.length} activities for ${person(who).name}`);
      } catch (e) { err.textContent = "That doesn't look like Strava's activities.csv. It's inside the zip Strava emails you."; }
      input.value = "";
    } });
    sel.value = who;
    const d = Hub.dialog("Use a Strava download", h("div.stack",
      h("ol", h("li", "On Strava's website, open Settings, then My Account, then the option to download or delete your account."), h("li", "Request your archive. That step only downloads a copy. Don't press anything about deleting."), h("li", "Open the zip Strava emails you and find activities.csv.")),
      h("div.field", h("label", { for: "imp-who" }, "Whose runs are these?"), sel),
      h("label.file", icon("upload"), "Choose activities.csv", input), err));
  }

  Hub.page({
    id: "runs", title: "Family miles", nav: "Running", collections: ["runs"], ready,
    help: "Who's ahead, and how far you've all gone together.",
    status: () => { const t = d3.sum(all(), (r) => r.miles); return t ? f0(t) + " miles together lately" : "No miles yet"; },
    render(el) {
      sync();
      const ps = people(), list = all().filter((r) => ps.some((p) => p.id === r.person));
      if (active().length > 1) el.append(h("div", h("h3", { style: { "margin-bottom": ".7rem" } }, "Who's competing?"),
        Hub.chips([{ id: null, name: "Everyone" }, ...active()], (id) => (id ? !everyone() && chosen.has(id) : everyone()), choose, "Compare")));
      if (active().length) el.append(h("div.row", { style: { "gap": "1.5rem 3rem" } },
        Hub.chips(SPORTS, (x) => x === sport, (x) => { sport = x; Hub.refresh(); }, "Activity", ".tabs"),
        Hub.chips(RANGES, (x) => x === days, (x) => { days = x; Hub.refresh(); }, "Time range", ".tabs")));
      if (!list.length) { el.append(h("p.empty", active().length ? "Nothing here for these choices. Try a longer stretch of time." : "No miles yet. Connect a Strava account to get going."), roster()); return; }

      const s = new Map(ps.map((p) => [p.id, stats(list.filter((r) => r.person === p.id))])), many = ps.length > 1, names = Hub.names(ps.map((p) => p.id));
      const total = d3.sum(ps, (p) => s.get(p.id).miles), climb = d3.sum(ps, (p) => s.get(p.id).climb), end = TRAIL[TRAIL.length - 1][0];
      const pct = (v) => Math.min(100, (v / end) * 100) + "%", scale = Math.min(1, end / total);
      const next = TRAIL.find((t) => t[0] > total);
      const wins = CONTESTS.map((c) => top(ps, (p) => s.get(p.id)[c.key], c.low)), score = (p) => wins.filter((w) => w === p).length, leader = top(ps, score);
      const dates = ps.map((p) => new Set(list.filter((r) => r.person === p.id).map((r) => r.date))), same = [...dates[0]].filter((d) => dates.every((x) => x.has(d))).length;
      const paced = ps.filter((p) => s.get(p.id).pace).sort((a, b) => s.get(a.id).pace - s.get(b.id).pace), quick = paced[0], slow = paced[paced.length - 1];
      const data = weekly(list, ps), box = h("div.chart"), legend = () => ps.map((p) => Hub.who(p.id));

      el.append(...[
        many && h("section.score", h("h2", leader ? leader.name + " is ahead" : "All square"), h("div.board", { style: { "--n": ps.length } }, ps.map((p) => h("div", h("b", String(score(p))), Hub.who(p.id))))),

        h("section.sheet", h("h2", `${many ? "Together you've" : names + " has"} covered ${f0(total)} miles of the Appalachian Trail`),
          h("p", next ? `${f0(next[0] - total)} miles to go until ${next[1]}.` : `That's the whole trail, with ${f0(total - end)} miles to spare.`),
          h("div.at", h("div.at-line", ps.filter((p) => s.get(p.id).miles).map((p) => h("i", { style: { width: pct(s.get(p.id).miles * scale), background: p.color } }))),
            TRAIL.map(([mi, n], i) => h("span.stop" + (i === 0 ? ".first" : i === TRAIL.length - 1 ? ".last" : ""), { style: { left: pct(mi) } }, n))),
          h("p.legend", ps.map((p) => h("span.pair", Hub.who(p.id), ` ${f1(s.get(p.id).miles)} miles`)))),

        h("section", h("div.scroll", h("table.duel", h("thead", h("tr", h("th", many ? "Contest" : "Bests"), ps.map((p) => h("th", Hub.who(p.id))))),
          h("tbody", CONTESTS.map((c, i) => h("tr", h("th", { scope: "row" }, c.name), ps.map((p) => { const v = s.get(p.id)[c.key];
            return h("td" + (wins[i] === p ? ".win" : ""), v ? c.fmt(v) : "none yet", wins[i] === p && h("span.tag", icon("check"), "Winner")); }))))))),

        h("section.facts", h("h2", many ? "As a team" : "For fun"), h("dl",
          many && paced.length === ps.length && h("div", h("dt", "If you split a marathon"), h("dd", clock(d3.sum(ps, (p) => (s.get(p.id).pace * MARATHON) / ps.length))), h("p", "Equal shares, at your usual paces.")),
          h("div", h("dt", many ? "Climbed together" : "Climbed"), h("dd", `${f0(climb)} ft`), h("p", `${f1(climb / EVEREST)} times the height of Everest.`)),
          many && h("div", h("dt", ps.length === 2 ? "Days you both went out" : "Days you all went out"), h("dd", f0(same)), h("p", same ? "Even if you were miles apart." : "Time to plan one.")),
          many && quick !== slow && h("div", h("dt", "Fair head start for a 5K"), h("dd", pace((s.get(slow.id).pace - s.get(quick.id).pace) * 3.10686)), h("p", `What ${slow.name} should get on ${quick.name}.`)))),

        h("section", h("h2", "Miles each week"), h("p.legend", legend(), h("span.meta", "The last point is this week so far.")), box,
          h("details", h("summary", "See the numbers"), h("div.scroll", h("table", h("thead", h("tr", h("th", "Week of"), ps.map((p) => h("th", p.name)))),
            h("tbody", [...data].reverse().map((d) => h("tr", h("th", { scope: "row" }, d3.timeFormat("%b %-d")(d.w)), ps.map((p) => h("td", f1(d[p.id])))))))))),
        roster(),
      ].filter(Boolean));
      chart(box, data, ps);
    },
  });
  let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => location.hash === "#runs" && Hub.refresh(), 200); });
})();
