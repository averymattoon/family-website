/* Two runners, one page. Records are { person, date, name, miles, minutes, climb (feet) }. */
(function () {
  const { h, icon, button, store, person } = Hub;
  const [A, B] = CONFIG.people.filter((p) => p.runner);
  let days = 84;
  // Approximate miles from Springer Mountain along the Appalachian Trail
  const TRAIL = [[0, "Springer Mountain, GA"], [470, "Damascus, VA"], [1025, "Harpers Ferry, WV"], [1865, "Mount Washington, NH"], [2197, "Katahdin, ME"]];
  const EVEREST = 29032;

  const f1 = d3.format(",.1f"), f0 = d3.format(",.0f");
  const pace = (m) => { const s = Math.round(m * 60); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const clock = (m) => { const t = Math.round(m); return `${Math.floor(t / 60)} hr ${t % 60} min`; };
  const runs = () => store.list("runs").filter((r) => Hub.day(r.date) >= Date.now() - days * 864e5);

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
    { name: "Most runs", key: "runs", fmt: f0 },
    { name: "Longest single run", key: "longest", fmt: (v) => f1(v) + " mi" },
    { name: "Fastest run", key: "fastest", fmt: (v) => pace(v) + " a mile", low: true },
    { name: "Most climbing", key: "climb", fmt: (v) => f0(v) + " ft" },
    { name: "Longest daily streak", key: "streak", fmt: (v) => v + (v === 1 ? " day" : " days") },
  ];
  const winner = (c, a, b) => { const x = a[c.key], y = b[c.key]; if (x === y || (x == null && y == null)) return null; if (x == null) return B; if (y == null) return A; return (c.low ? x < y : x > y) ? A : B; };

  function weekly(list) {
    const start = d3.timeMonday.ceil(new Date(Date.now() - days * 864e5));
    const weeks = d3.timeMonday.range(start, new Date());
    return weeks.map((w) => { const end = d3.timeMonday.offset(w, 1); const get = (p) => d3.sum(list.filter((r) => r.person === p.id && Hub.day(r.date) >= w && Hub.day(r.date) < end), (r) => r.miles); return { w, [A.id]: get(A), [B.id]: get(B) }; });
  }

  function chart(box, data) {
    const W = Math.max(320, box.clientWidth || 800), H = 260, m = { t: 12, r: 78, b: 28, l: 34 };
    const x = d3.scaleTime(d3.extent(data, (d) => d.w), [m.l, W - m.r]);
    const y = d3.scaleLinear([0, d3.max(data, (d) => Math.max(d[A.id], d[B.id])) || 1], [H - m.b, m.t]).nice(4);
    const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img").attr("aria-label", "Miles run each week. The numbers are in the table below.");
    svg.append("g").attr("class", "grid").selectAll("line").data(y.ticks(4)).join("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y).attr("y2", y);
    svg.append("g").attr("class", "axis").selectAll("text").data(y.ticks(4)).join("text").attr("x", m.l - 8).attr("y", y).attr("dy", ".35em").attr("text-anchor", "end").text((d) => d);
    svg.append("g").attr("class", "axis").selectAll("text").data(data.map((d) => d.w).filter((_, i) => (data.length - 1 - i) % Math.ceil(data.length / (W < 520 ? 3 : 6)) === 0)).join("text").attr("x", x).attr("y", H - 6).attr("text-anchor", "middle").text(d3.timeFormat(days > 100 ? "%b" : "%b %-d"));
    const last = data[data.length - 1];
    let ends = [A, B].map((p) => ({ p, y: y(last[p.id]) })).sort((a, b) => a.y - b.y);
    if (ends[1].y - ends[0].y < 18) { const c = (ends[0].y + ends[1].y) / 2; ends[0].y = c - 9; ends[1].y = c + 9; if (ends[1].y > H - m.b) { ends[1].y = H - m.b; ends[0].y = ends[1].y - 18; } }
    [A, B].forEach((p) => svg.append("path").datum(data).attr("fill", "none").attr("stroke", p.color).attr("stroke-width", 2).attr("stroke-linejoin", "round").attr("d", d3.line((d) => x(d.w), (d) => y(d[p.id]))));
    ends.forEach((e) => svg.append("text").attr("class", "end").attr("x", W - m.r + 10).attr("y", e.y).attr("dy", ".35em").text(e.p.name));
    const cross = svg.append("g").style("display", "none");
    const vline = cross.append("line").attr("class", "cross").attr("y1", m.t).attr("y2", H - m.b);
    const dots = [A, B].map((p) => cross.append("circle").attr("r", 5).attr("fill", p.color).attr("class", "ring"));
    const tip = h("div.tip");
    svg.on("pointermove", (e) => {
      const mx = d3.pointer(e)[0], d = d3.least(data, (q) => Math.abs(x(q.w) - mx));
      cross.style("display", null); vline.attr("x1", x(d.w)).attr("x2", x(d.w));
      dots[0].attr("cx", x(d.w)).attr("cy", y(d[A.id])); dots[1].attr("cx", x(d.w)).attr("cy", y(d[B.id]));
      tip.replaceChildren(h("b", "Week of " + d3.timeFormat("%b %-d")(d.w)), h("span", Hub.who(A.id), " " + f1(d[A.id]) + " mi"), h("span", Hub.who(B.id), " " + f1(d[B.id]) + " mi"));
      tip.style.left = Math.min(x(d.w) + 12, W - 180) + "px"; tip.style.top = "10px"; tip.classList.add("show");
    }).on("pointerleave", () => { cross.style("display", "none"); tip.classList.remove("show"); });
    box.replaceChildren(svg.node(), tip);
  }

  // Strava's own "Download your data" export: activities.csv inside the zip.
  async function importCsv(file, who) {
    const rows = d3.csvParseRows(await file.text());
    const head = (rows.shift() || []).map((x) => x.replace(/^\uFEFF/, "").trim());
    const first = (n) => head.indexOf(n), last = (n) => head.lastIndexOf(n); // repeated columns: the later one is in metres and seconds
    const c = { id: first("Activity ID"), date: first("Activity Date"), name: first("Activity Name"), type: first("Activity Type"), dist: last("Distance"), time: first("Moving Time"), el: last("Elapsed Time"), up: first("Elevation Gain") };
    if (c.date < 0 || c.type < 0 || c.dist < 0 || first("Distance") === c.dist) throw new Error("columns");
    const num = (r, i) => (i < 0 ? 0 : +String(r[i] || "").replace(/,/g, "") || 0);
    return rows.filter((r) => /run/i.test(r[c.type] || "")).map((r) => {
      const t = new Date(r[c.date] + " UTC");
      return isNaN(t) ? null : { id: `strava-${who}-${r[c.id]}`, person: who, date: Hub.iso(t), name: r[c.name], miles: num(r, c.dist) / 1609.344, minutes: (num(r, c.time) || num(r, c.el)) / 60, climb: num(r, c.up) * 3.28084 };
    }).filter((r) => r && r.miles > 0);
  }
  function importDialog() {
    let who = A.id;
    const sel = h("select", { id: "imp-who", onchange: () => (who = sel.value) }, [A, B].map((p) => h("option", { value: p.id }, p.name)));
    const err = h("p.error", { role: "alert" });
    const input = h("input", { type: "file", accept: ".csv,text/csv", onchange: async () => {
      err.textContent = "";
      try {
        const got = await importCsv(input.files[0], who);
        if (!got.length) { err.textContent = "No runs found in that file."; return; }
        await store.clearSamples(["runs"]);
        await store.saveMany("runs", got);
        d.close(); Hub.toast(`Added ${got.length} runs for ${person(who).name}`);
      } catch (e) { err.textContent = "That doesn't look like Strava's activities.csv. It's inside the zip Strava emails you."; }
      input.value = "";
    } });
    const d = Hub.dialog("Bring in Strava runs", h("div.stack",
      h("ol", h("li", "On Strava's website, open Settings, then My Account, then the option to download or delete your account."), h("li", "Request your archive. That step only downloads a copy. Don't press anything about deleting."), h("li", "Open the zip Strava emails you and find activities.csv.")),
      h("div.field", h("label", { for: "imp-who" }, "Whose runs are these?"), sel),
      h("label.file", icon("upload"), "Choose activities.csv", input), err));
  }

  const RANGES = [{ id: 28, name: "Last 4 weeks" }, { id: 84, name: "Last 12 weeks" }, { id: 365, name: "Last 12 months" }];

  Hub.page({
    id: "runs", title: `${A.name} vs. ${B.name}`, nav: "Running", collections: ["runs"],
    help: "How far they've gone together, and who's ahead.",
    status: () => f0(d3.sum(runs(), (r) => r.miles)) + " miles together lately",
    action: () => button("Bring in Strava runs", null, importDialog, ".primary"),
    render(el) {
      const list = runs(), a = stats(list.filter((r) => r.person === A.id)), b = stats(list.filter((r) => r.person === B.id));
      const range = Hub.chips(RANGES, (x) => x === days, (x) => { days = x; Hub.refresh(); }, "Time range", ".tabs");
      el.append(range);
      if (!list.length) { el.append(h("p.empty", "No runs in this stretch of time.")); return; }

      const total = a.miles + b.miles, end = TRAIL[TRAIL.length - 1][0], frac = (v) => Math.min(100, (v / end) * 100) + "%";
      const next = TRAIL.find((t) => t[0] > total);
      const wins = CONTESTS.map((c) => winner(c, a, b));
      const score = (p) => wins.filter((w) => w === p).length;
      const aDays = new Set(list.filter((r) => r.person === A.id).map((r) => r.date));
      const both = new Set(list.filter((r) => r.person === B.id && aDays.has(r.date)).map((r) => r.date)).size;
      const lead = score(A) === score(B) ? "All square" : `${(score(A) > score(B) ? A : B).name} is ahead`;
      const data = weekly(list), box = h("div.chart");

      el.append(
        h("section.score", h("h2", lead), h("div.board", [A, B].map((p) => h("div", h("b", String(score(p))), Hub.who(p.id))))),
        h("section.sheet", h("h2", `Together they've covered ${f0(total)} miles of the Appalachian Trail`),
          h("p", next ? `${f0(next[0] - total)} miles to go until ${next[1]}.` : `That's the whole trail, with ${f0(total - end)} miles to spare.`),
          h("div.at", h("div.at-line", h("i", { style: { width: frac(a.miles), background: A.color } }), h("i", { style: { width: `calc(${frac(Math.min(b.miles, end - Math.min(a.miles, end)))} - 2px)`, background: B.color } })),
            TRAIL.map(([mi, n], i) => h("span.stop" + (i === 0 ? ".first" : i === TRAIL.length - 1 ? ".last" : ""), { style: { left: frac(mi) } }, n))),
          h("p.legend", Hub.who(A.id), ` ${f1(a.miles)} miles `, Hub.who(B.id), ` ${f1(b.miles)} miles`)),

        h("section",
          h("div.scroll", h("table.duel", h("thead", h("tr", h("th", "Contest"), h("th", Hub.who(A.id)), h("th", Hub.who(B.id)))),
            h("tbody", CONTESTS.map((c, i) => h("tr", h("th", { scope: "row" }, c.name), [[A, a], [B, b]].map(([p, s]) =>
              h("td" + (wins[i] === p ? ".win" : ""), s[c.key] == null ? "none yet" : c.fmt(s[c.key]), wins[i] === p && h("span.tag", icon("check"), "Winner"))))))))),

        h("section.facts", h("h2", "As a team"),
          h("dl",
            a.pace && b.pace && h("div", h("dt", "If they split a marathon"), h("dd", clock(13.1094 * (a.pace + b.pace))), h("p", "Half each, at their usual paces.")),
            h("div", h("dt", "Climbed together"), h("dd", `${f0(a.climb + b.climb)} ft`), h("p", `${f1((a.climb + b.climb) / EVEREST)} times the height of Everest.`)),
            h("div", h("dt", "Days they both ran"), h("dd", f0(both)), h("p", both ? "Even if they were miles apart." : "Time to plan one.")),
            a.pace && b.pace && h("div", h("dt", "Fair head start for a 5K"), h("dd", pace(Math.abs(a.pace - b.pace) * 3.10686)), h("p", `What ${(a.pace > b.pace ? A : B).name} should get to make it a close finish.`)))),

        h("section", h("h2", "Miles each week"), h("p.legend", Hub.who(A.id), " ", Hub.who(B.id), h("span.meta", "The last point is this week so far.")), box,
          h("details", h("summary", "See the numbers"), h("div.scroll", h("table", h("thead", h("tr", h("th", "Week of"), h("th", A.name), h("th", B.name))),
            h("tbody", [...data].reverse().map((d) => h("tr", h("th", { scope: "row" }, d3.timeFormat("%b %-d")(d.w)), h("td", f1(d[A.id])), h("td", f1(d[B.id])))))))) ));
      chart(box, data);
    },
  });
  let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => location.hash === "#runs" && Hub.refresh(), 200); });
})();
