/* ============================================================================
 * NOVA CHARACTER ANIMATION & AVATAR DIRECTOR (nova-avatar-director.js)
 * Works in Browser (window.NovaAvatar) and Node.js (module.exports) for tests.
 * Zero external dependencies. Integrates with TalkingHead + Avatar Manager.
 * ============================================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (typeof root !== "undefined") root.NovaAvatar = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VERSION = "1.0.0";

  /* ---------------- 1. Conversational Emotion Engine ---------------- */
  const EMOTION_MAP = {
    happy:      { mood: "happy",   emoji: "smile",      headMove: 0.65, eyeContact: 0.85, label: "Happy" },
    excited:    { mood: "happy",   emoji: "grin",       headMove: 0.85, eyeContact: 0.90, label: "Excited" },
    curious:    { mood: "neutral", emoji: "think",      headMove: 0.55, eyeContact: 0.92, label: "Curious" },
    confused:   { mood: "neutral", emoji: "eyeroll",    headMove: 0.45, eyeContact: 0.70, label: "Confused" },
    concerned:  { mood: "sad",     emoji: "sad",        headMove: 0.40, eyeContact: 0.90, label: "Concerned" },
    empathetic: { mood: "love",    emoji: "adore",      headMove: 0.45, eyeContact: 0.95, label: "Empathetic" },
    surprised:  { mood: "neutral", emoji: "shock",      headMove: 0.75, eyeContact: 0.88, label: "Surprised" },
    proud:      { mood: "happy",   emoji: "starstruck", headMove: 0.70, eyeContact: 0.88, label: "Proud" },
    calm:       { mood: "neutral", emoji: "neutral",    headMove: 0.35, eyeContact: 0.78, label: "Calm" },
    playful:    { mood: "happy",   emoji: "wink",       headMove: 0.75, eyeContact: 0.90, label: "Playful" },
    angry:      { mood: "angry",   emoji: "angry",      headMove: 0.60, eyeContact: 0.88, label: "Frustrated" },
    neutral:    { mood: "neutral", emoji: "neutral",    headMove: 0.45, eyeContact: 0.75, label: "Neutral" }
  };

  const EMOTION_RULES = [
    ["empathetic", /\b(i understand|i hear you|that must be hard|take care|don'?t worry|i'?m here for you|here with you|feel better|rest well|chinta mat|pareshan mat|mushkil)\b/i],
    ["concerned",  /\b(sorry|unfortunately|warning|caution|risk|danger|careful|problem|failed|error|issue|bad news|sadly|lost|missed|maaf|khatra|galti)\b/i],
    ["surprised",  /\b(wow|whoa|oh!|amazing|incredible|unbelievable|unexpected|suddenly|shocking|really\?!|seriously\?!|arre wah|kamaal)\b/i],
    ["excited",    /\b(awesome|fantastic|congratulations|congrats|hooray|brilliant|can'?t wait|yay|super excited|badhai|zabardast)\b/i],
    ["proud",      /\b(well done|great job|you did it|succeeded|completed|achieved|passed|verified|accomplished|shabash)\b/i],
    ["confused",   /\b(not sure|unclear|confusing|ambiguous|hmm|wait a second|could you clarify|which one|contradict|disagree|samajh nahi)\b/i],
    ["curious",    /\b(interesting|wonder|let'?s check|let'?s find out|did you know|what if|tell me more|good question|curious)\b|\?$/i],
    ["playful",    /\b(haha|hehe|joke|funny|tease|wink|kidding|just joking|mazaak|hasi)\b/i],
    ["angry",      /\b(unacceptable|furious|annoying|blocked|refused|attack|phishing|scam|fraud)\b/i],
    ["happy",      /\b(happy|glad|great|good morning|good afternoon|good evening|welcome|pleasure|lovely|nice|thanks|thank you|cheers|khush|shukriya)\b/i],
    ["calm",       /\b(calm|relax|breathe|peaceful|quiet|steady|take your time|no rush|shaant)\b/i]
  ];

  function analyzeEmotion(text) {
    const s = String(text || "").trim();
    if (!s) return { emotion: "neutral", intensity: 0.3, ...EMOTION_MAP.neutral };
    for (const [emo, re] of EMOTION_RULES) {
      if (re.test(s)) {
        const exclam = (s.match(/!/g) || []).length;
        const intensity = Math.min(1, 0.6 + exclam * 0.15);
        return { emotion: emo, intensity, ...EMOTION_MAP[emo] };
      }
    }
    return { emotion: "neutral", intensity: 0.4, ...EMOTION_MAP.neutral };
  }

  /* ---------------- 2. Semantic Gesture Selection ---------------- */
  const GESTURE_RULES = [
    ["namaste",  /\b(namaste|namaskar|pranam|vanakkam|assalam|নমস্কাৰ|नमस्ते)\b/i],
    ["wave",     /\b(hello|hi\b|hey\b|good morning|good afternoon|good evening|welcome|goodbye|bye|see you)\b/i],
    ["thumbsup", /\b(great job|well done|approved|perfect|awesome|congratulations|done!|all set|success)\b/i],
    ["ok",       /\b(yes|sure|of course|correct|exactly|understood|got it|okay|confirmed)\b/i],
    ["shrug",    /\b(maybe|not sure|depends|unclear|unfortunately|cannot|can'?t|no data|unavailable|don'?t know)\b/i],
    ["handup",   /\b(wait|stop|warning|important|careful|attention|note that|remember|caution)\b/i],
    ["side",     /\b(compare|versus|vs\.?|on one hand|on the other|option|difference|either|alternatively)\b/i],
    ["index",    /\b(first|second|third|step|because|here is|here are|let me explain|reason|for example|tip)\b/i]
  ];

  function selectGesture(text, emotion = "") {
    const s = String(text || "");
    for (const [gesture, re] of GESTURE_RULES) {
      if (re.test(s)) return { gesture, duration: gesture === "wave" || gesture === "namaste" ? 2.4 : 2.0, mirror: false };
    }
    if (emotion === "confused" || emotion === "concerned") return { gesture: "shrug", duration: 2.0, mirror: false };
    if (emotion === "excited" || emotion === "proud") return { gesture: "thumbsup", duration: 2.0, mirror: false };
    return null;
  }

  /* ---------------- 3. Separate Animation Controls per State ---------------- */
  const DEFAULT_STATE_ANIMS = {
    listening: { eyeContact: 0.92, headMove: 0.45, blink: true,  nod: true,  mouthMove: false, fps: 20 },
    thinking:  { eyeContact: 0.35, headMove: 0.25, blink: true,  nod: false, mouthMove: false, fps: 18, expression: "think" },
    speaking:  { eyeContact: 0.90, headMove: 0.72, blink: true,  nod: true,  mouthMove: true,  fps: 30, gestures: true },
    reacting:  { eyeContact: 0.95, headMove: 0.80, blink: true,  nod: false, mouthMove: false, fps: 30, expression: "shock" },
    idle:      { eyeContact: 0.65, headMove: 0.30, blink: true,  nod: false, mouthMove: false, fps: 12 }
  };

  /* ---------------- 4. Battery-Saving Idle Animation Optimizer ---------------- */
  function computeTargetFPS({ state = "idle", hidden = false, batteryLevel = 1, charging = true, idleMs = 0, saver = false } = {}) {
    if (hidden) return 0;
    const st = String(state || "idle").toLowerCase();
    const base = (DEFAULT_STATE_ANIMS[st] || DEFAULT_STATE_ANIMS.idle).fps;
    if (st === "speaking" || st === "reacting") return saver ? Math.min(base, 24) : base;
    if (saver) return Math.min(base, 12);
    if (!charging && batteryLevel < 0.20) return Math.min(base, 10);
    if (st === "idle" && idleMs > 60000) return 8;
    return base;
  }

  /* ---------------- 5. Real Binary GLB Inspector & Budget Check ---------------- */
  /**
   * Inspects a binary glTF (.glb) ArrayBuffer without external dependencies.
   * Reports file size, meshes, materials, textures, skins/bones, morph targets (for lip-sync!),
   * estimated triangles, and mobile WebGL optimization recommendations.
   */
  function inspectGlb(arrayBuffer, opts = {}) {
    const maxBytes = opts.maxBytes || 15 * 1024 * 1024; // 15 MB mobile guideline
    const maxTris = opts.maxTriangles || 100000;
    if (!arrayBuffer || arrayBuffer.byteLength < 12) {
      return { ok: false, error: "File is too small to be a valid .glb." };
    }
    const dv = new DataView(arrayBuffer);
    const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
    if (magic !== "glTF") return { ok: false, error: "Invalid .glb header (expected 'glTF')." };
    const version = dv.getUint32(4, true);
    const totalBytes = dv.getUint32(8, true);

    let json = null;
    if (arrayBuffer.byteLength >= 20) {
      const chunkLen = dv.getUint32(12, true);
      const chunkType = dv.getUint32(16, true);
      if (chunkType === 0x4E4F534A && 20 + chunkLen <= arrayBuffer.byteLength) {
        try {
          const bytes = new Uint8Array(arrayBuffer, 20, chunkLen);
          const txt = typeof TextDecoder !== "undefined"
            ? new TextDecoder("utf-8").decode(bytes)
            : Buffer.from(bytes).toString("utf8");
          json = JSON.parse(txt);
        } catch (e) {}
      }
    }

    const meshes = json?.meshes || [];
    const materials = json?.materials || [];
    const textures = json?.textures || [];
    const images = json?.images || [];
    const skins = json?.skins || [];
    const accessors = json?.accessors || [];

    let morphTargets = 0;
    let estTriangles = 0;
    for (const m of meshes) {
      for (const p of m.primitives || []) {
        if (Array.isArray(p.targets)) morphTargets = Math.max(morphTargets, p.targets.length);
        if (p.indices != null && accessors[p.indices]?.count) {
          estTriangles += Math.round(accessors[p.indices].count / 3);
        } else if (p.attributes?.POSITION != null && accessors[p.attributes.POSITION]?.count) {
          estTriangles += Math.round(accessors[p.attributes.POSITION].count / 3);
        }
      }
    }

    const warnings = [];
    if (arrayBuffer.byteLength > maxBytes) warnings.push(`Large file (${Math.round(arrayBuffer.byteLength / 1048576 * 10) / 10} MB > ${Math.round(maxBytes / 1048576)} MB) – compress textures or use Draco/meshopt.`);
    if (estTriangles > maxTris) warnings.push(`High polygon count (~${estTriangles.toLocaleString()} tris > ${maxTris.toLocaleString()}) – may drain battery on mobile.`);
    if (morphTargets < 10) warnings.push(`Only ${morphTargets} facial morph targets detected – lip-sync/expressions may be limited (ARKit/viseme models typically have 15–52+).`);
    if (!skins.length) warnings.push("No skeleton/skin found – head & body gestures may not animate.");

    return {
      ok: true,
      version,
      bytes: arrayBuffer.byteLength,
      declaredBytes: totalBytes,
      sizeMB: Math.round(arrayBuffer.byteLength / 1048576 * 100) / 100,
      meshes: meshes.length,
      materials: materials.length,
      textures: textures.length,
      images: images.length,
      skins: skins.length,
      morphTargets,
      estTriangles,
      warnings,
      mobileReady: warnings.length === 0
    };
  }

  /* ---------------- 6. Avatar Profiles & Complete Appearance Presets ---------------- */
  function createPresetStore(initial = {}) {
    const profiles = { ...(initial.profiles || {}) };
    const presets = Array.isArray(initial.presets) ? initial.presets.slice() : [];
    return {
      setProfile(avatarId, prof) {
        if (!avatarId) return null;
        profiles[avatarId] = { ...(profiles[avatarId] || {}), ...prof, avatarId, updated: Date.now() };
        return profiles[avatarId];
      },
      getProfile(avatarId) { return profiles[avatarId] || null; },
      allProfiles() { return { ...profiles }; },
      savePreset(preset) {
        const id = preset.id || ("ap_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 5));
        const rec = {
          id,
          name: String(preset.name || "Appearance Preset").trim().slice(0, 48),
          face: preset.face || "avaturn",
          outfit: preset.outfit || "",
          outfitSpec: preset.outfitSpec || null,
          hair: preset.hair || "black",
          frame: preset.frame || "knees",
          voice: preset.voice || "",
          mode: preset.mode || "",
          created: Date.now()
        };
        const idx = presets.findIndex(p => p.id === id);
        if (idx >= 0) presets[idx] = rec; else presets.push(rec);
        return rec;
      },
      listPresets() { return presets.slice(); },
      deletePreset(id) {
        const n = presets.length;
        for (let i = presets.length - 1; i >= 0; i--) if (presets[i].id === id) presets.splice(i, 1);
        return presets.length < n;
      },
      exportData() { return { profiles: { ...profiles }, presets: presets.slice() }; }
    };
  }

  return {
    VERSION,
    EMOTION_MAP,
    DEFAULT_STATE_ANIMS,
    analyzeEmotion,
    selectGesture,
    computeTargetFPS,
    inspectGlb,
    createPresetStore
  };
});
