/* Birthdays: who's next, everyone by month, and notifications on the day. */
(function () {
  const { h, icon, button, form, store, auth } = Hub;
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  // One pastel per month, January to December, so a month keeps its color all year
  const COLORS = ["#ccd3f6", "#c5e2f9", "#bcd3ee", "#bde6e4", "#c3e8c9", "#dcedb8", "#fbeeb0", "#fcdcb4", "#f9c9c4", "#f6c6e0", "#e6cdf3", "#d5caf2"];
  const leap = (y) => new Date(y, 1, 29).getMonth() === 1;
  // February 29 birthdays land on the 28th in other years
  const onYear = (b, y) => new Date(y, b.month - 1, +b.month === 2 && +b.day === 29 && !leap(y) ? 28 : b.day, 12);
  function upcoming(b) {
    const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
    let date = onYear(b, today.getFullYear());
    if (date < today) date = onYear(b, today.getFullYear() + 1);
    return { b, date, days: Math.round((date - today) / 864e5), age: b.year ? date.getFullYear() - b.year : 0 };
  }
  const soon = () => store.list("birthdays").map(upcoming).sort((x, y) => x.days - y.days || x.b.name.localeCompare(y.b.name));
  const when = (n) => (n === 0 ? "Today" : n === 1 ? "Tomorrow" : `In ${n} days`);
  const short = (b) => `${MONTHS[b.month - 1]} ${b.day}`;
  const turning = (x) => (x.age > 0 ? `turning ${x.age}` : "");

  const edit = (b) => form({
    title: b ? "Edit birthday" : "Add a birthday", value: b || { month: new Date().getMonth() + 1 }, saveLabel: "Save birthday",
    fields: [
      { key: "name", label: "Name", required: true },
      { key: "month", label: "Month", type: "select", options: MONTHS.map((name, i) => ({ id: i + 1, name })) },
      { key: "day", label: "Day", type: "number", required: true },
      { key: "year", label: "Year they were born", type: "number", help: "Leave this empty if you don't know it. It's only used to show their age." },
      { key: "notes", label: "Notes", type: "textarea", rows: 2, help: "Gift ideas, favorite cake, anything handy. Everyone in the family can see this." },
    ],
    onSave: (v) => {
      v.month = +v.month;
      const most = new Date(2024, v.month, 0).getDate(), year = new Date().getFullYear();
      if (!Number.isInteger(v.day) || v.day < 1 || v.day > most) return `${MONTHS[v.month - 1]} has days 1 to ${most}.`;
      if (v.year && (!Number.isInteger(v.year) || v.year < 1890 || v.year > year)) return "Use a four-digit year, like 1968, or leave it empty.";
      return store.save("birthdays", v);
    },
    onDelete: b && (() => store.remove("birthdays", b.id)),
  });

  // ---------- Notifications ----------
  const able = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const about = (sub) => { const j = sub.toJSON(); return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }; };
  const clock = (n) => `${n % 12 || 12} ${n < 12 ? "AM" : "PM"}`; // 9 becomes "9 AM"
  let hour = 9; // when this device gets them
  let state = "checking", key = null, reg = null, checked = false; // off, on, busy, blocked, install, unable, setup

  const show = (s) => { state = s; const el = document.getElementById("notify"); if (el) el.replaceWith(panel()); };
  async function check() {
    if (!store.shared) return show("local");
    if (!able()) return show(apple && !installed() ? "install" : "unable");
    try {
      reg = await navigator.serviceWorker.register("sw.js");
      const sub = await reg.pushManager.getSubscription();
      // Asking for the key now means the button can act the moment it's tapped, which iPhones insist on
      key = (await store.helper("notify", { action: "key" })).key;
      if (sub && Notification.permission === "granted") {
        const r = await store.helper("notify", { action: "on", device: { ...about(sub), quiet: true } }); // keeps the time zone current
        if (Number.isInteger(r.hour)) hour = r.hour;
        return show("on");
      }
      show(Notification.permission === "denied" ? "blocked" : "off");
    } catch (e) { console.warn(e); show(key ? "off" : "setup"); }
  }
  async function turnOn() {
    const asked = Notification.requestPermission();
    show("busy");
    try {
      if ((await asked) !== "granted") return show(Notification.permission === "denied" ? "blocked" : "off");
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }));
      const r = await store.helper("notify", { action: "on", device: { ...about(sub), hour } });
      show("on");
      Hub.toast(r.ok ? "Notifications are on. A test one is on its way." : "Turned on, but the test didn't go through. Tell Avery if one never shows up.");
    } catch (e) { console.error(e); show("off"); Hub.toast("That didn't work. Check your connection and try again."); }
  }
  async function changeTime(to) {
    const was = hour;
    hour = to;
    if (state !== "on") return show(state); // not turned on yet, so it's just remembered for when they are
    try {
      const r = await store.helper("notify", { action: "on", device: { ...about(await reg.pushManager.getSubscription()), quiet: true, hour } });
      if (r.hour !== to) throw new Error("not saved");
      Hub.toast(`You'll get them at ${clock(to)}`);
    } catch (e) { console.error(e); hour = was; Hub.toast("That didn't save. Try again."); }
    show("on");
  }
  const picker = () => {
    const el = h("select", { id: "nhour", onchange: () => changeTime(+el.value) }, d3.range(5, 23).map((n) => h("option", { value: n, selected: n === hour }, clock(n))));
    return h("div.field.time", h("label", { for: "nhour" }, "What time?"), el);
  };
  async function forget() {
    const r = able() && (await navigator.serviceWorker.getRegistration()), sub = r && (await r.pushManager.getSubscription());
    if (!sub) return;
    const device = about(sub);
    await sub.unsubscribe();
    await store.helper("notify", { action: "off", device }).catch(() => {}); // the helper also drops it when a send bounces
  }
  async function turnOff() {
    show("busy");
    try { await forget(); show("off"); Hub.toast("Notifications are off on this device"); }
    catch (e) { console.error(e); show("on"); Hub.toast("That didn't work. Try again."); }
  }
  // Signing out also stops this device's notifications
  const leave = auth.signOut;
  auth.signOut = async () => { await Promise.race([forget().catch(() => {}), new Promise((ok) => setTimeout(ok, 3000))]); return leave(); };

  function panel() {
    const say = {
      checking: [h("p", "Checking this device")],
      busy: [h("p", "One moment")],
      off: [h("p", "Get a notification on this device whenever it's someone's birthday."), picker(), button("Turn on notifications", null, turnOn, ".primary")],
      on: [h("p", `They're on for this device. You'll hear from us at ${clock(hour)} on someone's birthday.`), picker(), button("Turn off", null, turnOff)],
      blocked: [h("p", apple ? "They're blocked on this phone. Open the Settings app, then Notifications, find Mattoon, and turn on Allow Notifications. Then come back here."
        : "They're blocked in this browser. Click the icon next to the web address, allow notifications for this site, then reload the page.")],
      install: [h("p", "On an iPhone or iPad, add this site to your home screen first:"),
        h("ol.steps", h("li", "Open this page in Safari and tap the Share button."), h("li", "Tap Add to Home Screen, then Add."), h("li", "Open the site from its new icon, sign in, and come back to Birthdays."))],
      unable: [h("p", "This browser can't show notifications. Try Chrome or Safari, or your phone.")],
      setup: [h("p", "Notifications need one more setup step from Avery.")],
      local: [h("p", "Notifications work once the family has sign-ins.")],
    }[state];
    return h("section.notify", { id: "notify", "aria-live": "polite" }, h("h2", "Birthday notifications"), h("div.stack", say));
  }

  Hub.page({
    id: "birthdays", title: "Birthdays", collections: ["birthdays"],
    status: () => { const x = soon()[0]; return x ? `${x.b.name}, ${when(x.days).toLowerCase()}` : "Nobody added yet"; },
    action: () => button("Add a birthday", null, () => edit(), ".primary"),
    home: () => {
      const near = soon().filter((x) => x.days <= 30).slice(0, 3);
      return near.length > 0 && h("section.wrap.split", h("div", h("h2", "Birthdays coming up"), h("a.btn", { href: "#birthdays" }, "See them all")),
        h("ul.asks", near.map((x) => h("li", h("b", x.b.name), h("span.meta", [when(x.days), short(x.b), turning(x)].filter(Boolean).join(", "))))));
    },
    render(el) {
      if (!checked) { checked = true; check(); }
      const all = soon();
      if (!all.length) { el.append(h("p.empty", "No birthdays yet. Add the first one."), panel()); return; }
      const next = all.filter((x) => x.days === all[0].days), first = new Date().getMonth();
      el.append(
        h("section.next-up", { style: { background: COLORS[next[0].b.month - 1] } }, h("p.soon", next[0].days === 0 ? "Today's birthday:" : "Coming up next:"), h("h2", Hub.list(next.map((x) => x.b.name))),
          h("p", [when(next[0].days), short(next[0].b), next.length === 1 && turning(next[0])].filter(Boolean).join(", ")), next.length === 1 && next[0].b.notes && h("p.words", next[0].b.notes)),
        panel(),
        h("section", h("h2", "All year"), h("div.months", d3.range(12).map((i) => (first + i) % 12).map((m) => {
          const l = all.filter((x) => x.b.month === m + 1).sort((x, y) => x.b.day - y.b.day);
          return l.length > 0 && h("section.month", h("h3", { style: { background: COLORS[m] } }, MONTHS[m]), h("ul", l.map((x) => h("li", h("span.day", x.b.day),
            h("div", h("b", x.b.name), h("span.meta", [x.days === 0 ? "Today" : "", turning(x)].filter(Boolean).join(", ")), x.b.notes && h("p", x.b.notes)),
            button("Edit", null, () => edit(x.b), ".plain")))));
        }))));
    },
    ready: () => { if (!checked && able() && Notification.permission === "granted") { checked = true; check(); } }, // keeps this device's sign-up fresh
  });
})();
