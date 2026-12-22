/* STARFALL sound engine — everything is synthesized with WebAudio (no asset files).
   SFX.unlock() must run from a user gesture (remote OK button / tap). Music adapts to SFX.setMood(). */
(function (root) {
  const SFX = { ctx: null, vol: .8, music: true, sfx: true, mood: 'calm', ready: false };
  let master, sfxBus, musBus, revSend, noiseBuf, comp, tickTimer = null, nextT = 0, step = 0, chordIdx = 0, chordEnd = 0, layerG = {};
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
  const rnd = (a, b) => a + Math.random() * (b - a);

  SFX.unlock = function () {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().then(() => { nextT = this.ctx.currentTime + .1; chordEnd = 0; }).catch(() => {}); return true; }
    const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return false;
    const c = this.ctx = new AC();
    comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(c.destination);
    master = c.createGain(); master.gain.value = this.vol; master.connect(comp);
    sfxBus = c.createGain(); sfxBus.gain.value = this.sfx ? 1 : 0; sfxBus.connect(master);
    musBus = c.createGain(); musBus.gain.value = this.music ? .55 : 0; musBus.connect(master);
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const rev = c.createConvolver(), len = c.sampleRate * 2.4, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const x = ir.getChannelData(ch); for (let i = 0; i < len; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    rev.buffer = ir; revSend = c.createGain(); revSend.gain.value = .35; revSend.connect(rev); const rg = c.createGain(); rg.gain.value = .6; rev.connect(rg); rg.connect(master);
    ['calm', 'tense', 'combat', 'doom'].forEach(m => { const g = c.createGain(); g.gain.value = m === 'calm' ? 1 : 0; g.connect(musBus); g.connect(revSend); layerG[m] = g; });
    this.ready = true; nextT = c.currentTime + .1; chordEnd = 0; c.resume?.().then(() => { nextT = c.currentTime + .1; chordEnd = 0; }).catch(() => {}); tickTimer = setInterval(tick, 160); this.setMood(this.mood); return true;
  };
  SFX.setVolume = function (v) { this.vol = Math.max(0, Math.min(1, v)); if (master) master.gain.setTargetAtTime(this.vol, this.ctx.currentTime, .1); };
  SFX.setFlags = function (o) { if ('music' in o) this.music = !!o.music; if ('sfx' in o) this.sfx = !!o.sfx; if (this.ctx) { musBus.gain.setTargetAtTime(this.music ? .55 : 0, this.ctx.currentTime, .3); sfxBus.gain.setTargetAtTime(this.sfx ? 1 : 0, this.ctx.currentTime, .1); } };
  SFX.duck = function (on) { if (this.ctx && this.music) musBus.gain.setTargetAtTime(on ? .18 : .55, this.ctx.currentTime, .4); };
  SFX.setMood = function (m) { this.mood = m; if (!this.ctx) return; for (const k in layerG) layerG[k].gain.setTargetAtTime(k === m || (k === 'calm' && m !== 'doom') ? (k === 'calm' && m !== 'calm' ? .45 : 1) : 0, this.ctx.currentTime, 1.4); };

  /* ── building blocks ── */
  function tone(o) {
    const c = SFX.ctx, t = o.t || c.currentTime, osc = c.createOscillator(), g = c.createGain(), dur = o.dur || .2, a = o.a == null ? .005 : o.a;
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(o.f, t); if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t + dur);
    if (o.det) osc.detune.value = o.det;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.g || .2, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = g; osc.connect(g);
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; g.connect(f); out = f; }
    if (o.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = o.pan; out.connect(p); out = p; }
    out.connect(o.dest || sfxBus); if (o.rev) out.connect(revSend);
    osc.start(t); osc.stop(t + dur + .05); return osc;
  }
  function noise(o) {
    const c = SFX.ctx, t = o.t || c.currentTime, src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(), dur = o.dur || .3;
    src.buffer = noiseBuf; src.loop = true; f.type = o.type || 'lowpass'; f.frequency.setValueAtTime(o.f || 1000, t); if (o.f2) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.f2), t + dur); f.Q.value = o.q || 1;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.g || .3, t + (o.a || .005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); let out = g;
    if (o.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; }
    out.connect(o.dest || sfxBus); if (o.rev) out.connect(revSend); src.start(t, Math.random()); src.stop(t + dur + .05);
  }

  /* ── sound effects ── */
  const S = {
    laser: o => { tone({ type: 'sawtooth', f: 1500, f2: 260, dur: .22, g: .13, pan: o.pan, lp: 5000 }); tone({ type: 'square', f: 900, f2: 180, dur: .18, g: .05, pan: o.pan }); },
    beam: o => { tone({ type: 'sine', f: 520, f2: 1400, dur: .5, g: .16, a: .08, pan: o.pan, rev: 1 }); tone({ type: 'triangle', f: 260, f2: 700, dur: .5, g: .1, a: .08, pan: o.pan }); },
    cannon: o => { noise({ f: 900, f2: 90, dur: .5, g: .5, pan: o.pan, rev: 1 }); tone({ type: 'sine', f: 140, f2: 34, dur: .55, g: .5, pan: o.pan }); },
    swarm: o => { for (let i = 0; i < 6; i++) tone({ type: 'sine', f: rnd(900, 2200), f2: rnd(500, 2600), dur: .08, t: SFX.ctx.currentTime + i * .045, g: .08, pan: o.pan }); },
    void: o => { tone({ type: 'sawtooth', f: 90, f2: 40, dur: .8, g: .22, lp: 500, pan: o.pan, rev: 1 }); noise({ f: 300, f2: 80, dur: .8, g: .25, pan: o.pan }); },
    psi: o => { tone({ type: 'sine', f: 400, f2: 1200, dur: .7, g: .14, a: .15, pan: o.pan, rev: 1 }); tone({ type: 'sine', f: 403, f2: 1210, dur: .7, g: .12, a: .15, pan: o.pan }); },
    arc: o => { noise({ type: 'bandpass', f: 2400, f2: 800, q: 4, dur: .35, g: .3, pan: o.pan }); tone({ type: 'sawtooth', f: 180, f2: 60, dur: .3, g: .1 }); },
    turret: o => { tone({ type: 'square', f: 1100, f2: 400, dur: .09, g: .07, pan: o.pan }); },
    return: o => S.laser(o),
    hit: o => { noise({ type: 'highpass', f: 1800, dur: .09, g: .22, pan: o.pan }); tone({ type: 'triangle', f: 220, f2: 110, dur: .12, g: .2, pan: o.pan }); },
    crit: o => { S.hit(o); tone({ type: 'sine', f: 1320, f2: 1760, dur: .35, g: .15, rev: 1, pan: o.pan }); },
    miss: o => { noise({ type: 'bandpass', f: 600, f2: 2400, q: 1, dur: .22, g: .1, pan: o.pan }); },
    boom: o => { noise({ f: 1800, f2: 60, dur: .9, g: .55, pan: o.pan, rev: 1 }); tone({ type: 'sine', f: 100, f2: 28, dur: .9, g: .6, pan: o.pan }); },
    bigboom: o => { noise({ f: 2400, f2: 40, dur: 1.8, g: .8, rev: 1 }); tone({ type: 'sine', f: 80, f2: 20, dur: 1.8, g: .8 }); noise({ f: 700, f2: 60, dur: 2.4, g: .35, t: SFX.ctx.currentTime + .25, rev: 1 }); },
    move: o => { noise({ type: 'bandpass', f: 300, f2: 1800, q: 2, dur: .5, g: .12, a: .12, pan: o.pan }); tone({ type: 'sawtooth', f: 70, f2: 140, dur: .5, g: .05, lp: 400, pan: o.pan }); },
    spawn: o => { [0, 4, 7, 12].forEach((s, i) => tone({ type: 'triangle', f: NOTE(64 + s), dur: .3, t: SFX.ctx.currentTime + i * .06, g: .12, rev: 1, pan: o.pan })); noise({ type: 'highpass', f: 3000, dur: .3, g: .08 }); },
    found: o => { [0, 4, 7, 12, 16].forEach((s, i) => { tone({ type: 'triangle', f: NOTE(60 + s), dur: 1.4, t: SFX.ctx.currentTime + i * .11, g: .15, rev: 1, a: .02 }); tone({ type: 'sine', f: NOTE(72 + s), dur: 1.2, t: SFX.ctx.currentTime + i * .11, g: .07, rev: 1 }); }); },
    build: o => { tone({ type: 'triangle', f: 480, f2: 300, dur: .18, g: .25, rev: 1 }); noise({ type: 'highpass', f: 2500, dur: .07, g: .25 }); tone({ type: 'triangle', f: 640, f2: 420, dur: .2, t: SFX.ctx.currentTime + .13, g: .22, rev: 1 }); },
    wonder: o => { [0, 7, 12, 16, 19, 24].forEach((s, i) => { tone({ type: 'sawtooth', f: NOTE(55 + s), dur: 2.4, t: SFX.ctx.currentTime + i * .16, g: .06, lp: 2200, rev: 1, a: .05 }); tone({ type: 'sine', f: NOTE(67 + s), dur: 2, t: SFX.ctx.currentTime + i * .16, g: .1, rev: 1 }); }); },
    tech: o => { [0, 4, 7, 11, 14, 19].forEach((s, i) => tone({ type: 'sine', f: NOTE(72 + s), dur: .9, t: SFX.ctx.currentTime + i * .09, g: .14, rev: 1 })); noise({ type: 'highpass', f: 5000, dur: .8, g: .06, a: .3 }); },
    scan: o => { tone({ type: 'sine', f: 1100, f2: 1000, dur: 1.2, g: .16, rev: 1, pan: o.pan }); tone({ type: 'sine', f: 200, f2: 1600, dur: .9, g: .05, a: .3 }); },
    extract: o => { for (let i = 0; i < 4; i++) tone({ type: 'triangle', f: rnd(900, 1500), dur: .1, t: SFX.ctx.currentTime + i * .07, g: .12, rev: 1 }); },
    heal: o => { [0, 7, 12].forEach((s, i) => tone({ type: 'sine', f: NOTE(76 + s), dur: .6, t: SFX.ctx.currentTime + i * .08, g: .1, rev: 1 })); },
    cloak: o => { noise({ type: 'bandpass', f: 4000, f2: 300, q: 3, dur: .7, g: .14 }); tone({ type: 'sine', f: 900, f2: 200, dur: .7, g: .08 }); },
    investigate: o => { tone({ type: 'sine', f: 660, f2: 990, dur: .4, g: .14, rev: 1 }); tone({ type: 'sine', f: 990, f2: 1320, dur: .4, t: SFX.ctx.currentTime + .15, g: .1, rev: 1 }); },
    ok: o => { [0, 7, 12].forEach((s, i) => tone({ type: 'triangle', f: NOTE(72 + s), dur: .5, t: SFX.ctx.currentTime + i * .08, g: .14, rev: 1 })); },
    bad: o => { tone({ type: 'sawtooth', f: 200, f2: 120, dur: .35, g: .14, lp: 800 }); tone({ type: 'sawtooth', f: 190, f2: 110, dur: .35, g: .1, lp: 800, t: SFX.ctx.currentTime + .1 }); },
    gong: o => { [1, 2.01, 2.76, 4.1].forEach((m, i) => tone({ type: 'sine', f: 98 * m, dur: 4.2 - i * .6, g: .3 / (i + 1), a: .01, rev: 1 })); noise({ f: 600, f2: 120, dur: .6, g: .25 }); },
    turn: o => { S.gong(o); tone({ type: 'sine', f: 196, dur: 1.2, t: SFX.ctx.currentTime + .4, g: .12, rev: 1 }); },
    banner: o => { tone({ type: 'sawtooth', f: 110, f2: 220, dur: 1.2, g: .12, lp: 900, a: .2, rev: 1 }); noise({ type: 'highpass', f: 3500, dur: 1, g: .06, a: .4 }); },
    alarm: o => { for (let i = 0; i < 4; i++) tone({ type: 'square', f: i % 2 ? 560 : 780, dur: .28, t: SFX.ctx.currentTime + i * .3, g: .1, lp: 2400 }); },
    doom: o => { S.bigboom(o); S.alarm(o); tone({ type: 'sawtooth', f: 55, f2: 28, dur: 4, g: .5, lp: 300, rev: 1, a: .2 }); },
    roar: o => { noise({ f: 500, f2: 60, dur: 1.6, g: .6, a: .15, rev: 1 }); tone({ type: 'sawtooth', f: 70, f2: 30, dur: 1.6, g: .35, lp: 260 }); tone({ type: 'sawtooth', f: 73, f2: 31, dur: 1.6, g: .3, lp: 260 }); },
    storm: o => { for (let i = 0; i < 5; i++) noise({ type: 'bandpass', f: rnd(1500, 4000), f2: 400, q: 5, dur: .25, t: SFX.ctx.currentTime + i * .12, g: .22, rev: 1 }); },
    pulse: o => { tone({ type: 'sine', f: 60, f2: 30, dur: 1.5, g: .5, rev: 1 }); },
    comms: o => { noise({ type: 'bandpass', f: 3000, q: 8, dur: .12, g: .15 }); tone({ type: 'sine', f: 1500, dur: .08, t: SFX.ctx.currentTime + .13, g: .08 }); },
    diplo: o => { [0, 7].forEach((s, i) => tone({ type: 'sine', f: NOTE(64 + s), dur: .8, t: SFX.ctx.currentTime + i * .15, g: .13, rev: 1 })); },
    diploBad: o => { [0, -3].forEach((s, i) => tone({ type: 'triangle', f: NOTE(60 + s), dur: .8, t: SFX.ctx.currentTime + i * .18, g: .13, rev: 1, lp: 1200 })); },
    levelup: o => { [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => tone({ type: 'square', f: NOTE(67 + s), dur: .3, t: SFX.ctx.currentTime + i * .07, g: .06, lp: 3000, rev: 1 })); },
    achieve: o => { [0, 5, 9, 12].forEach((s, i) => tone({ type: 'triangle', f: NOTE(74 + s), dur: .6, t: SFX.ctx.currentTime + i * .1, g: .14, rev: 1 })); noise({ type: 'highpass', f: 6000, dur: .5, g: .05 }); },
    council: o => { [0, 5, 7].forEach((s, i) => tone({ type: 'sine', f: NOTE(60 + s), dur: 1.1, t: SFX.ctx.currentTime + i * .2, g: .14, rev: 1 })); },
    vote: o => { tone({ type: 'triangle', f: 880, f2: 1100, dur: .1, g: .13 }); },
    ping: o => { tone({ type: 'sine', f: 1200, f2: 1800, dur: .5, g: .16, rev: 1, pan: o.pan }); tone({ type: 'sine', f: 1800, dur: .5, t: SFX.ctx.currentTime + .1, g: .1, rev: 1, pan: o.pan }); },
    tap: o => { tone({ type: 'square', f: 520, f2: 700, dur: .05, g: .06, lp: 2500 }); },
    ready: o => { tone({ type: 'triangle', f: 660, dur: .15, g: .13 }); tone({ type: 'triangle', f: 990, dur: .25, t: SFX.ctx.currentTime + .1, g: .13, rev: 1 }); },
    hurt: o => { tone({ type: 'sawtooth', f: 150, f2: 60, dur: .4, g: .25, lp: 600 }); noise({ f: 600, f2: 100, dur: .35, g: .3 }); },
    victory: o => { [[0, 4, 7], [5, 9, 12], [7, 11, 14], [12, 16, 19, 24]].forEach((ch, k) => ch.forEach(s => tone({ type: 'sawtooth', f: NOTE(55 + s), dur: 1.6, t: SFX.ctx.currentTime + k * .6, g: .05, lp: 2400, rev: 1, a: .04 }))); },
    defeat: o => { [0, -2, -5, -9].forEach((s, i) => tone({ type: 'sawtooth', f: NOTE(57 + s), dur: 2.2, t: SFX.ctx.currentTime + i * .5, g: .08, lp: 700, rev: 1, a: .1 })); }
  };
  SFX.play = function (name, o) { if (!this.ready || !this.sfx || !S[name]) return; try { S[name](o || {}); } catch (e) { /* never break the game over a sound */ } };

  /* ── adaptive music ── */
  const CHORDS = [[45, 52, 57, 60, 64, 67], [41, 48, 53, 57, 60, 64], [48, 55, 60, 64, 67, 71], [43, 50, 55, 59, 62, 66]];
  function pad(notes, t, dur, dest) {
    const c = SFX.ctx;
    notes.forEach((n, i) => [-6, 6].forEach(det => {
      const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = i % 2 ? 'sawtooth' : 'triangle'; o.frequency.value = NOTE(n); o.detune.value = det; f.type = 'lowpass'; f.frequency.value = 650 + i * 60;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(.035, t + dur * .35); g.gain.linearRampToValueAtTime(0.0001, t + dur + 2);
      o.connect(f); f.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 2.2);
    }));
  }
  function tick() {
    const c = SFX.ctx; if (!c || !SFX.music || c.state !== 'running') return;
    // A suspended tab can leave the scheduler far behind. Never replay stale
    // musical events in a burst when the WebAudio context resumes.
    if (nextT < c.currentTime - .75) { nextT = c.currentTime + .1; chordEnd = 0; }
    while (nextT < c.currentTime + .4) {
      const t = nextT;
      if (t >= chordEnd) { chordIdx = (chordIdx + 1) % CHORDS.length; chordEnd = t + 9; pad(CHORDS[chordIdx], t, 9, layerG.calm); if (SFX.mood === 'doom') pad([33, 34, 40], t, 9, layerG.doom); }
      const ch = CHORDS[chordIdx];
      if (SFX.mood === 'tense' || SFX.mood === 'doom') {
        if (step % 4 === 0) { tone({ type: 'sine', f: 52, f2: 38, t, dur: .35, g: .35, dest: layerG[SFX.mood] }); tone({ type: 'sine', f: 52, f2: 38, t: t + .22, dur: .3, g: .2, dest: layerG[SFX.mood] }); }
        if (SFX.mood === 'doom' && step % 16 === 0) tone({ type: 'sawtooth', f: 330, f2: 262, t, dur: 2.2, g: .05, lp: 900, dest: layerG.doom });
        nextT += .25;
      } else if (SFX.mood === 'combat') {
        if (step % 4 === 0) tone({ type: 'sine', f: 60, f2: 40, t, dur: .25, g: .4, dest: layerG.combat });
        if (step % 2 === 0) tone({ type: 'square', f: NOTE(ch[(step / 2) % ch.length] + 12), t, dur: .16, g: .05, lp: 1400, dest: layerG.combat });
        nextT += .125;
      } else nextT += .25;
      step++;
    }
  }
  root.SFX = SFX;
})(typeof window !== 'undefined' ? window : globalThis);
