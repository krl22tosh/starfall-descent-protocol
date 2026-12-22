'use strict';
/* Runs the real public/tv.js in a sandbox with a recording 2D canvas, so draw-loop behaviour can be tested without a browser:
 * exceptions, resolution, camera framing, sharp-terrain redraws and where every text label lands on screen. */
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..', '..');

class RecCtx {
  constructor(log) { this.log = log; this.stack = []; this.m = [1, 0, 0, 1, 0, 0]; this.fillStyle = '#000'; this.strokeStyle = '#000'; this.font = '10px sans-serif'; this.textAlign = 'start'; this.textBaseline = 'alphabetic'; this.globalAlpha = 1; this._sb = 0; this._lw = 1; this.shadowColor = 'transparent'; this.lineCap = 'butt'; this.lineJoin = 'miter'; this.globalCompositeOperation = 'source-over'; this.imageSmoothingEnabled = true; }
  get shadowBlur() { return this._sb; } set shadowBlur(v) { this._sb = v; }
  get lineWidth() { return this._lw; } set lineWidth(v) { this._lw = v; this.log.widths.push(v); }
  save() { this.stack.push(this.m.slice()); } restore() { this.m = this.stack.pop() || [1, 0, 0, 1, 0, 0]; }
  translate(x, y) { const m = this.m; m[4] += m[0] * x + m[2] * y; m[5] += m[1] * x + m[3] * y; }
  scale(sx, sy) { const m = this.m; m[0] *= sx; m[1] *= sx; m[2] *= sy; m[3] *= sy; this.log.scales.push(sx); }
  rotate(a) { const m = this.m, c = Math.cos(a), s = Math.sin(a), a0 = m[0], b0 = m[1], c0 = m[2], d0 = m[3]; m[0] = a0 * c + c0 * s; m[1] = b0 * c + d0 * s; m[2] = -a0 * s + c0 * c; m[3] = -b0 * s + d0 * c; }
  setTransform(a, b, c, d, e, f) { this.m = [a, b, c, d, e, f]; } resetTransform() { this.m = [1, 0, 0, 1, 0, 0]; } transform() {}
  getTransform() { return { a: this.m[0], b: this.m[1], c: this.m[2], d: this.m[3], e: this.m[4], f: this.m[5] }; }
  fillText(t, x, y) { this.log.texts.push({ text: String(t), x, y, font: this.font, m: this.m.slice(), align: this.textAlign }); } strokeText() {}
  measureText(t) { const px = parseFloat((/(\d+(?:\.\d+)?)px/.exec(this.font) || [0, 10])[1]); return { width: String(t).length * px * .55 }; }
  drawImage(img) { this.log.images.push({ img, m: this.m.slice() }); }
  createRadialGradient() { return { addColorStop() {} }; } createLinearGradient() { return { addColorStop() {} }; } createPattern() { return {}; }
  setLineDash() {} getLineDash() { return []; } getImageData() { return { data: [] }; } putImageData() {} isPointInPath() { return false; }
}
for (const n of ['beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'ellipse', 'rect', 'quadraticCurveTo', 'bezierCurveTo', 'arcTo', 'fill', 'stroke', 'clip', 'fillRect', 'strokeRect', 'clearRect']) RecCtx.prototype[n] = function () { this.log.ops++; };

function chameleon() {
  const store = { style: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, dataset: {}, children: [], value: '', textContent: '', innerHTML: '', width: 0, height: 0 };
  const fn = function () { return proxy; };
  const proxy = new Proxy(fn, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : k in store ? store[k] : (store[k] = k === 'parentElement' ? proxy : proxy)), set: (t, k, v) => { store[k] = v; return true; }, apply: () => proxy });
  return proxy;
}

function createTvHarness(state, opts = {}) {
  const log = { texts: [], images: [], scales: [], widths: [], ops: 0, canvases: [] };
  const handlers = {}, rafQueue = []; let now = 0;
  const win = { innerWidth: opts.width || 960, innerHeight: opts.height || 540, devicePixelRatio: opts.dpr || 2 };
  const store = Object.assign({}, opts.storage || {});
  const doc = {
    getElementById: id => { if (id === 'stage') return stage; const e = chameleon(); return e; },
    createElement: tag => tag === 'canvas' ? makeCanvas() : chameleon(), documentElement: chameleon(), body: chameleon(), addEventListener() {}, hidden: false, querySelector: () => chameleon(), querySelectorAll: () => []
  };
  function makeCanvas() { const c = { width: 0, height: 0, style: {}, _ctx: null, getContext() { return c._ctx || (c._ctx = new RecCtx(log)); }, addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: win.innerWidth, height: win.innerHeight }) }; log.canvases.push(c); return c; }
  const stage = makeCanvas();
  const SF = require(path.join(root, 'public', 'shared.js'));
  const sb = {
    console, Math, Date, JSON, Object, Array, String, Number, Set, Map, Promise, parseFloat, parseInt, isFinite, Infinity, NaN, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {},
    window: null, document: doc, SF, io: () => ({ on(ev, fn) { handlers[ev] = fn; }, emit() {}, connected: true, id: 'tv' }),
    requestAnimationFrame: cb => { rafQueue.push(cb); return rafQueue.length; }, cancelAnimationFrame() {}, performance: { now: () => now },
    matchMedia: () => ({ matches: !!opts.reducedMotion, addEventListener() {} }), localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    getComputedStyle: () => ({ fontSize: opts.rem || '10px' }), addEventListener() {}, removeEventListener() {}, fetch: () => Promise.resolve({ ok: false, json: async () => ({}) }), Audio: function () { return chameleon(); }, Image: function () { return chameleon(); },
    CanvasRenderingContext2D: RecCtx, speechSynthesis: undefined, navigator: { userAgent: 'harness', vibrate() {} }, location: { search: '', hostname: 'localhost' }, Path2D: function () {}, AudioContext: undefined, webkitAudioContext: undefined,
    innerWidth: win.innerWidth, innerHeight: win.innerHeight, devicePixelRatio: win.devicePixelRatio, STARFALL_SPACEFX: undefined
  };
  sb.window = sb; sb.self = sb; sb.globalThis = sb;
  vm.createContext(sb);
  const src = fs.readFileSync(path.join(root, 'public', 'tv.js'), 'utf8');
  vm.runInContext(src, sb, { filename: 'tv.js' });
  return {
    log, sb, store, stage,
    sendState(s) { (handlers.state || (() => {}))(JSON.parse(JSON.stringify(s))); },
    emit(ev, payload) { (handlers[ev] || (() => {}))(payload); },
    frames(n, dtMs = 16.7) { for (let i = 0; i < n; i++) { now += dtMs; const cbs = rafQueue.splice(0); cbs.forEach(cb => cb(now)); } },
    resetFrameLog() { log.texts.length = 0; log.images.length = 0; log.scales.length = 0; log.widths.length = 0; },
    handlers
  };
}
module.exports = { createTvHarness };
