// Connects family members' Strava accounts and keeps their activities fresh.
// Needs two secrets: STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET.
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k) => Deno.env.get(k) || "";
const adminKey = () => { try { return JSON.parse(env("SUPABASE_SECRET_KEYS")).default || env("SUPABASE_SERVICE_ROLE_KEY"); } catch { return env("SUPABASE_SERVICE_ROLE_KEY"); } };
const db = createClient(env("SUPABASE_URL"), adminKey(), { auth: { persistSession: false } });
const STRAVA = "https://www.strava.com";
const DAY = 86400000;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

async function token(fields) {
  const r = await fetch(STRAVA + "/oauth/token", { method: "POST", body: new URLSearchParams({ client_id: env("STRAVA_CLIENT_ID"), client_secret: env("STRAVA_CLIENT_SECRET"), ...fields }) });
  if (r.ok) return await r.json();
  throw new Error(r.status === 400 || r.status === 401 ? "refused" : "busy");
}

const sportOf = (a) => { const s = a.sport_type || a.type || ""; return /run/i.test(s) ? "run" : /walk|hike/i.test(s) ? "walk" : null; };
const row = (item, collection) => ({ collection, id: item.id, data: item, updated_at: new Date().toISOString() });

async function stravaRows(person, since) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const rows = must(await db.from("records").select("id").eq("collection", "runs").eq("data->>person", person).gte("data->>date", since).like("id", "strava-%").order("id").range(from, from + 999));
    out.push(...rows.map((r) => r.id));
    if (rows.length < 1000) return out;
  }
}
async function removeRuns(ids) {
  for (let i = 0; i < ids.length; i += 100) must(await db.from("records").delete().eq("collection", "runs").in("id", ids.slice(i, i + 100)));
}
async function forget(person) {
  await removeRuns(await stravaRows(person, "0000"));
  must(await db.from("records").delete().eq("collection", "strava").eq("id", person));
  must(await db.from("strava_links").delete().eq("person", person));
}

async function pull(link, days) {
  if (link.expires_at * 1000 < Date.now() + 300000) {
    let t;
    try { t = await token({ grant_type: "refresh_token", refresh_token: link.refresh_token }); }
    catch (e) {
      // They removed the site from their Strava settings, so take their activities off too
      if (e.message === "refused") await forget(link.person);
      throw e;
    }
    link = { ...link, access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at };
    must(await db.from("strava_links").update({ access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at }).eq("person", link.person));
  }
  const start = Date.now() - days * DAY, found = [];
  for (let page = 1; page <= 10; page++) {
    const r = await fetch(`${STRAVA}/api/v3/athlete/activities?after=${Math.floor(start / 1000)}&per_page=200&page=${page}`, { headers: { Authorization: "Bearer " + link.access_token } });
    if (!r.ok) throw new Error("busy");
    const list = await r.json();
    found.push(...list);
    if (list.length < 200) break;
  }
  const items = found.filter((a) => sportOf(a) && a.distance > 0).map((a) => ({
    id: `strava-${link.person}-${a.id}`, person: link.person, sport: sportOf(a), date: a.start_date_local.slice(0, 10), name: a.name,
    miles: a.distance / 1609.344, minutes: a.moving_time / 60, climb: (a.total_elevation_gain || 0) * 3.28084, updatedAt: Date.now() }));
  for (let i = 0; i < items.length; i += 500) must(await db.from("records").upsert(items.slice(i, i + 500).map((x) => row(x, "runs"))));
  // Anything deleted or made private on Strava goes away here too
  const have = new Set(items.map((x) => x.id)), since = new Date(start + 2 * DAY).toISOString().slice(0, 10);
  await removeRuns((await stravaRows(link.person, since)).filter((id) => !have.has(id)));
  must(await db.from("records").upsert([row({ id: link.person, checked: Date.now(), updatedAt: Date.now() }, "strava")]));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    // Only linked family members get past here
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
    const who = jwt ? await db.auth.getUser(jwt) : { error: true };
    if (who.error || !who.data.user) return reply({ error: "signin" }, 401);
    const member = must(await db.from("members").select("person").eq("user_id", who.data.user.id).maybeSingle());
    if (!member) return reply({ error: "signin" }, 403);
    const me = member.person;
    const { action, code } = await req.json();

    if (action === "connect") {
      const t = await token({ grant_type: "authorization_code", code: String(code) });
      if (t.scope && !/activity:read/.test(t.scope)) return reply({ error: "scope" });
      const other = must(await db.from("strava_links").select("person").eq("athlete_id", t.athlete.id).neq("person", me).maybeSingle());
      if (other) return reply({ error: "taken", who: other.person });
      const link = { person: me, athlete_id: t.athlete.id, access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at, last_sync: new Date().toISOString() };
      must(await db.from("strava_links").upsert([link]));
      await pull(link, 366);
      return reply({ ok: true });
    }
    if (action === "disconnect") {
      const link = must(await db.from("strava_links").select("*").eq("person", me).maybeSingle());
      if (link) await fetch(STRAVA + "/oauth/revoke", { method: "POST", headers: { Authorization: "Basic " + btoa(env("STRAVA_CLIENT_ID") + ":" + env("STRAVA_CLIENT_SECRET")) }, body: new URLSearchParams({ token: link.refresh_token }) }).catch(() => {});
      await forget(me);
      return reply({ ok: true });
    }
    if (action === "sync") {
      // Everyone's, but at most every five minutes each
      const cutoff = Date.now() - 300000, done = [];
      for (const link of must(await db.from("strava_links").select("*"))) {
        if (link.last_sync && Date.parse(link.last_sync) > cutoff) continue;
        const claimed = must(await db.from("strava_links").update({ last_sync: new Date().toISOString() }).eq("person", link.person).or(`last_sync.is.null,last_sync.lte.${new Date(cutoff).toISOString()}`).select("person"));
        if (!claimed.length) continue; // another visit is already on it
        const idle = link.last_sync ? Math.ceil((Date.now() - Date.parse(link.last_sync)) / DAY) : 366;
        try { await pull(link, Math.min(366, idle + 14)); done.push(link.person); } catch (e) { console.error(link.person, e.message); }
      }
      return reply({ ok: true, updated: done });
    }
    return reply({ error: "unknown" }, 400);
  } catch (e) {
    console.error(e);
    return reply({ error: e.message === "refused" ? "refused" : "busy" });
  }
});
