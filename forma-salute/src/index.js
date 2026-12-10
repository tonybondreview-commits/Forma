// Forma · Salute
// Riceve i dati di Apple Salute da Health Auto Export (POST) e li restituisce a Forma (GET).
// Ogni persona usa una chiave segreta (?k=...) che decide anche dove sono salvati i dati.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Forma-Key",
};
const json = (o, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

async function slot(k) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("forma:" + k));
  return "u:" + [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const n = (v) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && !isNaN(+v) ? +v : null);
const day = (d) => (typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : null);

// Trasforma il JSON di Health Auto Export in { "2026-12-10": { passi, kcal, km, fc, fcRiposo, sonno, peso } }
export function leggi(body) {
  const metrics = body?.data?.metrics || body?.metrics || [];
  const out = {};
  const g = (d) => (out[d] ||= {});
  const nomi = [];
  for (const m of metrics) {
    const nome = String(m?.name || "").toLowerCase();
    const u = String(m?.units || "").toLowerCase();
    nomi.push(nome);
    const pts = Array.isArray(m?.data) ? m.data : [];
    const somma = {}, ultimo = {}, quando = {};
    for (const p of pts) {
      let d = day(p.date) || day(p.sleepEnd) || day(p.endDate);
      if (!d) continue;
      if (nome.includes("sleep")) {
        // Il sonno conta per il giorno in cui ti svegli
        d = day(p.sleepEnd) || d;
        let h = n(p.totalSleep) ?? n(p.asleep);
        if (h == null) {
          const parti = [p.core, p.deep, p.rem].map(n).filter((x) => x != null);
          if (parti.length) h = parti.reduce((a, b) => a + b, 0);
        }
        if (h == null) h = n(p.qty);
        if (h != null) {
          if (u.startsWith("min")) h /= 60;
          else if (u === "s" || u.startsWith("sec")) h /= 3600;
          somma[d] = (somma[d] || 0) + h;
        }
        continue;
      }
      const v = n(p.Avg) ?? n(p.avg) ?? n(p.qty);
      if (v == null) continue;
      somma[d] = (somma[d] || 0) + v;
      const t = String(p.date || "");
      if (!quando[d] || t >= quando[d]) { quando[d] = t; ultimo[d] = v; }
    }
    for (const d of Object.keys({ ...somma, ...ultimo })) {
      const r = g(d), s = somma[d], l = ultimo[d];
      if (nome === "step_count" || nome === "steps") r.passi = Math.round(s);
      else if (nome === "active_energy" || nome === "active_energy_burned")
        r.kcal = Math.round(u === "kj" ? s / 4.184 : s);
      else if (nome.startsWith("walking_running_distance"))
        r.km = Math.round((u === "mi" ? s * 1.609 : u === "m" ? s / 1000 : s) * 10) / 10;
      else if (nome === "heart_rate") r.fc = Math.round(l);
      else if (nome === "resting_heart_rate") r.fcRiposo = Math.round(l);
      else if (nome.includes("sleep")) r.sonno = Math.round(s * 10) / 10;
      else if (nome === "weight_body_mass" || nome === "body_mass")
        r.peso = Math.round((u === "lb" ? l * 0.4536 : l) * 10) / 10;
    }
  }
  for (const d of Object.keys(out)) if (!Object.keys(out[d]).length) delete out[d];
  return { giorni: out, nomi };
}

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    const k =
      url.searchParams.get("k") ||
      req.headers.get("X-Forma-Key") ||
      (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!k) return json({ ok: true, info: "Forma · Salute è attivo. Usa l'indirizzo con ?k= che ti mostra Forma." });
    if (k.length < 16) return json({ ok: false, errore: "chiave troppo corta" }, 400);
    const key = await slot(k);
    const salvato = (await env.DB.get(key, "json")) || { giorni: {} };

    if (req.method === "GET") return json({ ok: true, ...salvato });

    if (req.method === "POST") {
      let body;
      try { body = await req.json(); } catch { return json({ ok: false, errore: "JSON non valido" }, 400); }
      const { giorni, nomi } = leggi(body);
      for (const [d, v] of Object.entries(giorni)) salvato.giorni[d] = { ...(salvato.giorni[d] || {}), ...v };
      // Tiene solo gli ultimi 60 giorni
      const tieni = Object.keys(salvato.giorni).sort().slice(-60);
      salvato.giorni = Object.fromEntries(tieni.map((d) => [d, salvato.giorni[d]]));
      salvato.at = new Date().toISOString();
      salvato.nomi = [...new Set([...(nomi || [])])].slice(0, 40);
      await env.DB.put(key, JSON.stringify(salvato));
      return json({ ok: true, giorni: Object.keys(giorni).length });
    }
    return json({ ok: false, errore: "metodo non supportato" }, 405);
  },
};
