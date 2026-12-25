/* Loads the newest version of the site by itself, so nobody has to refresh.
   js/version.js says which version this is. The site looks for a newer one when it's opened,
   when someone comes back to it, and every few minutes. It only reloads at a quiet moment:
   on opening or coming back, or when moving between pages, and never with something unsaved. */
(function () {
  if (!/^https?:$/.test(location.protocol) || !window.SITE_VERSION) return;
  const KEY = "updated-to";
  let next = null, looked = 0, back = Date.now(), going = false;
  const tried = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };

  const typing = () => [...document.querySelectorAll("input, textarea")].some((f) => f === document.activeElement || (/^(text|email|password|search|date|)$/.test(f.type) || f.tagName === "TEXTAREA") && f.value !== f.defaultValue);
  const occupied = () => document.hidden || Hub.store.busy() || document.querySelector("dialog[open]") || typing() || /[?&](code|state)=/.test(location.search);

  async function load() {
    if (!next || going || occupied()) return;
    const t = tried();
    if (t.version === next && Date.now() - t.at < 6e5) return; // just did; the new files may still be on their way
    going = true;
    try {
      // Swap every saved copy for the new one first, so the reload can't pick up old files
      const files = [...document.querySelectorAll("script[src]")].map((s) => s.src).concat([...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.href), location.origin + location.pathname);
      const got = await Promise.all(files.map((f) => fetch(f, { cache: "reload" })));
      if (got.some((r) => !r.ok)) throw new Error("not ready");
      await Promise.all(got.map((r) => r.arrayBuffer()));
      if (occupied()) return;
      sessionStorage.setItem(KEY, JSON.stringify({ version: next, at: Date.now() }));
      location.reload();
    } catch (e) { console.warn(e); } // no signal, or no storage: carry on with this version
    finally { going = false; }
  }

  async function look() {
    if (document.hidden || Date.now() - looked < 15000) return;
    looked = Date.now();
    try {
      const r = await fetch("js/version.js", { cache: "no-store" });
      const v = r.ok && ((await r.text()).match(/SITE_VERSION = "([^"]+)"/) || [])[1];
      if (v && v > window.SITE_VERSION) next = v;
    } catch (e) { return; }
    if (Date.now() - back < 8000) load(); // only just opened or came back
  }

  look();
  setInterval(look, 3e5);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { back = Date.now(); look(); load(); } });
  addEventListener("pageshow", (e) => { if (e.persisted) { back = Date.now(); look(); } });
  addEventListener("hashchange", load);
})();
