/* ============================================================================
 * NOVA UNIVERSAL VOICE INTELLIGENCE MODULE (nova-intelligence.js)
 * Works in Browser (window.NovaIntel) and Node.js (module.exports) for tests.
 * Zero external dependencies. Preserves all existing Nova modules & TvBridge.
 * ============================================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (typeof root !== "undefined") root.NovaIntel = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VERSION = "1.0.0";

  /* ---------------- 1. Redaction & Privacy Helpers ---------------- */
  const SECRET_PATTERNS = [
    /\b(AIza[0-9A-Za-z\-_]{20,})\b/g,
    /\b(sk-[0-9A-Za-z\-_]{20,})\b/g,
    /\b(gsk_[0-9A-Za-z\-_]{20,})\b/g,
    /\b(otp|one[- ]time[- ]pass(?:word)?|pin|cvv|password)\s*[:=\-]?\s*\d{4,8}\b/gi,
    /\b\d{4}\s?\d{4}\s?\d{4}\b/g // Aadhaar-like 12-digit pattern
  ];

  function redact(text) {
    let s = String(text ?? "");
    for (const re of SECRET_PATTERNS) s = s.replace(re, "[REDACTED]");
    return s;
  }

  const R_PRIVATE = /\b(private mode|off the record|don'?t send to cloud|local only|keep this private|confidential|secret|password|passcode|otp|aadhaar|pan card|bank account|credit card|debit card|cvv|medical report|diagnosis|salary slip|tax return)\b/i;

  function isPrivacySensitive(text) {
    return R_PRIVATE.test(String(text || ""));
  }

  /**
   * Decides whether a request may go to the cloud, must stay local, or be blocked.
   * Never silently escalates private conversations to the cloud.
   */
  function privacyCheck(text, opts = {}) {
    const strict = !!opts.strictLocal;
    const online = opts.online !== false;
    const localOK = !!opts.localOK;
    const sensitive = isPrivacySensitive(text);
    const engine = opts.engine || "auto";

    if (strict || engine === "local") {
      if (localOK) return { allowed: "local", sensitive, reason: strict ? "Strict Private Mode is ON" : "On-device engine selected" };
      return { allowed: "offline", sensitive, reason: "Local-only mode active and no on-device LLM is loaded (cloud blocked to protect privacy)" };
    }
    if (sensitive && opts.noCloudForPrivate !== false) {
      if (localOK) return { allowed: "local", sensitive: true, reason: "Sensitive/private content kept on-device" };
      return { allowed: "blocked", sensitive: true, reason: "Private/sensitive content detected. Enable an on-device model or explicitly confirm cloud use." };
    }
    if (!online) {
      return { allowed: localOK ? "local" : "offline", sensitive, reason: "Device is offline" };
    }
    return { allowed: "cloud", sensitive, reason: "Standard routing" };
  }

  /* ---------------- 2. Language & Script Detection ---------------- */
  const HINGLISH_HINT = /\b(kya|kaise|kyun|kyon|kab|kahan|kaun|kitna|kitne|batao|bata|karo|kardo|kar do|mera|meri|mere|aapka|tumhara|hai|hain|nahi|nahin|hoga|tha|thi|kal|aaj|parso|baare|mein|ke|ki|ka|aur|bhi|please|accha|theek|samjhao|likho|kholo|chalao|bajao)\b/i;

  function detectLanguage(text) {
    const s = String(text || "");
    if (/[\u0980-\u09FF]/.test(s)) return /[ৰৱ]/.test(s) ? "as" : "bn";
    if (/[\u0900-\u097F]/.test(s)) return "hi";
    if (HINGLISH_HINT.test(s)) return "hinglish";
    return "en";
  }

  function lipsyncLangFor(text) {
    const l = detectLanguage(text);
    if (l === "hi") return "hi";
    if (l === "as" || l === "bn") return "as";
    return "en";
  }

  /* ---------------- 3. Context & Follow-up Resolution ---------------- */
  const PRONOUN_RE = /\b(he|him|his|she|her|hers|they|them|their|it|its|this|that|those|these|there|same|above|former|latter|also|more about|tell me more|explain more|and how|and what|and when|and where|and why|and who|uska|uski|unke|unka|unki|woh|wo|ye|yeh|iska|iski|isme|usme|aur batao)\b/i;
  const FOLLOWUP_START = /^(how old|what about|and |where (is|was|did)|when (is|was|did)|who (is|was)|why (is|did|does)|what (is|was) (his|her|their|its)|tell me more|more details|compare (it|them)|how much|what else|is (he|she|it)|does (he|she|it)|can (he|she|it))\b/i;

  const ENTITY_STOP = new Set([
    "what","who","where","when","why","how","which","is","are","was","were","the","a","an","of","in","on","at","to","for","with","by","from","about","as","into","like","through","after","over","between","out","against","during","without","before","under","around","among","tell","me","give","show","find","search","explain","please","nova","jarvis","friday","today","now","current","latest","new","old","ceo","president","prime","minister","founder","director","answer","yes","no","ok","okay","sure","here","there","this","that","it","he","she","they","his","her","their","my","your","our"
  ]);

  function extractEntity(text) {
    const s = String(text || "").trim();
    if (!s) return "";
    // 1. Direct answer patterns: "X is the CEO of Y", "The CEO of Microsoft is Satya Nadella"
    let m = s.match(/(?:is|are|was|were)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,3})(?:[.,;!?]|$)/);
    if (m && !ENTITY_STOP.has(m[1].toLowerCase())) return m[1].trim();
    // 2. Quoted subject
    m = s.match(/["'“”]([^"'“”]{2,40})["'“”]/);
    if (m) return m[1].trim();
    // 3. Capitalized proper noun phrases (prefer last answer-side or multi-word names)
    const caps = s.match(/\b[A-Z][a-zA-Z0-9&.-]*(?:\s+[A-Z][a-zA-Z0-9&.-]*){0,3}\b/g) || [];
    const filtered = caps
      .map(x => x.trim())
      .filter(x => {
        const words = x.split(/\s+/);
        if (words.length === 1 && ENTITY_STOP.has(x.toLowerCase())) return false;
        return x.length >= 2 && !/^(The|This|That|According|However|In|On|At|For|Yes|Sure|Here|Today|Note|Summary|Details|Source|Sources)$/i.test(words[0]);
      });
    // Prefer multi-word entity names first (e.g., "Satya Nadella", "Reserve Bank of India")
    const multi = filtered.filter(x => x.includes(" "));
    if (multi.length) return multi[multi.length - 1];
    if (filtered.length) return filtered[filtered.length - 1];
    // 4. Fallback: subject after "about / of / for"
    m = s.match(/\b(?:about|of|for)\s+([a-zA-Z0-9][a-zA-Z0-9\s-]{2,32}?)(?:[?.!,]|$)/i);
    if (m && !ENTITY_STOP.has(m[1].trim().toLowerCase())) return m[1].trim();
    return "";
  }

  /**
   * Resolves follow-up questions using recent conversation turns.
   * Returns { followup, entity, resolvedQuery, contextSnippet }.
   */
  function resolveFollowup(text, history) {
    const q = String(text || "").trim();
    const hist = Array.isArray(history) ? history : [];
    if (!q || !hist.length) return { followup: false, entity: "", resolvedQuery: q, contextSnippet: "" };

    const wordCount = q.split(/\s+/).length;
    const hasPronoun = PRONOUN_RE.test(q);
    const startsFollowup = FOLLOWUP_START.test(q);
    const isShort = wordCount <= 8;

    if (!hasPronoun && !startsFollowup) {
      return { followup: false, entity: "", resolvedQuery: q, contextSnippet: "" };
    }

    // Check recent turns (assistant answer first, then user question)
    const recent = hist.slice(-6).reverse();
    let entity = "";
    let contextSnippet = "";
    for (const turn of recent) {
      const txt = String(turn?.t || turn?.text || turn?.content || "").trim();
      if (!txt) continue;
      if (!contextSnippet) contextSnippet = txt.slice(0, 260);
      const ent = extractEntity(txt);
      if (ent) { entity = ent; break; }
    }

    if (!entity || (!startsFollowup && !(hasPronoun && isShort))) {
      return { followup: false, entity, resolvedQuery: q, contextSnippet };
    }

    // Rewrite common pronouns cleanly for search queries
    let rewritten = q;
    const replaced = rewritten.replace(/\b(he|she|they|him|her|them|it)\b/i, entity)
                              .replace(/\b(his|her|its|their)\b/i, entity + "'s")
                              .replace(/\b(uska|uski|unka|unki|woh|wo|ye|yeh)\b/i, entity);
    if (replaced !== q) {
      rewritten = replaced;
    } else {
      rewritten = `${q} (${entity})`;
    }

    return { followup: true, entity, resolvedQuery: rewritten, contextSnippet };
  }

  /* ---------------- 4. Universal Intelligence Router ---------------- */
  const R_DEVICE = /^\s*(?:(?:hey |hi |ok |okay )?(?:jarvis|nova|friday)[,\s]+)?(?:please\s+)?(?:turn|switch|set|increase|decrease|raise|lower|mute|unmute|take|click|capture|open|launch|start|stop|pause|resume|next|previous|answer|end|disconnect|hang up|play|bajao|kholo|band karo|badhao|kam karo)\b.*\b(volume|brightness|flashlight|torch|wifi|wi-?fi|bluetooth|hotspot|battery|photo|selfie|pic|picture|call|tv|netflix|youtube|hotstar|prime|spotify|app|whatsapp|chrome|maps|gmail|camera|settings|alarm|music|song)\b|\b(turn (?:on|off) (?:the )?(?:flashlight|torch|wifi|bluetooth|tv|mute)|take a (?:photo|selfie|picture)|volume (?:up|down|to \d+)|mute (?:the )?(?:phone|tv|sound)|read (?:my )?notifications|system stats|ram usage|storage free|battery level)\b/i;

  const R_PRODUCTIVITY = /\b(remind me|set (?:a )?(?:reminder|timer|alarm)|add (?:a )?(?:task|to-?do|note|event|meeting)|create (?:a )?(?:routine|schedule|note)|cancel (?:my )?(?:reminder|timer|alarm)|list (?:my )?(?:reminders|tasks|notes|routines|events)|what(?:'s| is) on my (?:calendar|schedule|agenda)|when am i free|send (?:a )?(?:message|whatsapp|sms|email|mail)|call (?!the\b)|dial |email |copy (?:this |that )?to clipboard|read (?:my )?clipboard|morning briefing|daily briefing|search jobs|find jobs|tailor (?:my )?cv|yaad dila|reminder laga|note save|note likh)\b/i;

  const R_MEMORY = /\b(remember (?:that|this|my)|don'?t forget|forget (?:that|about|my)|what do you (?:remember|know) about me|what is my (?:name|email|phone|city|birthday|job|goal|favourite|favorite)|what did we (?:talk|discuss|say) (?:about )?(?:yesterday|last|on)|my saved (?:memory|memories|contacts)|recall )\b/i;

  const R_DOCUMENT = /\b(my (?:book|pdf|document|file|cv|resume|notes?)|uploaded (?:book|pdf|file)|this (?:pdf|document|file|chapter|book|page)|chapter \d+|quiz me|test me|teacher|teach me|revision notes|audio notes|summarize (?:this|the) (?:pdf|book|chapter|document|file)|from the book|ask the book)\b/i;

  const R_TRANSLATION = /\b(translate|translation|how do you say|in (?:hindi|english|assamese|bengali|bhojpuri|spanish|french|german|japanese|arabic|tamil|telugu|marathi|gujarati|punjabi|urdu)|meaning in (?:hindi|english|assamese|bengali)|anuvad|anubaad|meaning of\b.{1,30}\bin\b)\b/i;

  const R_PROGRAMMING = /```|\b(code|coding|program|programming|script|function|bug|debug|debugger|javascript|typescript|python|java|kotlin|swift|c\+\+|rust|go(?:lang)?|html|css|sql|query|regex|api|rest|graphql|json|xml|yaml|algorithm|data structure|stack ?trace|exception|syntax error|compile|git|github|docker|kubernetes|react|node\.?js|android studio|flutter|dax|vba|macro|excel formula|write a (?:script|function|program|query))\b/i;

  const R_MATH = /(?:^|\s)\d+(?:\.\d+)?\s*(?:[\+\-\*\/×÷\^%]|\bmod\b)\s*\d+|\b(calculate|compute|solve|equation|integral|derivative|matrix|logarithm|factorial|square root|cube root|percentage of|percent of|compound interest|simple interest|emi|roi|cagr|standard deviation|probability|geometry|trigonometry|algebra|calculus|sin\(|cos\(|tan\(|sqrt\()\b/i;

  const R_CURRENT = /\b(today|tonight|now|right now|currently|current|latest|recent|breaking|live|news|headlines|weather|forecast|temperature|rain|score|match|live score|ipl|cricket|price|cost|rate|sensex|nifty|stock|share price|bitcoin|crypto|gold rate|dollar rate|exchange rate|who is the (?:ceo|president|pm|prime minister|cm|chief minister|governor|captain|coach|winner|current)|how old is|net worth|release date|schedule|timing|open now|near me|2025|2026|2027|aaj|abhi|taza|khabar|mausam)\b/i;

  const R_RESEARCH = /\b(research|deep dive|deep research|investigate|comprehensive|everything about|full information|complete guide|in detail|thoroughly|report on|study on|analysis of|compare|comparison|vs\.?|versus|pros and cons|advantages and disadvantages|which is better|best .{2,35} (?:in|for|under|202\d)|market analysis|review of|poori jaankari|puri jankari|vistar se)\b/i;

  const R_TECHNICAL = /\b(how does .{2,40} work|architecture|protocol|tcp|udp|http|https|dns|ssl|tls|oauth|jwt|encryption|hardware|cpu|gpu|ram|ssd|kernel|operating system|linux|android|network|bandwidth|latency|database|index|sharding|microservices|cloud|aws|azure|gcp|machine learning|neural network|transformer|llm|rag|embedding|quantization|physics|chemistry|biology|engineering|circuit|voltage|quantum|thermodynamics|astronomy|how to fix|troubleshoot)\b/i;

  const CATEGORY_META = {
    general_knowledge: { specialist: "general",   engine: "auto",  strategy: "direct_llm",     tools: [],                                      deepThink: false, hint: "Answer clearly, concisely, and naturally. Lead with the direct answer." },
    current_info:      { specialist: "research",  engine: "cloud", strategy: "search_then_answer", tools: ["web_search", "get_weather", "get_datetime"], deepThink: false, hint: "Current/time-sensitive query: ALWAYS verify with web_search (or weather/datetime tool) before answering. Never guess recent facts." },
    web_research:      { specialist: "research",  engine: "cloud", strategy: "multi_source_research", tools: ["topic_search", "web_search", "read_webpage"], deepThink: true, hint: "Research query: break into sub-questions, gather multiple sources, read actual pages when needed, compare across sources, and cite clickable [n] links." },
    math:              { specialist: "data",      engine: "auto",  strategy: "tool_compute",   tools: ["calculate", "run_code"],               deepThink: false, hint: "Math/calculation query: use calculate or run_code for exact arithmetic. Show the formula and final result clearly." },
    technical:         { specialist: "general",   engine: "auto",  strategy: "structured_explain", tools: [],                                  deepThink: true,  hint: "Technical question: explain clearly from core concept to practical example, noting trade-offs and key terms." },
    programming:       { specialist: "coding",    engine: "auto",  strategy: "code_and_verify", tools: ["run_code"],                           deepThink: false, hint: "Programming query: provide complete, clean code in fenced blocks. Test JavaScript logic with run_code when helpful. Note edge cases briefly." },
    memory:            { specialist: "general",   engine: "local_preferred", strategy: "memory_lookup", tools: ["recall", "remember", "recall_day", "forget"], deepThink: false, hint: "Personal memory query: use recall/recall_day/remember/forget. Confirm what was saved or forgotten." },
    document:          { specialist: "general",   engine: "auto",  strategy: "doc_rag",        tools: ["teacher"],                             deepThink: false, hint: "Document/book query: use the teacher tool to answer strictly from uploaded book passages with page citations." },
    translation:       { specialist: "writing",   engine: "auto",  strategy: "direct_translate", tools: [],                                    deepThink: false, hint: "Translation query: provide natural, accurate translation first, plus a brief pronunciation or tone note if helpful." },
    device:            { specialist: "general",   engine: "local_preferred", strategy: "native_action", tools: ["device_control", "open_app", "tv_control", "take_photo", "device_status"], deepThink: false, hint: "Device operation: execute the requested control tool directly and confirm truthfully. Never claim an action succeeded if the tool returned an error." },
    productivity:      { specialist: "general",   engine: "auto",  strategy: "tool_action",    tools: ["set_reminder", "set_timer", "add_task", "schedule", "calendar", "notes", "clipboard", "prepare_action", "jobs"], deepThink: false, hint: "Productivity action: use the matching tool. Sensitive actions (send/apply/delete) require explicit user approval." }
  };

  function classify(text, ctx = {}) {
    const raw = String(text || "").trim();
    const language = detectLanguage(raw);
    const fu = resolveFollowup(raw, ctx.history);
    const q = fu.followup ? fu.resolvedQuery : raw;
    const hasFiles = !!ctx.hasFiles;
    const hasImage = !!ctx.hasImage;
    const privacy = privacyCheck(raw, ctx);

    let category = "general_knowledge";
    let confidence = 0.6;

    if (!raw) {
      category = "general_knowledge";
      confidence = 0.5;
    } else if (R_DEVICE.test(raw)) {
      category = "device"; confidence = 0.92;
    } else if (R_MEMORY.test(raw)) {
      category = "memory"; confidence = 0.9;
    } else if (R_DOCUMENT.test(raw) || (hasFiles && /\b(summari|explain|read|what is in|analyze|find in)\b/i.test(raw))) {
      category = "document"; confidence = 0.88;
    } else if (R_PRODUCTIVITY.test(raw)) {
      category = "productivity"; confidence = 0.9;
    } else if (R_TRANSLATION.test(raw)) {
      category = "translation"; confidence = 0.92;
    } else if (R_PROGRAMMING.test(raw)) {
      category = "programming"; confidence = 0.9;
    } else if (R_MATH.test(raw) && !R_RESEARCH.test(raw)) {
      category = "math"; confidence = 0.88;
    } else if (R_RESEARCH.test(q)) {
      category = "web_research"; confidence = 0.86;
    } else if (R_CURRENT.test(q)) {
      category = "current_info"; confidence = 0.88;
    } else if (R_TECHNICAL.test(q)) {
      category = "technical"; confidence = 0.8;
    } else if (hasImage) {
      category = "general_knowledge"; confidence = 0.7;
    }

    // If follow-up references a person/company/thing with a factual question, check web if online
    if (fu.followup && category === "general_knowledge" && /\b(old|age|born|worth|ceo|price|latest|now|today|live|score|where is|when did|news)\b/i.test(q)) {
      category = "current_info";
      confidence = 0.82;
    }

    const meta = CATEGORY_META[category];
    const needsWeb = (category === "current_info" || category === "web_research") && privacy.allowed === "cloud";
    const needsDeepResearch = category === "web_research" && privacy.allowed === "cloud";

    return {
      category,
      confidence,
      specialist: meta.specialist,
      executionStrategy: meta.strategy,
      preferredEngine: privacy.allowed === "local" ? "local" : (privacy.allowed === "blocked" ? "blocked" : meta.engine),
      privacySensitive: privacy.sensitive,
      privacyDecision: privacy,
      needsWeb,
      needsDeepResearch,
      suggestedTools: meta.tools.slice(),
      deepThink: meta.deepThink || q.length > 260,
      language,
      lipsyncLang: lipsyncLangFor(q),
      followup: fu.followup,
      entity: fu.entity,
      resolvedQuery: q,
      contextSnippet: fu.contextSnippet,
      promptHint: meta.hint + (fu.followup && fu.entity ? ` Resolved follow-up reference: "${fu.entity}".` : "")
    };
  }

  /* ---------------- 5. Universal Web Research ---------------- */
  const NOISE_DOMAINS = /(?:youtube\.com|facebook\.com|instagram\.com|pinterest\.com|tiktok\.com)/i;

  function domainOf(url) {
    try { return new URL(url).hostname.replace(/^www\./i, ""); } catch (e) { return ""; }
  }

  function planResearch(query, category = "web_research") {
    const q = String(query || "").trim();
    if (!q) return [];
    if (category === "current_info") {
      return [q, `${q} latest news`];
    }
    if (/\b(vs\.?|versus|compare|comparison)\b/i.test(q)) {
      return [q, `${q} differences pros cons`, `${q} benchmark review latest`];
    }
    return [q, `${q} key facts details`, `${q} latest updates news`];
  }

  function compareSources(pages) {
    const valid = (pages || []).filter(p => p && p.url && (p.text || p.snippet));
    const domains = [...new Set(valid.map(p => domainOf(p.url)).filter(Boolean))];
    const numMap = new Map();
    for (const p of valid) {
      const txt = String(p.text || p.snippet || "");
      const nums = txt.match(/(?:[$₹€£]\s?[\d,]+(?:\.\d+)?|\b\d{1,3}(?:,\d{3})+(?:\.\d+)?|\b\d+(?:\.\d+)?%)/g) || [];
      for (const n of new Set(nums.slice(0, 12))) {
        if (!numMap.has(n)) numMap.set(n, new Set());
        numMap.get(n).add(p.n);
      }
    }
    const corroboratedFacts = [...numMap.entries()]
      .filter(([, set]) => set.size >= 2)
      .map(([value, set]) => ({ value, sources: [...set] }))
      .slice(0, 8);

    return {
      sourceCount: valid.length,
      domainCount: domains.length,
      domains,
      verifiedLevel: domains.length >= 2 ? "verified" : (valid.length >= 1 ? "partial" : "unverified"),
      corroboratedFacts
    };
  }

  /**
   * Executes multi-query web search, deduplicates, reads top pages,
   * compares sources, and recovers cleanly if a search provider fails.
   */
  async function universalSearch(query, deps = {}, opts = {}) {
    const q = String(query || "").trim();
    if (!q) return { ok: false, error: "Empty query", results: [], sources: [] };
    if (opts.online === false) return { ok: false, error: "Offline – cannot verify current information.", results: [], sources: [] };
    if (typeof deps.webSearch !== "function") return { ok: false, error: "No web search provider wired.", results: [], sources: [] };

    const category = opts.category || "web_research";
    const queries = (opts.queries && opts.queries.length ? opts.queries : planResearch(q, category)).slice(0, opts.maxQueries || 3);
    const seen = new Set();
    const collected = [];
    const summaries = [];
    const errors = [];

    for (const sq of queries) {
      try {
        const res = await deps.webSearch({ query: sq });
        if (res?.summary) summaries.push(String(res.summary));
        const items = (res && (res.sources || res.results)) || [];
        for (const it of items) {
          const url = it?.url || it?.uri || "";
          if (!url || !/^https?:\/\//i.test(url) || seen.has(url) || NOISE_DOMAINS.test(url)) continue;
          seen.add(url);
          collected.push({ title: it.title || domainOf(url) || url, url, snippet: it.snippet || "" });
        }
      } catch (e) {
        errors.push(String(e?.message || e));
      }
      if (category === "current_info" && collected.length >= 4 && summaries.length) break;
    }

    // Recovery attempt: simplified query if nothing came back
    if (!collected.length && !summaries.length) {
      const simplified = q.replace(/\b(please|can you|tell me|what is|who is|latest|current|about)\b/gi, "").trim();
      if (simplified && simplified.toLowerCase() !== q.toLowerCase()) {
        try {
          const r2 = await deps.webSearch({ query: simplified });
          if (r2?.summary) summaries.push(String(r2.summary));
          for (const it of ((r2 && (r2.sources || r2.results)) || [])) {
            const url = it?.url || it?.uri || "";
            if (url && /^https?:\/\//i.test(url) && !seen.has(url)) {
              seen.add(url);
              collected.push({ title: it.title || domainOf(url) || url, url, snippet: it.snippet || "" });
            }
          }
        } catch (e) {
          errors.push(String(e?.message || e));
        }
      }
    }

    if (!collected.length && !summaries.length) {
      return { ok: false, error: errors[0] || "Search returned no results.", results: [], sources: [], verification: compareSources([]) };
    }

    // Read actual webpages when requested or snippets are thin
    const maxPages = opts.readPages === false ? 0 : Math.min(opts.maxPages || 3, collected.length);
    let pages = collected.slice(0, 6).map((c, i) => ({ n: i + 1, ...c, text: c.snippet || "" }));

    if (maxPages > 0 && typeof deps.readPage === "function") {
      const targets = pages.slice(0, maxPages);
      const reads = await Promise.all(targets.map(async p => {
        try {
          const body = await deps.readPage(p.url);
          if (body && String(body).trim().length > 80) return { ...p, text: String(body).slice(0, 6000), read: true };
        } catch (e) {}
        return p;
      }));
      for (let i = 0; i < reads.length; i++) pages[i] = reads[i];
    }

    const verification = compareSources(pages);
    return {
      ok: true,
      query: q,
      queries,
      summary: summaries.join("\n\n").slice(0, 4000),
      sources: pages.map(p => ({ n: p.n, title: p.title, url: p.url, domain: domainOf(p.url), read: !!p.read, snippet: p.snippet })),
      pages,
      verification,
      degraded: errors.length > 0 && !summaries.length
    };
  }

  /* ---------------- 6. Visual Answer Helpers ---------------- */
  function escHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function renderBarChartSVG(title, labels, values, opts = {}) {
    if (!Array.isArray(labels) || !Array.isArray(values) || !labels.length || labels.length !== values.length) return "";
    const nums = values.map(Number);
    if (nums.some(n => !isFinite(n))) return "";
    const max = Math.max(...nums.map(Math.abs), 1);
    const W = opts.width || 320, rowH = 26, padTop = title ? 26 : 10, padBot = 10, labelW = 92, valW = 54;
    const barMaxW = W - labelW - valW - 14;
    const H = padTop + labels.length * rowH + padBot;
    const bars = labels.map((lbl, i) => {
      const y = padTop + i * rowH;
      const v = nums[i];
      const bw = Math.max(2, Math.round((Math.abs(v) / max) * barMaxW));
      const color = v < 0 ? "#f87171" : "#38bdf8";
      return `<text x="6" y="${y + 16}" fill="#dbeafe" font-size="11" font-family="system-ui,sans-serif">${escHtml(String(lbl).slice(0, 14))}</text>`
           + `<rect x="${labelW}" y="${y + 5}" width="${bw}" height="14" rx="4" fill="${color}" opacity="0.9"/>`
           + `<text x="${labelW + bw + 6}" y="${y + 16}" fill="#7dd3fc" font-size="11" font-family="system-ui,sans-serif">${escHtml(v)}</text>`;
    }).join("");
    const ttl = title ? `<text x="6" y="16" fill="#22d3ee" font-size="12" font-weight="700" font-family="system-ui,sans-serif">${escHtml(title)}</text>` : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;background:#04111d;border:1px solid #123049;border-radius:10px;display:block;margin:6px 0">${ttl}${bars}</svg>`;
  }

  /**
   * Extracts simple inline visual card descriptors from text / tool outputs.
   */
  function extractVisuals(text, meta = {}) {
    const visuals = [];
    const s = String(text || "");

    // Math calculation highlight
    if (meta.calcResult != null) {
      visuals.push({ type: "calc", expression: meta.expression || "", result: meta.calcResult });
    }

    // Location / Map link
    if (meta.lat != null && meta.lon != null) {
      visuals.push({
        type: "map",
        label: meta.address || `${meta.lat}, ${meta.lon}`,
        url: `https://maps.google.com/?q=${encodeURIComponent(meta.lat + "," + meta.lon)}`
      });
    }

    // Inline markdown table with 2 columns (label | number) -> auto bar chart
    const rows = [];
    for (const line of s.split("\n")) {
      const m = line.match(/^\s*\|\s*([^|:\-][^|]{0,24}?)\s*\|\s*([$₹€£]?\s*-?\d+(?:,\d{3})*(?:\.\d+)?%?)\s*\|\s*$/);
      if (m) {
        const val = parseFloat(m[2].replace(/[$₹€£,\s%]/g, ""));
        if (isFinite(val)) rows.push([m[1].trim(), val]);
      }
    }
    if (rows.length >= 2 && rows.length <= 10) {
      visuals.push({
        type: "chart",
        title: "Comparison",
        svg: renderBarChartSVG("Comparison", rows.map(r => r[0]), rows.map(r => r[1]))
      });
    }

    // Verified source comparison card
    if (meta.verification && meta.verification.sourceCount > 0) {
      visuals.push({
        type: "sources",
        level: meta.verification.verifiedLevel,
        sourceCount: meta.verification.sourceCount,
        domainCount: meta.verification.domainCount,
        corroboratedFacts: meta.verification.corroboratedFacts || []
      });
    }
    return visuals;
  }

  /* ---------------- 7. Bounded Execution Logger ---------------- */
  const MAX_LOGS = 100;
  let LOGS = [];

  function log(entry) {
    const rec = {
      at: Date.now(),
      category: entry.category || "unknown",
      followup: !!entry.followup,
      entity: entry.entity ? redact(entry.entity).slice(0, 60) : "",
      engine: entry.engine || "",
      privacy: entry.privacy || "standard",
      tools: Array.isArray(entry.tools) ? entry.tools.slice(0, 8) : [],
      ms: entry.ms != null ? Math.round(entry.ms) : null,
      ok: entry.ok !== false,
      error: entry.error ? redact(String(entry.error)).slice(0, 160) : ""
    };
    LOGS.push(rec);
    if (LOGS.length > MAX_LOGS) LOGS = LOGS.slice(-MAX_LOGS);
    return rec;
  }

  function getLogs(limit = 30) {
    return LOGS.slice(-Math.max(1, limit)).reverse();
  }

  function clearLogs() {
    LOGS = [];
  }

  return {
    VERSION,
    redact,
    isPrivacySensitive,
    privacyCheck,
    detectLanguage,
    lipsyncLangFor,
    extractEntity,
    resolveFollowup,
    classify,
    planResearch,
    compareSources,
    universalSearch,
    renderBarChartSVG,
    extractVisuals,
    log,
    getLogs,
    clearLogs,
    CATEGORIES: Object.keys(CATEGORY_META)
  };
});
