/* ============================================================================
 * NOVA PACK v1.0.0 (nova-pack.js) — OTA-Ready Autonomous & Utility Features
 * Works in Browser (window.NovaPack) and Node.js (module.exports) for tests.
 * Zero external dependencies. Preserves all existing Nova modules.
 * ============================================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (typeof root !== "undefined") root.NovaPack = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VERSION = "1.0.0";

  /* ---------------- 1. Brain Dump & Parallel Multi-Task Decoupler ---------------- */
  function parseBrainDump(text) {
    const raw = String(text || "").trim();
    if (!raw) return [];
    const parts = raw
      .split(/\s*(?:;|,\s*(?:and\s+)?|\band\s+also\b|\bthen\b|\baur\b)\s*/i)
      .map(s => s.trim())
      .filter(s => s.length >= 3);

    return parts.map(p => {
      const lo = p.toLowerCase();
      if (/\b(remind|reminder|alarm|timer|yaad)\b/i.test(lo)) return { kind: "reminder", text: p };
      if (/\b(todo|to-do|task|buy|pick up|grocery|list)\b/i.test(lo)) return { kind: "todo", text: p };
      if (/\b(spent|paid|expense|cost|earned|income|rs\.?|inr|₹|\$)\b/i.test(lo) && /\d/.test(lo)) return { kind: "expense", text: p };
      if (/\b(calc|calculate|percent|%|\d+\s*[\+\-\*\/]\s*\d+)\b/i.test(lo)) return { kind: "calc", text: p };
      if (/\b(weather|forecast|temperature|rain)\b/i.test(lo)) return { kind: "weather", text: p };
      if (/\b(note|write down|save note)\b/i.test(lo)) return { kind: "note", text: p };
      return { kind: "query", text: p };
    });
  }

  async function runBrainDump(text, handlers = {}) {
    const tasks = parseBrainDump(text);
    if (!tasks.length) return { ok: false, error: "Nothing to process.", results: [] };
    const settled = await Promise.allSettled(tasks.map(async t => {
      if (t.kind === "expense" && handlers.expense) return { ...t, out: await handlers.expense(t.text) };
      if (t.kind === "calc" && handlers.calc) return { ...t, out: await handlers.calc(t.text) };
      if (t.kind === "todo" && handlers.todo) return { ...t, out: await handlers.todo(t.text) };
      if (t.kind === "note" && handlers.note) return { ...t, out: await handlers.note(t.text) };
      if (t.kind === "weather" && handlers.weather) return { ...t, out: await handlers.weather(t.text) };
      if (t.kind === "reminder" && handlers.reminder) return { ...t, out: await handlers.reminder(t.text) };
      if (handlers.fallback) return { ...t, out: await handlers.fallback(t.text) };
      return { ...t, out: { skipped: true, text: t.text } };
    }));
    const results = settled.map((s, i) => s.status === "fulfilled"
      ? s.value
      : { ...tasks[i], out: { error: String(s.reason?.message || s.reason || "failed") } });
    return { ok: true, count: results.length, results };
  }

  /* ---------------- 2. Expense & Finance Tracker ---------------- */
  const EXP_CATS = [
    ["food", /\b(food|lunch|dinner|breakfast|coffee|tea|snack|restaurant|zomato|swiggy|grocery|groceries|milk|fruit|veg)\b/i],
    ["transport", /\b(fuel|petrol|diesel|uber|ola|auto|cab|bus|train|flight|metro|parking|toll)\b/i],
    ["bills", /\b(bill|electricity|water|wifi|internet|recharge|mobile|rent|emi|insurance|gas)\b/i],
    ["shopping", /\b(amazon|flipkart|myntra|clothes|shoes|shirt|dress|buy|bought|shop|shopping)\b/i],
    ["health", /\b(medicine|pharmacy|doctor|hospital|clinic|gym|health)\b/i]
  ];

  function parseExpenseText(text) {
    const s = String(text || "").trim();
    const m = s.match(/(?:₹|rs\.?|inr|\$|€|£)?\s*(\d+(?:[.,]\d{1,2})?)/i);
    if (!m) return null;
    const amount = parseFloat(m[1].replace(",", ""));
    if (!isFinite(amount) || amount <= 0) return null;
    const isIncome = /\b(earned|income|salary|received|credited|bonus|refund)\b/i.test(s);
    let category = isIncome ? "income" : "other";
    if (!isIncome) {
      for (const [cat, re] of EXP_CATS) if (re.test(s)) { category = cat; break; }
    }
    return {
      id: "ex_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 5),
      type: isIncome ? "income" : "expense",
      amount,
      category,
      note: s.slice(0, 120),
      at: Date.now()
    };
  }

  function summarizeExpenses(list, monthMs = Date.now()) {
    const d = new Date(monthMs);
    const ym = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    let spent = 0, income = 0;
    const byCat = {};
    for (const e of list || []) {
      const ed = new Date(e.at || 0);
      const eym = ed.getFullYear() + "-" + String(ed.getMonth() + 1).padStart(2, "0");
      if (eym !== ym) continue;
      if (e.type === "income") income += +e.amount || 0;
      else {
        const a = +e.amount || 0;
        spent += a;
        byCat[e.category || "other"] = (byCat[e.category || "other"] || 0) + a;
      }
    }
    return { month: ym, spent: Math.round(spent * 100) / 100, income: Math.round(income * 100) / 100, net: Math.round((income - spent) * 100) / 100, byCategory: byCat };
  }

  /* ---------------- 3. Hermes Self-Evolution Engine ---------------- */
  function createHermes(initial = {}) {
    const state = {
      soul: initial.soul || "Discreet, accurate, privacy-first personal assistant.",
      user: Array.isArray(initial.user) ? initial.user.slice() : [],
      agent: Array.isArray(initial.agent) ? initial.agent.slice() : [],
      lastEvolved: initial.lastEvolved || 0
    };
    return {
      get() { return { ...state, user: state.user.slice(), agent: state.agent.slice() }; },
      evolve({ memories = [], history = [] } = {}) {
        let added = 0;
        const userSet = new Set(state.user.map(x => x.toLowerCase()));
        for (const m of memories) {
          const f = String(m?.fact || m || "").trim();
          if (f && !userSet.has(f.toLowerCase())) {
            state.user.push(f.slice(0, 140));
            userSet.add(f.toLowerCase());
            added++;
          }
        }
        state.user = state.user.slice(-40);
        // Extract recurring user patterns from recent history
        const agentSet = new Set(state.agent.map(x => x.toLowerCase()));
        const turns = (history || []).filter(h => h?.r === "u").slice(-20);
        const topics = new Map();
        for (const t of turns) {
          for (const w of String(t.t || "").toLowerCase().match(/\b[a-z]{4,16}\b/g) || []) {
            if (!/^(what|when|where|which|that|this|with|from|have|your|about|please|tell|give|show|nova|jarvis)$/.test(w)) {
              topics.set(w, (topics.get(w) || 0) + 1);
            }
          }
        }
        for (const [w, cnt] of topics.entries()) {
          if (cnt >= 3) {
            const rule = `Frequent topic: ${w}`;
            if (!agentSet.has(rule.toLowerCase())) {
              state.agent.push(rule);
              agentSet.add(rule.toLowerCase());
              added++;
            }
          }
        }
        state.agent = state.agent.slice(-25);
        state.lastEvolved = Date.now();
        return { ok: true, added, userCount: state.user.length, agentCount: state.agent.length };
      },
      toPrompt() {
        if (!state.user.length && !state.agent.length) return "";
        return `\n[HERMES CONTEXT]\nSOUL: ${state.soul}`
          + (state.user.length ? `\nUSER: ${state.user.slice(-10).join(" | ")}` : "")
          + (state.agent.length ? `\nAGENT: ${state.agent.slice(-8).join(" | ")}` : "");
      }
    };
  }

  /* ---------------- 4. Geo Distance & Airspace / ISS Helpers ---------------- */
  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371, rad = d => d * Math.PI / 180;
    const dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
  }

  function parseOpenSkyStates(json, userLat, userLon) {
    const rows = Array.isArray(json?.states) ? json.states : [];
    const planes = [];
    for (const r of rows) {
      const lon = r[5], lat = r[6];
      if (lat == null || lon == null) continue;
      planes.push({
        icao24: r[0] || "",
        callsign: String(r[1] || "").trim() || "(unknown)",
        country: r[2] || "",
        lat, lon,
        altM: r[7] != null ? Math.round(r[7]) : null,
        speedKmh: r[9] != null ? Math.round(r[9] * 3.6) : null,
        distanceKm: haversineKm(userLat, userLon, lat, lon)
      });
    }
    planes.sort((a, b) => a.distanceKm - b.distanceKm);
    return planes.slice(0, 15);
  }

  /* ---------------- 5. Sound Level Classification ---------------- */
  function classifyDb(dbfs) {
    // dBFS typically -80 (silent) .. 0 (clipping)
    const approxSpl = Math.max(25, Math.min(110, Math.round(dbfs + 100)));
    let label = "Normal Room", env = "normal";
    if (approxSpl < 42) { label = "Quiet"; env = "quiet"; }
    else if (approxSpl < 62) { label = "Normal Room"; env = "normal"; }
    else if (approxSpl < 76) { label = "Conversation / Busy"; env = "noisy"; }
    else { label = "Loud / Noisy"; env = "noisy"; }
    return { approxSpl, label, recommendedEnv: env };
  }

  /* ---------------- 6. Proactive Suggestions Engine ---------------- */
  function evaluateProactive({ battery = null, charging = false, reminders = [], tasks = [], now = Date.now() } = {}) {
    const alerts = [];
    if (battery != null) {
      if (!charging && battery <= 20) alerts.push({ id: "bat_low", level: "warn", title: `Battery low (${battery}%)`, action: "Plug in charger or enable Avatar Battery Saver." });
      else if (charging && battery >= 95) alerts.push({ id: "bat_full", level: "info", title: `Battery charged (${battery}%)`, action: "You can unplug the charger." });
    }
    const dueSoon = (reminders || []).filter(r => !r.done && r.when > now && r.when - now <= 3600e3);
    if (dueSoon.length) {
      alerts.push({ id: "rem_soon", level: "info", title: `${dueSoon.length} reminder(s) within 1 hour`, action: dueSoon[0].title || "" });
    }
    const openTasks = (tasks || []).filter(t => !t.done);
    const hr = new Date(now).getHours();
    if (hr >= 8 && hr <= 10 && openTasks.length) {
      alerts.push({ id: "morning_tasks", level: "info", title: `${openTasks.length} open to-do(s) today`, action: openTasks[0].title || "" });
    }
    return alerts;
  }

  return {
    VERSION,
    parseBrainDump,
    runBrainDump,
    parseExpenseText,
    summarizeExpenses,
    createHermes,
    haversineKm,
    parseOpenSkyStates,
    classifyDb,
    evaluateProactive
  };
});
