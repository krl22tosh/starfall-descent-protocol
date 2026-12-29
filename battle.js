'use strict';
/* Optional server-authoritative tactical encounters. Strategic fleets remain the source of truth. */
const SF = require('./public/shared.js');
const { dist } = SF;
const Progression = require('./progression');
const Engine = require('./engine');
const Combat = require('./combat'); /* 12.38.0 flanking/XP parity with strategic combat */
const hostileTo = (g,pid,f) => f.owner === 'terran' ? !!(f.playerId && f.playerId !== pid && Engine.playerRelation(g,pid,f.playerId).status === 'war') : (f.owner === 'choir' || f.owner === 'leviathan' || ((g.factions[f.owner] || {}).stance === 0));
const alliedTo = (g,pid,f) => f.playerId === pid || (f.playerId && Engine.playerRelation(g,pid,f.playerId).status === 'allied');
function lineClear(a,b,terrain){let x=a.x,y=a.y,dx=Math.abs(b.x-a.x),dy=Math.abs(b.y-a.y),sx=a.x<b.x?1:-1,sy=a.y<b.y?1:-1,err=dx-dy;while(!(x===b.x&&y===b.y)){const e2=2*err;if(e2>-dy){err-=dy;x+=sx;}if(e2<dx){err+=dx;y+=sy;}if(x===b.x&&y===b.y)break;if(terrain.some(t=>t.kind==='rock'&&t.x===x&&t.y===y))return false;}return true;}
function distance(a,b){return Math.abs(a.x-b.x)+Math.abs(a.y-b.y);}
function start(g, pid, fleetId) {
  if (g.battle && g.battle.status === 'active') throw Error('A tactical encounter is already active.');
  const lead = g.fleets.find(f => f.id === fleetId && f.owner === 'terran' && f.playerId === pid && f.hp > 0);
  if (!lead) throw Error('Select one of your active fleets to initiate tactical combat.');
  const hostiles = g.fleets.filter(f => f.hp > 0 && dist(f, lead) <= 2 && hostileTo(g,pid,f));
  if (!hostiles.length) throw Error('No hostile fleet is close enough to engage tactically.');
  const anchor = lead;
  const allies = g.fleets.filter(f => f.owner === 'terran' && f.hp > 0 && alliedTo(g,pid,f) && dist(f, anchor) <= 3);
  const enemies = g.fleets.filter(f => f.hp > 0 && dist(f, anchor) <= 3 && hostileTo(g,pid,f));
  const toUnit = (f, side) => { const p=(g.players||[]).find(x=>x.id===f.playerId), ps=p?Progression.stats(p):{}; return { id:f.id,name:f.name,ownerPid:f.playerId||null,side,x:Math.max(0,Math.min(10,5+f.q-anchor.q)),y:Math.max(0,Math.min(10,5+f.r-anchor.r)),hp:f.hp+(ps.hp||0),maxHp:f.maxHp+(ps.hp||0),shield:(f.shield||0)+(ps.shield||0),maxShield:(f.maxShield||0)+(ps.shield||0),atk:(f.atk||1)+(ps.atk||0),range:(f.range||1)+(ps.range||0),move:(f.move||1)+(ps.move||0),armor:ps.armor||0,brace:ps.brace||0,finisher:ps.finisher||0,abilityId:p?(p.class==='Builder'?'fabricate':((require('./engine').CLASSES[p.class]||{}).ability||{}).id):null,energy:p?p.energy:0,abilityCost:p&&((require('./engine').CLASSES[p.class]||{}).ability||{}).cost||4,acted:false,cloaked:false,combatClass:Combat.unitClass(f),xp:f.xp||0}; };
  const units=[...allies.map(f=>toUnit(f,'crew')),...enemies.map(f=>toUnit(f,'hostile'))];
  const terrain=[{x:2,y:2,kind:'rock',name:'Debris ridge'},{x:8,y:2,kind:'cover',name:'Armored wreckage'},{x:3,y:7,kind:'hazard',name:'Ion storm'},{x:7,y:8,kind:'cover',name:'Shielded wreckage'},{x:5,y:3,kind:'rock',name:'Asteroid mass'},{x:1,y:9,kind:'hazard',name:'Plasma vent'}].filter(t=>!units.some(u=>u.x===t.x&&u.y===t.y));
  g.battle = { id: `battle-${g.turn}-${Date.now().toString(36)}`, status: 'active', round: 1, phase: 'command', width: 11, height: 11, terrain, createdTurn: g.turn, bossPhase: enemies.some(f=>f.owner==='leviathan')?1:0, units, commands: {}, actionFx: [], log: ['Tactical engagement initiated. Crew command phase active.'], result: null };
  if (!allies.length || !enemies.length) throw Error('Both sides must have active ships to begin tactical combat.');
  return g.battle;
}
function command(g, pid, cmd) {
  const b = g.battle; if (!b || b.status !== 'active') throw Error('No active tactical battle.');
  const unit = b.units.find(u => u.ownerPid === pid && u.side === 'crew' && u.hp > 0);
  if (!unit) throw Error('You do not have an active ship in this encounter.');
  if (b.commands[pid]) throw Error('Your command is already locked for this round.');
  const type = String(cmd.type || '');
  if (type === 'brace') b.commands[pid] = { type, unitId: unit.id };
  else if (type === 'move') {
    const x = Number(cmd.x), y = Number(cmd.y);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= b.width || y >= b.height || Math.abs(x - unit.x) + Math.abs(y - unit.y) > unit.move * 2) throw Error('Invalid movement destination.');
    if (b.units.some(u => u.hp > 0 && u.id !== unit.id && u.x === x && u.y === y)) throw Error('That tactical hex is occupied.');
    if ((b.terrain||[]).some(t=>t.kind==='rock'&&t.x===x&&t.y===y)) throw Error('Asteroid mass blocks that hex.');
    b.commands[pid] = { type, unitId: unit.id, x, y };
  } else if (type === 'attack') {
    const target = b.units.find(u => u.id === cmd.targetId && u.side === 'hostile' && u.hp > 0);
    if (!target) throw Error('Select a living hostile target.');
    if (distance(target,unit) > Math.max(1, unit.range) * 2) throw Error('Target is outside weapon range.');
    if(!lineClear(unit,target,b.terrain||[]))throw Error('Line of sight is blocked by asteroid mass.');
    b.commands[pid] = { type, unitId: unit.id, targetId: target.id };
  } else if(type==='ability'){
    if(unit.energy < unit.abilityCost)throw Error('Not enough captain energy.');
    const target=cmd.targetId&&b.units.find(u=>u.id===cmd.targetId&&u.side==='hostile'&&u.hp>0);
    if(['broadside','overload','rift'].includes(unit.abilityId)&&!target)throw Error('Select a hostile target for this ability.');
    if(target&&distance(target,unit)>Math.max(2,unit.range)*2)throw Error('Ability target is out of range.');
    b.commands[pid]={type,unitId:unit.id,targetId:target&&target.id};
  } else throw Error('Unknown tactical command.');
  const participants = [...new Set(b.units.filter(u => u.side === 'crew' && u.hp > 0 && u.ownerPid).map(u => u.ownerPid))];
  if (participants.every(id => b.commands[id])) resolve(g);
  return b;
}
function resolve(g) {
  const b = g.battle; if (!b || b.status !== 'active') return;
  b.actionFx = [];
  for (const [pid, c] of Object.entries(b.commands)) {
    const u = b.units.find(x => x.id === c.unitId && x.hp > 0); if (!u) continue;
    if (c.type === 'move') { u.x = c.x; u.y = c.y; b.log.unshift(`${u.name} repositions.`); }
    if (c.type === 'brace') { u.shield = Math.min(u.maxShield, u.shield + 8 + (u.brace||0)); b.log.unshift(`${u.name} reinforces shields.`); }
    if(c.type==='ability'){const p=g.players.find(x=>x.id===pid);if(p)p.energy=Math.max(0,p.energy-(u.abilityCost||4));const id=u.abilityId;const t=b.units.find(x=>x.id===c.targetId&&x.hp>0);if(['broadside','overload','rift'].includes(id)&&t){b.actionFx.push({type:'beam',from:{x:u.x,y:u.y},to:{x:t.x,y:t.y},color:'#b9f7ff',at:Date.now()});const raw=Math.max(1,u.atk*(id==='broadside'?2:1.7)+4);const absorb=id==='overload'?0:Math.min(t.shield,raw);t.shield-=absorb;let dmg=raw-absorb;if((u.finisher||0)&&t.hp<t.maxHp*.5)dmg*=1.25;t.hp=Math.max(0,t.hp-dmg);if(id==='rift')t.stunned=true;const live=g.fleets.find(f=>f.id===t.id);if(live){live.shield=t.shield;live.hp=t.hp;if(live.hp<=0&&live.owner==='terran'&&live.playerId!==pid)Engine.downFleet(g,live);}b.log.unshift(`${u.name} unleashes ${id.toUpperCase()} for ${Math.round(raw)} damage.`);if(t.hp<=0&&!t.credited){t.credited=true;g.stats.kills++;const captain=g.players.find(x=>x.id===pid);if(captain){captain.kills=(captain.kills||0)+1;captain.t=captain.t||{kills:0};captain.t.kills++;if(captain.civ)captain.civ.resources.credits+=15;}if(g.fleets.some(f=>f.id===t.id&&f.owner==='leviathan')){g.doom.defeated=true; g.objective='THE LEVIATHAN IS DEAD. Research Exotic Propulsion and complete three frontier discoveries to ascend — or win by conquest, economy or diplomacy.';g.players.forEach(x=>{x.civ.resources.credits+=50;x.research=(x.research||0)+Math.ceil(100/Math.max(1,g.players.length));x.xp=(x.xp||0)+200;});b.log.unshift('THE VOID LEVIATHAN IS SLAIN. THE SIGNAL FALLS SILENT.');}}}else if(id==='cloak'){u.cloaked=true;b.log.unshift(`${u.name} phases out of hostile targeting.`);}else if(id==='repair'){for(const ally of b.units.filter(x=>x.side==='crew'&&x.hp>0)){ally.hp=Math.min(ally.maxHp,ally.hp+10);ally.shield=Math.min(ally.maxShield,ally.shield+8);const live=g.fleets.find(f=>f.id===ally.id);if(live){live.hp=ally.hp;live.shield=ally.shield;}}b.log.unshift(`${u.name} releases a repair wave across the crew.`);}else if(id==='fabricate'){for(const ally of b.units.filter(x=>x.side==='crew'&&x.hp>0)){ally.shield=Math.min(ally.maxShield,ally.shield+14);const live=g.fleets.find(f=>f.id===ally.id);if(live)live.shield=ally.shield;}const spot=[[u.x+1,u.y],[u.x-1,u.y],[u.x,u.y+1],[u.x,u.y-1]].find(([x,y])=>x>=0&&y>=0&&x<b.width&&y<b.height&&!b.units.some(v=>v.hp>0&&v.x===x&&v.y===y)&&!(b.terrain||[]).some(v=>v.x===x&&v.y===y));if(spot)b.terrain.push({x:spot[0],y:spot[1],kind:'cover',name:'Fabricated barrier'});b.log.unshift(`${u.name} fabricates a shield barrier for the crew.`);}else{u.shield=Math.min(u.maxShield,u.shield+12);b.log.unshift(`${u.name} activates ${id||'captain ability'}.`);}}
    if (c.type === 'attack') {
      const t = b.units.find(x => x.id === c.targetId && x.hp > 0); if (!t) continue;
      b.actionFx.push({type:'beam',from:{x:u.x,y:u.y},to:{x:t.x,y:t.y},color:'#63eaff',at:Date.now()}); const flankers=b.units.filter(x=>x.side===u.side&&x.id!==u.id&&x.hp>0&&distance(x,t)===1).length; let damage = Math.max(1, u.atk + Math.floor(Math.random() * 4) + Math.min(6,flankers*2)); /* 12.38.0 flanking */ if((u.finisher||0)&&t.hp<t.maxHp*.5)damage=Math.round(damage*1.25); const cover=(b.terrain||[]).some(x=>x.x===t.x&&x.y===t.y&&x.kind==='cover'); if(cover)damage=Math.max(1,Math.round(damage*.65)); const absorbed = Math.min(t.shield, damage); t.shield -= absorbed; t.hp = Math.max(0, t.hp - Math.max(1,Math.round((damage-absorbed)*(1-(t.armor||0))))); b.log.unshift(`${u.name} hits ${t.name} for ${damage} damage${flankers?` (flanking ×${flankers})`:''}.`); const liveAtk=g.fleets.find(f=>f.id===u.id); if(liveAtk)Combat.gainCombatXp(liveAtk,t.hp<=0?8:2);
      const live = g.fleets.find(f => f.id === t.id); if (live) { live.shield = t.shield; live.hp = t.hp; if(live.hp<=0&&live.owner==='terran'&&live.playerId!==pid)Engine.downFleet(g,live); } if (t.hp <= 0 && !t.credited) { t.credited = true; g.stats = g.stats || { kills: 0, colonies: 0 }; g.stats.kills++; const captain = g.players.find(p => p.id === pid); if (captain) { captain.kills = (captain.kills || 0) + 1; captain.t = captain.t || { kills: 0 }; captain.t.kills++; } if(captain&&captain.civ)captain.civ.resources.credits+=15; if(t.id&&g.fleets.find(f=>f.id===t.id&&f.owner==='leviathan')){g.doom.defeated=true; g.objective='THE LEVIATHAN IS DEAD. Research Exotic Propulsion and complete three frontier discoveries to ascend — or win by conquest, economy or diplomacy.';g.players.forEach(p=>{p.civ.resources.credits+=50;p.research=(p.research||0)+Math.ceil(100/Math.max(1,g.players.length));p.xp=(p.xp||0)+200;});b.log.unshift('THE VOID LEVIATHAN IS SLAIN. THE SIGNAL FALLS SILENT.');} }
    }
  }
  const boss=b.units.find(u=>u.side==='hostile'&&g.fleets.some(f=>f.id===u.id&&f.owner==='leviathan')&&u.hp>0);
  if(boss){const ratio=boss.hp/Math.max(1,boss.maxHp),phase=ratio<=.33?3:ratio<=.66?2:1;if(phase>(b.bossPhase||1)){b.bossPhase=phase;if(g.campaign&&g.campaign.saga)g.campaign.saga.leviathanPhase=phase;boss.shield=Math.min(boss.maxShield,boss.shield+25);boss.hp=Math.min(boss.maxHp,boss.hp+Math.round(boss.maxHp*.12));boss.atk+=3;boss.stunned=false;const bossFleet=g.fleets.find(f=>f.id===boss.id);if(bossFleet){bossFleet.hp=boss.hp;bossFleet.shield=boss.shield;}b.log.unshift(phase===2?'LEVIATHAN PHASE II · THE RIFT ARMOR OPENS.':'LEVIATHAN PHASE III · THE CORE UNLEASHES ITS GRAVITY WELL.');b.terrain=(b.terrain||[]).map(t=>t.kind==='hazard'?{...t,kind:'hazard',name:'Rift surge'}:t);}}
  b.commands = {};
  const crew = b.units.filter(u => u.side === 'crew' && u.hp > 0), foes = b.units.filter(u => u.side === 'hostile' && u.hp > 0);
  if (!foes.length || !crew.length) { b.status = 'complete'; b.phase = 'complete'; b.result = foes.length ? 'defeat' : 'victory'; b.log.unshift(b.result === 'victory' ? 'Tactical victory. Surviving fleets return to strategic command.' : 'Tactical defeat. Surviving hostiles hold the field.'); }
  else {
    // Hostiles choose the nearest visible target, advance around obstacles, then fire when in range.
    for (const e of foes) {
      const available=crew.filter(x=>x.hp>0&&!x.cloaked);const t=available.sort((a,z)=>distance(a,e)-distance(z,e))[0];if(!t)continue;
      if(e.stunned){e.stunned=false;continue;}
      if(distance(e,t)>Math.max(1,e.range||1)*2||!lineClear(e,t,b.terrain||[])){
        const options=[[Math.sign(t.x-e.x),0],[0,Math.sign(t.y-e.y)],[Math.sign(t.x-e.x),Math.sign(t.y-e.y)]].filter(v=>v[0]||v[1]).map(v=>({x:e.x+v[0],y:e.y+v[1]}));
        const next=options.filter(v=>v.x>=0&&v.y>=0&&v.x<b.width&&v.y<b.height&&!b.units.some(u=>u.hp>0&&u.id!==e.id&&u.x===v.x&&u.y===v.y)&&!(b.terrain||[]).some(h=>h.kind==='rock'&&h.x===v.x&&h.y===v.y)).sort((a,z)=>distance(a,t)-distance(z,t))[0];
        if(next){e.x=next.x;e.y=next.y;b.log.unshift(`${e.name} maneuvers for a firing solution.`);}continue;
      }
      if(t.cloaked){t.cloaked=false;continue;}b.actionFx.push({type:'beam',from:{x:e.x,y:e.y},to:{x:t.x,y:t.y},color:'#ff647f',at:Date.now()});let dmg=Math.max(1,e.atk-1);if((b.terrain||[]).some(x=>x.x===t.x&&x.y===t.y&&x.kind==='cover'))dmg=Math.max(1,Math.round(dmg*.65));dmg=Math.max(1,Math.round(dmg*(1-(t.armor||0))));const shield=Math.min(t.shield,dmg);t.shield-=shield;t.hp=Math.max(0,t.hp-(dmg-shield));const live=g.fleets.find(f=>f.id===t.id);if(live){live.shield=t.shield;live.hp=t.hp;if(live.hp<=0&&live.owner==='terran')Engine.downFleet(g,live);}b.log.unshift(`${e.name} returns fire on ${t.name} for ${dmg} damage.`);
    }
    for(const h of b.units.filter(x=>x.side==='crew'&&x.hp>0)){if((b.terrain||[]).some(t=>t.kind==='hazard'&&t.x===h.x&&t.y===h.y)){h.hp=Math.max(0,h.hp-4);b.log.unshift(`${h.name} takes 4 ion-storm damage.`);const live=g.fleets.find(f=>f.id===h.id);if(live)live.hp=h.hp;}}
    b.round++; b.phase = 'command';
    // Return fire or hazards may have destroyed the last crew ship; close the encounter now instead of leaving a dead, uncommandable battle open.
    if (!b.units.some(u => u.side === 'crew' && u.hp > 0)) { b.status = 'complete'; b.phase = 'complete'; b.result = 'defeat'; b.log.unshift('Tactical defeat. Surviving hostiles hold the field.'); }
    else if (!b.units.some(u => u.side === 'hostile' && u.hp > 0)) { b.status = 'complete'; b.phase = 'complete'; b.result = 'victory'; b.log.unshift('Tactical victory. Surviving fleets return to strategic command.'); }
  }
  b.log = b.log.slice(0, 12);
}
function publicBattle(b) { return b ? { id: b.id, status: b.status, round: b.round, phase: b.phase, width: b.width, height: b.height, terrain:(b.terrain||[]).map(t=>({...t})), bossPhase:b.bossPhase||0, units: b.units.map(u => ({ ...u })), log: b.log.slice(0, 8), lockedPlayers: Object.keys(b.commands || {}), result: b.result, actionFx:(b.actionFx||[]).map(x=>({...x,from:{...x.from},to:{...x.to}})) } : null; }
module.exports = { start, command, publicBattle };
