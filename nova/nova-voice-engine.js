/* ============================================================================
 * NOVA UNIFIED REAL-TIME VOICE & LIP-SYNC ENGINE v2.0.0 (nova-voice-engine.js)
 * Single coordinated engine unifying:
 *   1. Voice & Avatar State Machine
 *   2. Environment-Adaptive VAD + Background TV/Noise Rejection + Barge-In
 *   3. Atomic Coordinated Interruption (AI + Audio + Avatar cancelled together)
 *   4. Predictive Parallel TTS Prefetch Queue (generation-guarded)
 *   5. Intra-Sentence Multilingual Script Segmenter (natural mid-sentence switch)
 *   6. Audio-Clock Timed Phoneme/Viseme Lip-Sync Scheduler + RMS fallback
 *   7. Searchable Voice Transcript History (with optional secret redaction)
 *   8. Latency Profiler (p50/p95) + Automatic Bottleneck Identifier
 *   9. Voice Profile, Speaking Speed & Mic-Disconnect Recovery helpers
 *
 * Works in Browser (window.NovaVoice) and Node.js (module.exports) for tests.
 * Zero external dependencies. Preserves all existing Nova STT/TTS/Live engines.
 * ============================================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (typeof root !== "undefined") root.NovaVoice = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VERSION = "2.0.0";

  /* ---------------- 1. Voice & Avatar State Machine ---------------- */
  const STATES = Object.freeze({
    IDLE: "IDLE",
    LISTENING: "LISTENING",
    PROCESSING: "PROCESSING",
    SPEAKING: "SPEAKING",
    INTERRUPTED: "INTERRUPTED",
    RESEARCHING: "RESEARCHING",
    ERROR: "ERROR",
    OFFLINE: "OFFLINE"
  });

  const STATE_TO_UI = {
    IDLE: "idle",
    LISTENING: "listen",
    PROCESSING: "think",
    SPEAKING: "speak",
    INTERRUPTED: "interrupted",
    RESEARCHING: "think",
    ERROR: "idle",
    OFFLINE: "idle"
  };

  function createStateMachine(initial = STATES.IDLE) {
    let state = STATES[initial] || STATES.IDLE;
    let prev = state;
    let changedAt = Date.now();
    const listeners = new Set();

    return {
      get() { return state; },
      prev() { return prev; },
      uiState() { return STATE_TO_UI[state] || "idle"; },
      changedAt() { return changedAt; },
      set(next, meta = {}) {
        const key = String(next || "").toUpperCase();
        const norm = STATES[key] || STATES[Object.keys(STATE_TO_UI).find(k => STATE_TO_UI[k] === next)] || STATES.IDLE;
        if (norm === state && !meta.force) return state;
        prev = state;
        state = norm;
        changedAt = Date.now();
        for (const fn of listeners) {
          try { fn(state, prev, meta); } catch (e) {}
        }
        return state;
      },
      on(fn) {
        if (typeof fn === "function") listeners.add(fn);
        return () => listeners.delete(fn);
      }
    };
  }

  /* ---------------- 2. Latency Profiler (p50 / p95) + Bottleneck ---------------- */
  const TARGETS = Object.freeze({
    micActivation: 100,
    eosDetection: 450,
    stt: 600,
    aiFirstToken: 700,
    ttsFirstAudio: 600,
    totalFirstAudio: 1500,
    bargeIn: 200,
    lipSyncOffset: 50
  });

  const STAGE_HINTS = {
    micActivation: "Keep audio context warm or avoid re-creating MediaStream per turn.",
    eosDetection: "Lower VAD silence timeout (280–380 ms) or switch environment profile.",
    stt: "Use Groq Whisper / streaming STT instead of uploading full recorded WAVs.",
    aiFirstToken: "Prefer a lower-latency model or skip web search for general questions.",
    ttsFirstAudio: "Enable parallel TTS prefetch or switch to native/streaming TTS.",
    totalFirstAudio: "Use Gemini Live full-duplex path or shorten the first sentence.",
    bargeIn: "Ensure atomic interrupt cancels AI, audio, and avatar together.",
    lipSyncOffset: "Use audio-clock viseme scheduling instead of character-length timers."
  };

  function percentile(arr, p) {
    if (!arr.length) return null;
    const s = arr.slice().sort((a, b) => a - b);
    const idx = Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1));
    return Math.round(s[idx] * 10) / 10;
  }

  function createLatencyTracker(maxSamples = 80) {
    const store = new Map();
    const active = new Map();

    return {
      mark(stage, ts = Date.now()) { active.set(stage, ts); },
      record(stage, ms) {
        const v = Number(ms);
        if (!isFinite(v) || v < 0) return;
        if (!store.has(stage)) store.set(stage, []);
        const a = store.get(stage);
        a.push(v);
        if (a.length > maxSamples) a.shift();
      },
      end(stage, ts = Date.now()) {
        const t0 = active.get(stage);
        if (t0 == null) return null;
        active.delete(stage);
        const ms = Math.max(0, ts - t0);
        this.record(stage, ms);
        return ms;
      },
      stats(stage) {
        const a = store.get(stage) || [];
        return {
          count: a.length,
          last: a.length ? Math.round(a[a.length - 1] * 10) / 10 : null,
          p50: percentile(a, 50),
          p95: percentile(a, 95),
          target: TARGETS[stage] ?? null
        };
      },
      report() {
        const out = {};
        const keys = new Set([...Object.keys(TARGETS), ...store.keys()]);
        for (const k of keys) out[k] = this.stats(k);
        return out;
      },
      diagnoseBottleneck() {
        const rep = this.report();
        let worst = null;
        for (const [stage, st] of Object.entries(rep)) {
          if (stage === "totalFirstAudio" || !st.count || st.p95 == null || !st.target) continue;
          const ratio = st.p95 / st.target;
          if (!worst || ratio > worst.ratio) {
            worst = { stage, p50: st.p50, p95: st.p95, target: st.target, ratio: Math.round(ratio * 100) / 100, hint: STAGE_HINTS[stage] || "" };
          }
        }
        return worst;
      },
      reset() { store.clear(); active.clear(); }
    };
  }

  /* ---------------- 3. Environment-Adaptive VAD + TV/Noise Rejection ---------------- */
  const ENV_PROFILES = Object.freeze({
    quiet:  { nfMult: 2.2, minTh: 0.014, maxTh: 0.045, bargeRms: 0.05 },
    normal: { nfMult: 2.6, minTh: 0.018, maxTh: 0.060, bargeRms: 0.065 },
    noisy:  { nfMult: 3.4, minTh: 0.028, maxTh: 0.085, bargeRms: 0.095 }
  });

  const STYLE_EOS = Object.freeze({ fast: 280, normal: 380, deliberate: 620 });

  /**
   * Computes zero-crossing rate (ZCR) for a Float32 audio frame.
   * Human speech typically sits ~0.04–0.28; broadband hiss/TV static is often higher,
   * while low-frequency thumps/bumps sit near ~0.00–0.02.
   */
  function frameZCR(samples) {
    if (!samples || samples.length < 2) return 0.1;
    let zc = 0;
    for (let i = 1; i < samples.length; i++) {
      if ((samples[i] >= 0) !== (samples[i - 1] >= 0)) zc++;
    }
    return zc / (samples.length - 1);
  }

  function createVAD(opts = {}) {
    let env = ENV_PROFILES[opts.env] ? opts.env : "normal";
    let style = STYLE_EOS[opts.style] ? opts.style : "normal";
    let eosMs = Math.max(250, Math.min(1500, +opts.eosMs || STYLE_EOS[style]));
    const minSpeechMs = Math.max(120, +opts.minSpeechMs || 240);
    const maxSpeechMs = Math.max(5000, +opts.maxSpeechMs || 25000);
    const noSpeechMs = Math.max(3000, +opts.noSpeechMs || 8000);
    let bargeInRms = +opts.bargeInRms || ENV_PROFILES[env].bargeRms;
    const bargeInFrames = Math.max(2, +opts.bargeInFrames || 2);
    const onsetFrames = Math.max(1, +opts.onsetFrames || 2);
    const tvReject = opts.tvReject !== false;

    let nf = 0.008;
    let calibrated = false;
    let hot = 0;
    let bargeHot = 0;
    let voiced = false;
    let t0 = 0;
    let firstVoice = 0;
    let lastVoice = 0;

    return {
      setProfile({ env: nextEnv, style: nextStyle, eosMs: nextEos } = {}) {
        if (nextEnv && ENV_PROFILES[nextEnv]) { env = nextEnv; bargeInRms = ENV_PROFILES[env].bargeRms; }
        if (nextStyle && STYLE_EOS[nextStyle]) { style = nextStyle; eosMs = STYLE_EOS[style]; }
        if (nextEos != null && isFinite(+nextEos)) eosMs = Math.max(250, Math.min(1500, +nextEos));
      },
      getProfile() { return { env, style, eosMs, bargeInRms, noiseFloor: nf }; },
      reset(now = Date.now()) {
        hot = 0; bargeHot = 0; voiced = false; t0 = now; firstVoice = 0; lastVoice = 0;
      },
      process(rms, now = Date.now(), isSpeaking = false, samples = null) {
        if (!t0) t0 = now;
        const prof = ENV_PROFILES[env];
        const zcr = samples ? frameZCR(samples) : null;
        // Reject obvious non-speech impulse/static frames when samples are provided
        const speechLike = !tvReject || zcr == null || (zcr >= 0.015 && zcr <= 0.42);

        if (isSpeaking) {
          bargeHot = (rms > bargeInRms && speechLike) ? bargeHot + 1 : 0;
          if (bargeHot >= bargeInFrames) {
            bargeHot = 0; voiced = true; firstVoice = now; lastVoice = now;
            return { event: "barge_in", voiced: true, rms, zcr, threshold: bargeInRms, noiseFloor: nf };
          }
          return { event: "none", voiced: false, rms, zcr, threshold: bargeInRms, noiseFloor: nf };
        }
        bargeHot = 0;

        if (!calibrated && now - t0 < 200) {
          nf = Math.max(0.004, nf * 0.6 + Math.min(rms, 0.05) * 0.4);
          return { event: "calibrating", voiced: false, rms, zcr, threshold: nf * prof.nfMult, noiseFloor: nf };
        }
        calibrated = true;

        if (!voiced && rms < 0.055) nf = nf * 0.96 + rms * 0.04;
        const th = Math.min(prof.maxTh, Math.max(prof.minTh, nf * prof.nfMult));
        hot = (rms > th && speechLike) ? hot + 1 : 0;

        if (!voiced && hot >= onsetFrames) {
          voiced = true; firstVoice = now; lastVoice = now;
          return { event: "speech_start", voiced: true, rms, zcr, threshold: th, noiseFloor: nf };
        }

        if (voiced) {
          if (rms > th && speechLike) lastVoice = now;
          const silenceDur = now - lastVoice;
          const speechDur = now - firstVoice;
          if ((silenceDur >= eosMs && speechDur >= minSpeechMs) || speechDur >= maxSpeechMs) {
            const ev = { event: "speech_end", voiced: true, speechMs: speechDur, eosMs: silenceDur, rms, zcr, threshold: th, noiseFloor: nf };
            this.reset(now);
            return ev;
          }
          return { event: "speaking", voiced: true, rms, zcr, threshold: th, noiseFloor: nf };
        }

        if (now - t0 >= noSpeechMs) {
          this.reset(now);
          return { event: "timeout", voiced: false, rms, zcr, threshold: th, noiseFloor: nf };
        }
        return { event: "idle", voiced: false, rms, zcr, threshold: th, noiseFloor: nf };
      },
      getNoiseFloor() { return nf; },
      isVoiced() { return voiced; }
    };
  }

  /* ---------------- 4. Atomic Coordinated Interruption ---------------- */
  /**
   * Cancels AI generation, audio playback, TTS prefetch queue, and avatar animation together.
   */
  function createBargeInController(hooks = {}) {
    let gen = 0;
    return {
      generation() { return gen; },
      interrupt(reason = "barge_in") {
        const t0 = Date.now();
        gen++;
        const steps = [];
        const call = (name, fn) => {
          if (typeof fn !== "function") return;
          try { fn(reason, gen); steps.push(name); } catch (e) {}
        };
        call("ai", hooks.cancelAI);
        call("prefetch", hooks.cancelPrefetch);
        call("audio", hooks.stopAudio);
        call("avatar", hooks.stopAvatar);
        call("state", hooks.onInterrupt);
        const ms = Date.now() - t0;
        return { gen, reason, steps, ms };
      }
    };
  }

  /* ---------------- 5. Predictive Parallel TTS Prefetch Queue ---------------- */
  /**
   * Synthesizes upcoming sentence segments in parallel while the current sentence plays.
   * Any cancel() / generation mismatch immediately discards stale audio.
   */
  function createTTSPrefetcher(synthFn) {
    let gen = 0;
    const inflight = [];

    return {
      generation() { return gen; },
      enqueue(text, meta = {}) {
        const myGen = gen;
        const job = {
          text,
          meta,
          gen: myGen,
          promise: Promise.resolve().then(() => {
            if (myGen !== gen) return null;
            return synthFn(text, meta, () => myGen === gen);
          }).then(res => (myGen === gen ? res : null))
            .catch(() => null)
        };
        inflight.push(job);
        return job;
      },
      async next() {
        const job = inflight.shift();
        if (!job || job.gen !== gen) return null;
        return await job.promise;
      },
      pending() { return inflight.length; },
      cancel() {
        gen++;
        inflight.length = 0;
        return gen;
      }
    };
  }

  /* ---------------- 6. Intra-Sentence Multilingual Segmenter ---------------- */
  /**
   * Splits mixed-language sentences into contiguous script segments so TTS voice
   * and TalkingHead lip-sync language can switch naturally mid-sentence.
   */
  function splitMultilingualSegments(text) {
    const s = String(text || "").trim();
    if (!s) return [];
    const tokens = s.split(/(\s+)/);
    const segs = [];
    const langOf = tok => {
      if (/[\u0980-\u09FF]/.test(tok)) return /[ৰৱ]/.test(tok) ? "as" : "bn";
      if (/[\u0900-\u097F]/.test(tok)) return "hi";
      if (/[A-Za-z]/.test(tok)) return "en";
      return null;
    };
    let curLang = null;
    let curText = "";
    for (const tok of tokens) {
      if (!tok) continue;
      const l = langOf(tok);
      if (l && curLang && l !== curLang && curText.trim()) {
        segs.push({ lang: curLang, text: curText.trim() });
        curText = tok;
        curLang = l;
      } else {
        curText += tok;
        if (l) curLang = l;
      }
    }
    if (curText.trim()) segs.push({ lang: curLang || "en", text: curText.trim() });
    return segs;
  }

  /* ---------------- 7. Timed Phoneme/Viseme Scheduler + RMS Smoother ---------------- */
  const PHONEME_TO_VISEME = {
    p: "PP", b: "PP", m: "PP", mb: "PP",
    f: "FF", v: "FF", ph: "FF",
    th: "TH", dh: "TH",
    t: "DD", d: "DD", n: "nn", l: "nn",
    k: "kk", g: "kk", ng: "kk",
    s: "SS", z: "SS", c: "SS",
    ch: "CH", j: "CH", sh: "CH", zh: "CH",
    r: "RR",
    a: "aa", aa: "aa", ah: "aa",
    e: "E", eh: "E", ae: "E",
    i: "I", ih: "I", ee: "I", y: "I",
    o: "O", oh: "O", aw: "O",
    u: "U", oo: "U", w: "U"
  };

  function phonemeToViseme(p) {
    const k = String(p || "").toLowerCase().trim();
    return PHONEME_TO_VISEME[k] || PHONEME_TO_VISEME[k[0]] || "sil";
  }

  function visemesFromText(text, durationMs) {
    const clean = String(text || "").toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
    if (!clean) return [];
    const tokens = [];
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (ch === " ") { tokens.push("sil"); continue; }
      const di = clean.slice(i, i + 2);
      if (PHONEME_TO_VISEME[di]) { tokens.push(PHONEME_TO_VISEME[di]); i++; continue; }
      tokens.push(PHONEME_TO_VISEME[ch] || "aa");
    }
    const step = Math.max(30, Math.round((+durationMs || tokens.length * 60) / Math.max(1, tokens.length)));
    return tokens.map((viseme, i) => ({ viseme, atMs: i * step, durMs: step }));
  }

  function createVisemeScheduler() {
    let seq = [];
    return {
      load(items) {
        seq = Array.isArray(items) ? items.slice().sort((a, b) => a.atMs - b.atMs) : [];
      },
      at(currentTimeMs) {
        if (!seq.length) return "sil";
        let lo = 0, hi = seq.length - 1, hit = null;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (seq[mid].atMs <= currentTimeMs) { hit = seq[mid]; lo = mid + 1; }
          else hi = mid - 1;
        }
        if (!hit) return "sil";
        return (currentTimeMs <= hit.atMs + (hit.durMs || 80)) ? hit.viseme : "sil";
      },
      stop() { seq = []; return "sil"; },
      length() { return seq.length; }
    };
  }

  function createMouthSmoother(attack = 0.55, release = 0.25) {
    let val = 0;
    return {
      update(rms) {
        const target = Math.max(0, Math.min(1, rms * 8));
        const rate = target > val ? attack : release;
        val += (target - val) * rate;
        const viseme = val < 0.08 ? "sil" : val < 0.28 ? "E" : val < 0.55 ? "O" : "aa";
        return { openness: Math.round(val * 1000) / 1000, viseme };
      },
      reset() { val = 0; return { openness: 0, viseme: "sil" }; },
      value() { return val; }
    };
  }

  /* ---------------- 8. Searchable Voice Transcript History ---------------- */
  const MAX_TRANSCRIPTS = 200;
  let TRANSCRIPTS = [];

  function recordTranscript({ role = "user", text = "", lang = "en", speaker = "", latencyMs = null, redactFn = null } = {}) {
    const clean = typeof redactFn === "function" ? redactFn(String(text || "")) : String(text || "");
    if (!clean.trim()) return null;
    const rec = {
      id: "vt_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 5),
      at: Date.now(),
      role: role === "assistant" ? "assistant" : "user",
      text: clean.trim().slice(0, 2000),
      lang,
      speaker: speaker || (role === "assistant" ? "Nova" : "User"),
      latencyMs: latencyMs != null ? Math.round(latencyMs) : null
    };
    TRANSCRIPTS.push(rec);
    if (TRANSCRIPTS.length > MAX_TRANSCRIPTS) TRANSCRIPTS = TRANSCRIPTS.slice(-MAX_TRANSCRIPTS);
    return rec;
  }

  function searchTranscripts(query = "", limit = 30) {
    const q = String(query || "").toLowerCase().trim();
    const list = q ? TRANSCRIPTS.filter(t => t.text.toLowerCase().includes(q) || t.speaker.toLowerCase().includes(q) || t.lang.toLowerCase().includes(q)) : TRANSCRIPTS;
    return list.slice(-Math.max(1, limit)).reverse();
  }

  function clearTranscripts() { TRANSCRIPTS = []; }

  /* ---------------- 9. Shared Default Instances ---------------- */
  const fsm = createStateMachine(STATES.IDLE);
  const latency = createLatencyTracker(80);
  const mouth = createMouthSmoother();
  const visemes = createVisemeScheduler();
  const profile = { env: "normal", style: "normal", rate: 1.0, wakeWord: "Hey Nova", tvReject: true, consentSpeakerId: false };

  return {
    VERSION,
    STATES,
    TARGETS,
    ENV_PROFILES,
    STYLE_EOS,
    frameZCR,
    createStateMachine,
    createLatencyTracker,
    createVAD,
    createBargeInController,
    createTTSPrefetcher,
    splitMultilingualSegments,
    phonemeToViseme,
    visemesFromText,
    createVisemeScheduler,
    createMouthSmoother,
    recordTranscript,
    searchTranscripts,
    clearTranscripts,
    fsm,
    latency,
    mouth,
    visemes,
    profile
  };
});
