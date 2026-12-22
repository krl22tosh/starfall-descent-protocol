'use strict';
/* STARFALL 3.3 — captain specializations and field equipment. */
const TREES = {
  assault: [
    { id:'weapon_tuning', name:'Weapon Tuning', desc:'+2 tactical attack.', cost:1, effect:{ atk:2 } },
    { id:'precision_fire', name:'Precision Fire', desc:'+1 weapon range.', cost:1, req:'weapon_tuning', effect:{ range:1 } },
    { id:'finisher', name:'Finisher Protocol', desc:'+25% damage against targets below half hull.', cost:2, req:'precision_fire', effect:{ finisher:1 } }
  ],
  guardian: [
    { id:'reinforced_hull', name:'Reinforced Hull', desc:'+12 maximum hull.', cost:1, effect:{ hp:12 } },
    { id:'shield_matrix', name:'Shield Matrix', desc:'+12 maximum shields.', cost:1, req:'reinforced_hull', effect:{ shield:12 } },
    { id:'bulwark', name:'Bulwark Doctrine', desc:'Reduce incoming tactical damage by 25%.', cost:2, req:'shield_matrix', effect:{ armor:0.25 } }
  ],
  support: [
    { id:'field_medic', name:'Field Medic', desc:'Brace restores 5 additional shields.', cost:1, effect:{ brace:5 } },
    { id:'combat_sensors', name:'Combat Sensors', desc:'+1 movement and +1 range.', cost:1, req:'field_medic', effect:{ move:1, range:1 } },
    { id:'crew_coordination', name:'Crew Coordination', desc:'Tactical abilities cost less energy.', cost:2, req:'combat_sensors', effect:{ energy:1 } }
  ]
};
const GEAR = {
  ion_lance:{name:'Ion Lance',slot:'weapon',rarity:'rare',desc:'+3 attack',effect:{atk:3}},
  phase_array:{name:'Phase Array',slot:'core',rarity:'rare',desc:'+1 range, +1 movement',effect:{range:1,move:1}},
  aegis_weave:{name:'Aegis Weave',slot:'armor',rarity:'rare',desc:'+10 hull, +8 shields',effect:{hp:10,shield:8}},
  nova_coil:{name:'Nova Coil',slot:'weapon',rarity:'epic',desc:'+5 attack',effect:{atk:5}},
  void_anchor:{name:'Void Anchor',slot:'core',rarity:'epic',desc:'+20 shields, +15% damage reduction',effect:{shield:20,armor:.15}}
};
function ensure(g){ for(const p of g.players||[]){p.skillPoints=Number.isInteger(p.skillPoints)?p.skillPoints:Math.max(0,(p.level||1)-1);p.skills=p.skills||[];p.specialization=p.specialization||null;p.equipment=p.equipment||{weapon:null,armor:null,core:null};p.inventory=p.inventory||[];} return g; }
function publicCaptain(p){ensure({players:[p]});return {skillPoints:p.skillPoints,skills:[...p.skills],specialization:p.specialization,equipment:{...p.equipment},inventory:(p.inventory||[]).map(id=>({id,...GEAR[id]})),trees:Object.fromEntries(Object.entries(TREES).map(([k,v])=>[k,v.map(n=>({...n,unlocked:p.skills.includes(n.id),available:(!n.req||p.skills.includes(n.req))&&p.skillPoints>=n.cost}))]))};}
function train(g,pid,skill){ensure(g);const p=g.players.find(x=>x.id===pid);if(!p)throw Error('Captain not found.');const node=Object.values(TREES).flat().find(n=>n.id===skill);if(!node)throw Error('Unknown specialization skill.');if(p.skills.includes(skill))throw Error('Skill already unlocked.');if(node.req&&!p.skills.includes(node.req))throw Error('Unlock the prerequisite first.');if(p.skillPoints<node.cost)throw Error('Not enough skill points.');p.skillPoints-=node.cost;p.skills.push(skill);p.specialization=Object.keys(TREES).find(k=>TREES[k].some(n=>n.id===skill));return publicCaptain(p);}
function craft(g,pid,id){ensure(g);const p=g.players.find(x=>x.id===pid),d=GEAR[id];if(!p||!d)throw Error('Captain or blueprint not found.');const wallet=p.civ?.resources||g.empire,cost=d.rarity==='epic'?{credits:180,alloys:90,crystals:45}:{credits:100,alloys:50,crystals:20};for(const [k,v] of Object.entries(cost))if((wallet[k]||0)<v)throw Error(`Not enough ${k}.`);for(const [k,v] of Object.entries(cost))wallet[k]-=v;p.inventory.push(id);return publicCaptain(p);}
function equip(g,pid,id){ensure(g);const p=g.players.find(x=>x.id===pid);if(!p)throw Error('Captain not found.');if(id===null){for(const slot of Object.keys(p.equipment))p.equipment[slot]=null;return publicCaptain(p);}const d=GEAR[id];if(!d||!p.inventory.includes(id))throw Error('That item is not in your inventory.');p.equipment[d.slot]=id;return publicCaptain(p);}
function stats(p){ensure({players:[p]});const out={atk:0,hp:0,shield:0,range:0,move:0,armor:0,brace:0,finisher:0};for(const id of p.skills){const n=Object.values(TREES).flat().find(x=>x.id===id);if(n)for(const [k,v] of Object.entries(n.effect))out[k]=(out[k]||0)+v;}for(const id of Object.values(p.equipment)){const d=GEAR[id];if(d)for(const [k,v]of Object.entries(d.effect))out[k]=(out[k]||0)+v;}return out;}
module.exports={TREES,GEAR,ensure,publicCaptain,train,craft,equip,stats};
