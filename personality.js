'use strict';
/* STARFALL 12.14.0 — Faction personalities, grudges and offers.
 *
 * Each rival power gets a character that changes how it behaves and how you deal with it:
 *   THE CHOIR (zealot)        never forgets a slight; singles out the captain who has hurt it most, otherwise
 *                             covets cities that hold wonders. Cannot be bargained with (lore-locked).
 *   FREE BELT SYNDICATES      prey on the weakest city in sight, and sell protection: they will offer to look
 *   (opportunist)             elsewhere for a tribute, which you may pay or refuse.
 *   HELIX COMBINE             a technocracy that trades research for crystals and remembers who traded fairly.
 *   (technocrat)
 * Kills build grudges; grudges fade slowly. Accepted offers build favor. Offers are open for three cycles.
 * Targets are chosen by `bias()`, hooked into the existing chooseTarget. The module never throws.
 */
const Directives = require('./directives');

const PERSONALITY = {
  choir: { name: 'Zealot', trait: 'Never forgets a slight. Singles out the captain who has hurt it most, and covets cities that hold wonders.', color: '#d36bff' },
  syndicate: { name: 'Opportunist', trait: 'Preys on the weakest city in sight, and sells protection to anyone who will pay.', color: '#ff9a3d' },
  helix: { name: 'Technocrat', trait: 'Trades research for crystals and remembers who dealt fairly.', color: '#6cf0b0' }
};
const GRUDGE_CAP = 12, GRUDGE_FOCUS = 3, GRUDGE_DECAY = 0.25;
const OFFER_EVERY = 5, OFFER_LIFETIME = 3, TRUCE_CYCLES = 8;
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

function ensureFaction(F) {
  if (!F) return null;
  if (!F.grudge || typeof F.grudge !== 'object') F.grudge = {};
  if (!F.favor || typeof F.favor !== 'object') F.favor = {};
  if (!F.truce || typeof F.truce !== 'object') F.truce = {};
  return F;
}
function ensure(g) { if (!Array.isArray(g.offers)) g.offers = []; g.offerSeq = num(g.offerSeq); return g.offers; }

function onKill(g, fid, pid, X) {
  const F = ensureFaction(g.factions && g.factions[fid]); if (!F || !pid || !PERSONALITY[fid]) return;
  const before = num(F.grudge[pid]); F.grudge[pid] = Math.min(GRUDGE_CAP, before + 1);
  if (before < GRUDGE_FOCUS && F.grudge[pid] >= GRUDGE_FOCUS) {
    const p = (g.players || []).find(x => x.id === pid);
    if (p && X && X.log) X.log(g, `${F.name || fid} has singled out ${p.name}. Expect reprisals.`, 'event');
    if (p && X && X.fx) X.fx(g, 'banner', { text: 'SINGLED OUT', sub: `${F.name || fid} has marked ${p.name}`, color: PERSONALITY[fid].color, small: true });
  }
}

const trulyUnderTruce = (F, pid, turn) => !!F && num(F.truce && F.truce[pid]) >= turn;

/** Optional target override used by the faction AI. Returns a target from `all`, `null` to fall back to the
 *  default behaviour, or `false` when every visible captain is paid up and the faction should hold fire. */
function bias(g, fid, F, all, fleet) {
  if (!PERSONALITY[fid] || !all || !all.length) return null;
  ensureFaction(F);
  const ownerOf = t => (t.kind === 'fleet' ? t.e.playerId : t.e.ownerPid);
  const pool = all.filter(t => !trulyUnderTruce(F, ownerOf(t), g.turn));
  if (!pool.length) return false;
  const near = arr => arr.slice().sort((a, b) => Math.hypot(a.q - fleet.q, a.r - fleet.r) - Math.hypot(b.q - fleet.q, b.r - fleet.r))[0] || null;
  // Retaliation applies to every personality.
  const worst = Object.entries(F.grudge).filter(([pid, n]) => num(n) >= GRUDGE_FOCUS).sort((a, b) => b[1] - a[1])[0];
  if (worst) { const t = near(pool.filter(x => ownerOf(x) === worst[0])); if (t) return t; }
  if (fid === 'choir') { const wonderCities = pool.filter(t => t.kind === 'colony' && t.e.wonders && t.e.wonders.length); if (wonderCities.length) return near(wonderCities); }
  if (fid === 'syndicate') { const cols = pool.filter(t => t.kind === 'colony' && t.e.maxHp); if (cols.length) return cols.slice().sort((a, b) => (a.e.hp / a.e.maxHp) - (b.e.hp / b.e.maxHp))[0]; }
  return null;
}

/* ---------- offers ---------- */
function openOffers(g, pid) { return ensure(g).filter(o => o.pid === pid && o.status === 'open' && o.expires >= g.turn); }
function scaleOf(g) { return 1 + Math.min(2, Math.floor(num(g.turn) / 10) * 0.25); }

function makeOffer(g, p, fid) {
  const F = ensureFaction(g.factions[fid]), res = (p.civ && p.civ.resources) || {}, sc = scaleOf(g), id = `of${++g.offerSeq}`;
  if (fid === 'syndicate') {
    const cost = Math.round(120 * sc); if (num(res.credits) < cost || trulyUnderTruce(F, p.id, g.turn)) return null;
    return { id, pid: p.id, fid, type: 'tribute', title: 'Protection Offer', text: `Syndicate brokers offer to steer their raiders away from you for ${TRUCE_CYCLES} cycles. The price: ${cost} credits.`, cost: { credits: cost }, reward: { truce: TRUCE_CYCLES } };
  }
  if (fid === 'helix') {
    const cost = Math.round(40 * sc); if (num(res.crystals) < cost) return null;
    return { id, pid: p.id, fid, type: 'trade', title: 'Knowledge Exchange', text: `The Helix Combine will share research data for ${cost} crystals.`, cost: { crystals: cost }, reward: { research: Math.round(90 * sc) } };
  }
  return null;
}

function tick(g, X) {
  const offers = ensure(g);
  for (const o of offers) if (o.status === 'open' && o.expires < g.turn) o.status = 'expired';
  for (let i = offers.length - 1; i >= 0; i--) if (offers[i].status !== 'open' && g.turn - num(offers[i].turn) > 12) offers.splice(i, 1);
  for (const fid of Object.keys(PERSONALITY)) {
    const F = ensureFaction(g.factions && g.factions[fid]); if (!F) continue;
    for (const pid of Object.keys(F.grudge)) F.grudge[pid] = Math.max(0, num(F.grudge[pid]) - GRUDGE_DECAY);
    if (!F.met || F.inactive) continue;
    if (g.turn % OFFER_EVERY !== 0) continue;
    for (const p of (g.players || [])) {
      if (!p || !p.civ || !(g.colonies || []).some(c => c.ownerPid === p.id)) continue;
      if (openOffers(g, p.id).some(o => o.fid === fid)) continue;
      const o = makeOffer(g, p, fid); if (!o) continue;
      o.turn = g.turn; o.expires = g.turn + OFFER_LIFETIME - 1; o.status = 'open'; offers.push(o);
      if (X && X.log) X.log(g, `${F.name} sends ${p.name} an offer: ${o.title}.`, 'event');
      if (X && X.fx) X.fx(g, 'offer', { pid: p.id, fid, title: o.title, color: F.color });
    }
  }
  while (offers.length > 40) offers.shift();
}

function respond(g, p, id, accept, X) {
  const o = ensure(g).find(x => x.id === id && x.pid === p.id);
  if (!o || o.status !== 'open' || o.expires < g.turn) throw Error('That offer is no longer available.');
  const F = ensureFaction(g.factions[o.fid]);
  if (!accept) { o.status = 'declined'; return { accepted: false }; }
  for (const [k, v] of Object.entries(o.cost)) if (num(p.civ.resources[k]) < v) throw Error(`You need ${v} ${k} to accept this offer.`);
  for (const [k, v] of Object.entries(o.cost)) p.civ.resources[k] -= v;
  o.status = 'accepted'; F.favor[p.id] = num(F.favor[p.id]) + 1;
  const out = { accepted: true, type: o.type };
  if (o.type === 'tribute') { F.truce[p.id] = g.turn + o.reward.truce; out.truceUntil = F.truce[p.id]; F.grudge[p.id] = Math.max(0, num(F.grudge[p.id]) - 2); }
  if (o.type === 'trade') { p.research = num(p.research) + o.reward.research; out.research = o.reward.research; if (F.favor[p.id] % 3 === 0) { Directives.addCache(p, 1); out.cache = 1; } }
  if (X && X.log) X.log(g, `${p.name} accepts ${F.name}'s ${o.title.toLowerCase()}.`, 'event');
  return out;
}

function view(g, p) {
  const out = [];
  for (const fid of Object.keys(PERSONALITY)) {
    const F = ensureFaction(g.factions && g.factions[fid]); if (!F) continue;
    const gr = num(F.grudge[p.id]);
    out.push({ id: fid, name: F.name || fid, personality: PERSONALITY[fid].name, trait: PERSONALITY[fid].trait, color: PERSONALITY[fid].color, met: !!F.met, grudge: Math.round(gr * 10) / 10, singledOut: gr >= GRUDGE_FOCUS, favor: num(F.favor[p.id]), truceLeft: Math.max(0, num(F.truce[p.id]) - g.turn + 1) });
  }
  return { factions: out, offers: openOffers(g, p.id).map(o => ({ id: o.id, fid: o.fid, type: o.type, title: o.title, text: o.text, cost: o.cost, expiresIn: Math.max(0, o.expires - g.turn + 1) })) };
}

module.exports = { PERSONALITY, onKill, bias, tick, respond, view, openOffers, TRUCE_CYCLES, GRUDGE_FOCUS };
