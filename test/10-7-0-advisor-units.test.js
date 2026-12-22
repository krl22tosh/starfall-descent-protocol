const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../engine');
const Advisor=require('../advisor');

test('10.7.0 adds a technology-gated expanded unit roster',()=>{
  for(const id of ['warclaw','broodweaver','tideguard','sentinel','lithic_colossus','sky_lancers','tidal_rangers','skyfire_interceptor','merchant_escort']) assert.ok(E.UNIT_PRODUCTION[id],`missing ${id}`);
  assert.equal(E.UNIT_PRODUCTION.warclaw.tech,'exosuits');
  assert.equal(E.UNIT_PRODUCTION.lithic_colossus.tech,'gravmap');
});

test('10.7.0 civilization-exclusive units enforce species and technology requirements',()=>{
  const g=E.createGame(107001,[]);
  const human=E.addPlayer(g,'Human Test','Vanguard',{id:'human-test'});
  const reptile=E.addPlayer(g,'Reptile Test','Vanguard',{id:'reptile-test',civ:{profile:{species:'Reptilian'}}});
  assert.equal(E.unitAvailability(g,human,'warclaw').ok,false);
  assert.match(E.unitAvailability(g,human,'warclaw').reason,/Reptilian/);
  assert.equal(E.unitAvailability(g,reptile,'warclaw').ok,false); // species matches, but Exosuits are not researched
  reptile.techs.push('exosuits');
  assert.equal(E.unitAvailability(g,reptile,'warclaw').ok,true);
  assert.equal(E.unitAvailability(g,reptile,'sentinel').ok,false);
});

test('10.7.0 advisor returns prioritized actionable guidance without mutating the campaign',()=>{
  const g=E.createGame(107002,[]);
  const p=E.addPlayer(g,'Advisor Test','Vanguard',{id:'advisor-test'});
  const before=JSON.stringify({turn:g.turn,colonies:g.colonies.length,fleets:g.fleets.length,credits:p.civ.resources.credits});
  const advice=Advisor.recommend(g,p);
  assert.ok(advice.length>0);
  assert.ok(advice.some(x=>x.id==='found-home'));
  assert.ok(advice.every(x=>typeof x.title==='string'&&typeof x.body==='string'&&typeof x.tab==='string'));
  assert.equal(JSON.stringify({turn:g.turn,colonies:g.colonies.length,fleets:g.fleets.length,credits:p.civ.resources.credits}),before);
});

test('10.7.0 public state includes advisor recommendations and per-civilization unit availability',()=>{
  const g=E.createGame(107003,[]);
  E.addPlayer(g,'Public Test','Vanguard',{id:'public-test'});
  const s=E.publicState(g);
  const p=s.players.find(x=>x.id==='public-test');
  assert.ok(Array.isArray(p.advisor));
  assert.ok(p.unitAvailability.warclaw);
  assert.ok(s.unitRoster.skyfire_interceptor);
});

test('10.7.0 Leviathan remains a globally visible map contact when spawned',()=>{
  const g=E.createGame(107004,[]);
  g.doom.spawned=true;
  const beast={id:'leviathan-test',owner:'leviathan',type:'Void Leviathan',name:'Void Leviathan',q:4,r:4,hp:260,maxHp:260,shield:50,maxShield:50,atk:15,move:2,vision:4,range:1,mp:0,ap:0};
  g.fleets.push(beast);
  const s=E.publicState(g);
  assert.ok(s.fleets.some(f=>f.id==='leviathan-test'&&f.owner==='leviathan'));
});

test('10.7.0 Bridge renders actionable advisor guidance and TV broadcasts Leviathan roaming coordinates',()=>{
  const fs=require('node:fs');
  const play=fs.readFileSync(require('node:path').join(__dirname,'../public/play.js'),'utf8');
  const tv=fs.readFileSync(require('node:path').join(__dirname,'../public/tv.js'),'utf8');
  assert.match(play,/COMMAND ADVISOR/);
  assert.match(play,/data-advisor-tab/);
  assert.match(tv,/VOID LEVIATHAN · ROAMING/);
  assert.match(tv,/LIVE POSITION \${beast.q}, \${beast.r}/);
});
