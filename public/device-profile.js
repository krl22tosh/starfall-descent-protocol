/* STARFALL 12.29.0 — device graphics profiles (Karl: "Can we make use of
   the Nvidia Shields graphics card", projector stays lean).

   The TV page runs on very different hardware: an NVIDIA Shield (Tegra,
   1080p, GPU to spare) and a HY300 Pro projector (720p, ~1 GB RAM). One
   default cannot serve both — 12.28.0 rightly made the TV app lean, which
   also held the Shield back. This module classifies the device once and
   hands each renderer its profile defaults:

     high    Shield-class: HIGH quality, DETAIL diorama (3D overlay) on,
             native-DPR caps — the only tier the overlay may run on
     lean    projector / unknown TV app: MEDIUM, DETAIL flat, gated layers
     browser desktop/laptop browser: HIGH, DETAIL flat (12.29.0 Phase 1:
             the overlay is Shield/HIGH-only; flat is the crisp diorama)

   Profiles only set DEFAULTS. A stored user choice (graphics quality,
   2D/3D toggle) always wins. */
(() => {
  'use strict';

  const SHIELD_RE = /shield|foster|darcy|\bsif\b|tegra|nvidia/i;

  function classify(info) {
    const i = info || {};
    const hay = [i.model, i.manufacturer, i.device, i.hardware, i.board,
      i.userAgent, i.glRenderer].filter(Boolean).join(' ');
    // 12.36.0: a desktop browser with an NVIDIA GPU is not a Shield.
    // The Shield regex used to run before the browser check, so any
    // NVIDIA desktop got the Shield diorama profile. Native TV app
    // first: only it can be Shield-class.
    if (!i.native) return { tier: 'browser', label: 'BROWSER', reason: 'not the TV app' };
    if (SHIELD_RE.test(hay)) {
      return { tier: 'high', label: 'SHIELD · HIGH-END', reason: 'Shield/Tegra detected' };
    }
    // Unknown TV box: only trust it with the high profile on clear headroom.
    const totalMemMb = Number(i.totalMemMb) || 0;
    const memoryClassMb = Number(i.memoryClassMb) || 0;
    const cores = Number(i.hardwareConcurrency) || 0;
    if (totalMemMb >= 2560 && cores >= 4) {
      return { tier: 'high', label: 'TV · HIGH-END', reason: `${Math.round(totalMemMb / 1024)} GB RAM, ${cores} cores` };
    }
    if (memoryClassMb >= 384 && cores >= 8) {
      return { tier: 'high', label: 'TV · HIGH-END', reason: `memory class ${memoryClassMb} MB, ${cores} cores` };
    }
    return { tier: 'lean', label: 'TV · LEAN', reason: 'unknown/modest TV hardware' };
  }

  const DEFAULTS = {
    // q: starting quality level (0 LOW, 1 MEDIUM, 2 HIGH); mode: 2D/3D
    // overlay default; dpr caps for the two WebGL layers (the 3D overlay's
    // old 1.5 cap upscaled on the Shield and read as blur; spacefx gets a
    // smaller raise — its fragment shader pays per pixel).
    high:    { q: 2, mode: 'diorama', d3DprCap: 2,   spacefxDprCap: 1.5, stageOpacity3d: '.62' },
    lean:    { q: 1, mode: 'flat',    d3DprCap: 1.5, spacefxDprCap: 1,   stageOpacity3d: '.42' },
    browser: { q: 2, mode: 'flat',    d3DprCap: 1.5, spacefxDprCap: 1,   stageOpacity3d: '.42' }
  };
  const defaultsFor = tier => DEFAULTS[tier] || DEFAULTS.lean;

  /* Stored user choice beats profile default, always. */
  function resolveQuality(prefGfx, tier, reducedMotion) {
    if (prefGfx === 'low') return 0;
    if (prefGfx === 'medium') return 1;
    if (prefGfx === 'high') return 2;
    return reducedMotion ? 1 : defaultsFor(tier).q; // auto
  }
  /* DETAIL mode: 'diorama' (3D overlay, Shield/HIGH only) vs 'flat'
     (crisp 2D). Migrates the pre-12.29 '3d'/'2d' stored values. */
  function resolveMode(savedMode, tier) {
    if (savedMode === 'diorama' || savedMode === '3d') return 'diorama';
    if (savedMode === 'flat' || savedMode === '2d') return 'flat';
    return defaultsFor(tier).mode;
  }

  function glRenderer() {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return '';
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return name;
    } catch (_) { return ''; }
  }

  let cached = null;
  function detect() {
    if (cached) return cached;
    const info = { native: false, userAgent: '', hardwareConcurrency: 0 };
    try {
      info.userAgent = navigator.userAgent || '';
      info.hardwareConcurrency = navigator.hardwareConcurrency || 0;
      if (navigator.deviceMemory) info.totalMemMb = navigator.deviceMemory * 1024;
    } catch (_) {}
    try {
      if (typeof window !== 'undefined' && window.StarfallNative) {
        info.native = true;
        if (typeof window.StarfallNative.deviceInfo === 'function') {
          const raw = window.StarfallNative.deviceInfo();
          const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
          if (parsed && typeof parsed === 'object') Object.assign(info, parsed, { native: true });
        }
      }
    } catch (_) {}
    if (!SHIELD_RE.test([info.model, info.manufacturer, info.device, info.hardware, info.userAgent].join(' '))) {
      info.glRenderer = glRenderer(); // Tegra string is the last-resort tell
    }
    const c = classify(info);
    cached = { ...c, info, defaults: defaultsFor(c.tier) };
    return cached;
  }

  const api = { classify, defaultsFor, resolveQuality, resolveMode, detect, SHIELD_RE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SFDeviceProfile = api;
})();
