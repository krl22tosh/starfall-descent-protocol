'use strict';
/* STARFALL engine — rules, world generation, player actions, fog of war and public state.
   Turn resolution and the faction AI live in turn.js. */
const crypto = require('crypto');
const SF = require('./public/shared.js');
const { key, dist, neighbors } = SF;
const Campaign = require('./campaign');
const Progression = require('./progression');
const Galactic = require('./galactic');
const Galaxy = require('./galaxy');
const GalaxyLayout = require('./galaxy-layout');
const Advisor = require('./advisor');
const Directives = require('./directives');
const Crew = require('./crew');
const Pacing = require('./pacing');
const Personality = require('./personality');
const Training = require('./training');
const NewWorld = require('./new-world');
const Combat = require('./combat'); /* 12.38.0 Civ combat + turrets */

const rollN = n => Math.floor(Math.random() * n) + 1;
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ───────────────────────────── DATA TABLES ───────────────────────────── */
const CLASSES = {
  Vanguard:    { role: 'Frontline Dreadnought',  ship: 'Dreadnought',      stats: { str: 3, agi: 1, int: 0, con: 3, per: 1, cha: 0 }, hp: 64, shield: 22, atk: 8, move: 3, vision: 2, energy: 8,  ability: { id: 'broadside', name: 'Broadside',    cost: 4, desc: 'Double-damage volley on a hostile in range.' } },
  Technician:  { role: 'Engineer / Hacker',      ship: 'Frigate',          stats: { str: 0, agi: 2, int: 4, con: 1, per: 2, cha: 0 }, hp: 46, shield: 28, atk: 6, move: 3, vision: 2, energy: 16, ability: { id: 'overload',  name: 'Overload',     cost: 4, desc: 'Shield-piercing surge into a target within 2 hexes.' } },
  Infiltrator: { role: 'Stealth Raider',         ship: 'Stealth Corvette', stats: { str: 1, agi: 4, int: 1, con: 1, per: 3, cha: 0 }, hp: 48, shield: 18, atk: 9, move: 4, vision: 2, energy: 12, ability: { id: 'cloak',     name: 'Phase Cloak',  cost: 4, desc: 'Enemies ignore your fleet until their next turn ends.' } },
  Medic:       { role: 'Support Tender',         ship: 'Tender',           stats: { str: 0, agi: 1, int: 3, con: 2, per: 1, cha: 2 }, hp: 52, shield: 24, atk: 5, move: 3, vision: 2, energy: 16, ability: { id: 'repair',    name: 'Repair Wave',  cost: 4, desc: 'Heal every friendly fleet and colony within 2 hexes.' } },
  Psion:       { role: 'Biotic Control Cruiser', ship: 'Psi-Cruiser',      stats: { str: 0, agi: 2, int: 3, con: 1, per: 2, cha: 2 }, hp: 46, shield: 22, atk: 7, move: 3, vision: 3, energy: 20, ability: { id: 'rift',      name: 'Mind Rift',    cost: 4, desc: 'Stun a hostile within 3 hexes and burn it for 8 damage.' } },
  Builder:     { role: 'Settlement Engineer', ship: 'Constructor', stats: { str: 1, agi: 1, int: 4, con: 2, per: 2, cha: 0 }, hp: 54, shield: 24, atk: 5, move: 3, vision: 2, energy: 14, ability: { id: 'overload', name: 'Field Fabricator', cost: 4, desc: 'Build structures and fortifications at your colonies.' } },
  Merchant:    { role: 'Trade Navigator', ship: 'Free Trader', stats: { str: 0, agi: 2, int: 3, con: 2, per: 2, cha: 3 }, hp: 50, shield: 22, atk: 5, move: 3, vision: 2, energy: 14, ability: { id: 'deepscan', name: 'Trade Network', cost: 3, desc: 'Connect your colonies with profitable trade lanes.' } },
  Settler:     { role: 'Colony Pathfinder', ship: 'Ark Ship', stats: { str: 1, agi: 2, int: 2, con: 3, per: 3, cha: 1 }, hp: 56, shield: 22, atk: 5, move: 3, vision: 3, energy: 12, ability: { id: 'repair', name: 'Field Repairs', cost: 4, desc: 'Restore hull to friendly ships within 2 hexes and repair nearby cities. (To found a city, use FOUND SETTLEMENT with a Settler Convoy.)' } },
  Scout:       { role: 'Recon Pathfinder',       ship: 'Pathfinder',       stats: { str: 1, agi: 3, int: 1, con: 2, per: 4, cha: 0 }, hp: 50, shield: 18, atk: 6, move: 4, vision: 4, energy: 10, ability: { id: 'deepscan',  name: 'Deep Scan',    cost: 3, desc: 'Map a huge radius around your fleet and reveal frontier discoveries.' } }
};

const TECHS = {
  ion:   { name: 'Ion Drives',           branch: 'Propulsion', cost: 30,  req: [],        desc: '+1 move for all fleets; Avian civilizations can commission Skyfire Interceptors.' },
  warp:  { name: 'Warp Lanes',           branch: 'Propulsion', cost: 70,  req: ['ion'],   desc: 'Nebulae and asteroid fields cost only 1 move; Merchant League governments can commission Free Trader Escorts.' },
  slip:  { name: 'Slipstream Engines',   branch: 'Propulsion', cost: 120, req: ['warp'],  desc: '+1 move and +1 vision.' },
  beam:  { name: 'Beam Focus',           branch: 'Weapons',    cost: 30,  req: [],        desc: '+2 fleet attack.' },
  range: { name: 'Long-Range Targeting', branch: 'Weapons',    cost: 70,  req: ['beam'],  desc: 'Attack range becomes 2 hexes.' },
  sing:  { name: 'Singularity Cannons',  branch: 'Weapons',    cost: 120, req: ['range'], desc: '+4 attack; shots bleed through half of shields.' },
  shield:{ name: 'Adaptive Shields',     branch: 'Defense',    cost: 30,  req: [],        desc: '+10 max shield and +5 shield regeneration.' },
  nano:  { name: 'Nanite Repair',        branch: 'Defense',    cost: 70,  req: ['shield'],desc: 'Fleets repair 6 hull each turn.' },
  aegis: { name: 'Aegis Grid',           branch: 'Defense',    cost: 120, req: ['nano'],  desc: 'Colonies +30 hull; turret buildings hit 50% harder.' },
  xeno:  { name: 'Xenobiology',          branch: 'Science',    cost: 30,  req: [],        desc: '+25% food and faster population growth.' },
  fab:   { name: 'Nanofabrication',      branch: 'Science',    cost: 70,  req: ['xeno'],  desc: '+25% alloys; buildings cost 20% less.' },
  carto: { name: 'Quantum Cartography',  branch: 'Science',    cost: 120, req: ['fab'],   desc: '+1 vision everywhere; scans reach farther and Avian civilizations unlock Aerie Sky Lancers.' },
  robotics: { name: 'Autonomous Robotics', branch: 'Science', cost: 55, req: ['xeno'], desc: 'Unlocks Engineer Corps, Defense Engineers, Insectoid Broodweaver Swarms and Synthetic Sentinel Cohorts; enables automated industry.' },
  exosuits: { name: 'Powered Exosuits', branch: 'Weapons', cost: 95, req: ['beam'], desc: 'Unlocks advanced mechanized infantry, including the Reptilian-exclusive Warclaw Assault Cohort.' },
  carrier: { name: 'Carrier Doctrine', branch: 'Propulsion', cost: 150, req: ['slip'], desc: 'Unlocks fleet carriers and advanced carrier strike doctrine.' },
  dreadnought: { name: 'Dreadnought Architecture', branch: 'Weapons', cost: 220, req: ['sing'], desc: 'Unlocks heavy dreadnoughts.' },
  command: { name: 'Strategic Command Networks', branch: 'Propulsion', cost: 185, req: ['carto','slip'], desc: 'Unlocks additional command vessels and advanced fleet coordination.' },
  sensors: { name: 'Deep Space Sensor Networks', branch: 'Science', cost: 55, req: ['carto'], desc: 'Reveals distant contacts and improves anomaly detection.' },
  gravmap: { name: 'Gravitational Mapping', branch: 'Science', cost: 85, req: ['sensors'], desc: 'Detects wormholes, temporal rifts and hidden structures; unlocks the Silicon-based Lithic Colossus.' },
  xenology: { name: 'Xenological Analysis', branch: 'Science', cost: 95, req: ['xeno'], desc: 'Unlocks advanced alien encounters, peaceful first contact and Aquatic Tideguard expeditionary troops.' },
  cloak: { name: 'Phase Cloaking', branch: 'Propulsion', cost: 140, req: ['slip','sensors'], desc: 'Unlocks cloaking systems for eligible fleets.' },
  countercloak: { name: 'Counter-Stealth Arrays', branch: 'Defense', cost: 150, req: ['sensors','aegis'], desc: 'Reveals cloaked fleets near sensor installations.' },
  archaeology: { name: 'Precursor Archaeology', branch: 'Science', cost: 110, req: ['fab'], desc: 'Unlocks deeper investigation of ancient sites and mystery chains, revealing rare civilization-specific technologies.' },
  diplomacy: { name: 'Galactic Diplomacy', branch: 'Science', cost: 75, req: ['xeno'], desc: 'Improves diplomatic action generation and unlocks treaties.' },
  logistics: { name: 'Interstellar Logistics', branch: 'Logistics', cost: 90, req: ['fab'], desc: 'Unlocks dedicated fleet tenders, field supply teams and more capable long-range expedition support. Supply vessels are designed to keep distant fleets operational rather than win direct engagements.' },
  electronic_warfare: { name: 'Electronic Warfare Doctrine', branch: 'Electronic Warfare', cost: 110, req: ['sensors','cloak'], desc: 'Unlocks electronic-warfare escorts and signal-interference units. These formations disrupt targeting and expose the importance of reconnaissance before a fleet engagement.' },
  orbital_warfare: { name: 'Orbital Assault Doctrine', branch: 'Orbital Warfare', cost: 130, req: ['range','carrier'], desc: 'Unlocks orbital drop formations and specialized siege support. Enables coordinated pressure from space and ground forces rather than relying on a single ship class.' },
  xenomedical: { name: 'Xenomedical Systems', branch: 'Medicine', cost: 105, req: ['xenology'], desc: 'Unlocks dedicated medical evacuation ships and advanced field hospitals. Reduces the strategic cost of prolonged expeditions and planetary campaigns.' },
  deep_survey: { name: 'Deep Frontier Survey', branch: 'Exploration', cost: 140, req: ['sensors','carto'], desc: 'Unlocks long-range survey cruisers and specialist anomaly teams. Improves the ability to investigate distant frontier regions before committing settlers or military forces.' },
  industrial_automation: { name: 'Industrial Automation', branch: 'Industry', cost: 115, req: ['fab','robotics'], desc: 'Unlocks autonomous construction and extraction platforms. Specialized industrial units can establish and maintain infrastructure in remote systems.' },
  void_navigation: { name: 'Void Navigation', branch: 'Propulsion', cost: 210, req: ['gravmap','slip'], desc: 'THE CARTOGRAPHY MOMENT: unlocks the deep-void crossing to the distant galaxies. Survey, colony and support hulls cross at 2 move/hex, warships at 3; supply attrition taxes every cycle in the dark. Before this, only rim shoals are enterable.' },
  exoticdrive:{ name: 'Exotic Propulsion', branch: 'Ascension', cost: 260, req: ['descent','void_navigation'], desc: 'The Exotic Drive: propulsion through the Beyond. Research it and complete three frontier discoveries to achieve Technological Ascension.' },
  descent:{ name: 'DESCENT PROTOCOL',    branch: 'Ascension',  cost: 400, req: [],        desc: 'Complete the Ascension. Requires 9 other technologies.', final: true }
};

const BUILD = {
  lab:      { name: 'Research Lab',     alloys: 50, crystals: 10, credits: 40, desc: '+4 research per turn' },
  foundry:  { name: 'Orbital Foundry',  alloys: 40, crystals: 10, credits: 40, desc: '+5 alloys per turn' },
  farm:     { name: 'Hydroponics Ring', alloys: 35, credits: 60,  desc: '+5 food per turn' },
  shipyard: { name: 'Shipyard',         alloys: 60, crystals: 20, credits: 80, desc: 'Repairs fleets in orbit by 12 each turn' },
  barracks: { name: 'Planetary Barracks', alloys: 45, credits: 35, desc: 'Recruit ground forces to capture rival strongholds' },
  defense:  { name: 'Defense Grid',     alloys: 45, crystals: 15, credits: 50, desc: '+40 city hull. Turret unit: range 2, attack 8, 60 HP — fires on hostiles in range every cycle' },
  bastion:  { name: 'Planetary Bastion', alloys: 65, crystals: 10, credits: 70, desc: 'Walls: +6 city defense strength (see attack preview); no gun of its own' },
  battery:  { name: 'Orbital Battery', alloys: 70, crystals: 25, credits: 80, desc: 'Turret unit: range 2, attack 12, 70 HP — strikes hostile fleets in range every cycle' },
  sensorArray:{ name: 'Sensor Array', alloys: 45, crystals: 25, credits: 60, desc: 'Extends this colony’s local warning and sight radius' },
  housing: { name: 'Habitat Arcology', alloys: 90, crystals: 25, credits: 110, desc: '+3 population capacity; frontier territory must be claimed with communications beacons' },
  market: { name: 'Trade Exchange', alloys: 45, crystals: 5, credits: 70, desc: '+6 credits per cycle' },
  refinery: { name: 'Resource Refinery', alloys: 75, crystals: 15, credits: 65, desc: '+3 alloys and +2 crystals per cycle' },
  dataCenter: { name: 'Quantum Data Center', alloys: 65, crystals: 30, credits: 75, desc: '+4 research per cycle; rare earths add +3 RP' },
  academy: { name: 'Command Academy', alloys: 105, crystals: 45, credits: 130, desc: '+7 research per cycle; required to commission additional commander ships' },
  biosphere: { name: 'Planetary Biosphere', alloys: 70, crystals: 15, credits: 90, desc: '+8 food per cycle and faster population growth' },
  tradeHub: { name: 'Interstellar Trade Hub', alloys: 80, crystals: 20, credits: 120, desc: '+10 credits per cycle' },
  orbitalWorks: { name: 'Orbital Works', alloys: 100, crystals: 25, credits: 100, desc: '+8 alloys per cycle' },
  shieldDome: { name: 'Planetary Shield Dome', alloys: 95, crystals: 35, credits: 110, desc: '+8 colony repair per cycle and stronger defenses' },
  precursor_archive: { name: 'Precursor Archive', alloys: 135, crystals: 75, credits: 120, unique: true, desc: '+6 research and +2 crystals per cycle; unlocked by decoding an ancient civilization archive' },
  embassy: { name: 'Embassy', alloys: 55, crystals: 10, credits: 80, desc: '+2 Diplomatic Action Points per cycle' },
  consulate: { name: 'Consulate', alloys: 40, crystals: 8, credits: 55, desc: '+1 Diplomatic Action Point per cycle' },
  diplomaticQuarter: { name: 'Diplomatic Quarter', alloys: 110, crystals: 35, credits: 145, desc: '+3 Diplomatic Action Points per cycle' },
  commsHub: { name: 'Galactic Communications Hub', alloys: 125, crystals: 45, credits: 155, desc: '+3 Diplomatic Action Points and improved contact range' },
  intelligence: { name: 'Intelligence Directorate', alloys: 120, crystals: 40, credits: 150, desc: '+2 Diplomatic Action Points and improved intelligence' },
  shieldGenerator: { name: 'Planetary Shield Generator', alloys: 125, crystals: 55, credits: 145, desc: 'Reduces bombardment damage and protects nearby territory' },
  heavyTurret: { name: 'Heavy Defense Turret', alloys: 90, crystals: 25, credits: 95, desc: 'Turret unit: range 2, attack 13, 80 HP — heavy automatic defense fire' },
  flakBattery: { name: 'Flak Battery', alloys: 100, crystals: 35, credits: 105, desc: 'Turret unit: range 3, attack 9, 65 HP — +50% vs light/fast hulls, weak vs capitals' },
  antiCapital: { name: 'Anti-Capital Cannon', alloys: 155, crystals: 65, credits: 165, desc: 'Turret unit: range 4, attack 22, 90 HP — +50% vs capital hulls, weak vs light ships' },
  antiCloak: { name: 'Counter-Cloak Scanner', alloys: 95, crystals: 50, credits: 120, desc: 'Turret unit: range 1, attack 5, 50 HP — reveals and fires on cloaked fleets' },
  bunker: { name: 'Military Bunker', alloys: 70, crystals: 12, credits: 80, desc: 'Turret unit: range 1, attack 6, 70 HP — plus city defense strength' },
  commandFortress: { name: 'Command Fortress', alloys: 180, crystals: 65, credits: 200, desc: 'Turret unit: range 2, attack 12, 120 HP — plus city defense and +1 Diplomatic Action Point' },
  researchOutpost: { name: 'Research Outpost', alloys: 65, crystals: 25, credits: 70, desc: '+3 research per cycle on a claimed hex' },
  powerStation: { name: 'Power Station', alloys: 65, crystals: 15, credits: 70, desc: '+4 credits per cycle on a claimed hex' },
  agricultureDome: { name: 'Agriculture Dome', alloys: 60, crystals: 10, credits: 75, desc: '+4 food per cycle on a claimed hex' },
  extractor: { name: 'Automated Resource Extractor', alloys: 75, crystals: 20, credits: 85, desc: 'Automatically extracts strategic resources from this node each cycle' },
  sensorOutpost: { name: 'Sensor Outpost', alloys: 70, crystals: 35, credits: 90, desc: 'Extends vision and reveals nearby cloaked units with counter-cloak technology' },
  commsRelay: { name: 'Communications Relay', alloys: 55, crystals: 20, credits: 65, desc: 'Connects frontier infrastructure and extends sensor coverage' }
};

// Placement classes are evaluated against the actual target hex; every structure occupies exactly one hex.
const BUILDING_RULES = {
  lab:{role:'science',hex:'any'},foundry:{role:'industry',hex:'any'},farm:{role:'food',hex:'fertile'},biosphere:{role:'food',hex:'fertile'},
  shipyard:{role:'logistics',hex:'orbital'},barracks:{role:'military',hex:'any'},defense:{role:'defense',hex:'edge'},bastion:{role:'defense',hex:'edge'},battery:{role:'defense',hex:'edge'},
  heavyTurret:{role:'defense',hex:'edge'},flakBattery:{role:'defense',hex:'edge'},antiCapital:{role:'defense',hex:'edge'},shieldDome:{role:'defense',hex:'any'},shieldGenerator:{role:'defense',hex:'any'},
  extractor:{role:'extraction',hex:'resource'},researchOutpost:{role:'science',hex:'any'},powerStation:{role:'energy',hex:'any'},agricultureDome:{role:'food',hex:'fertile'}
};

const WONDERS = {
  forge:       { name: 'Stellar Forge',      tech: 'ion',   alloys: 220, crystals: 50, credits: 200, wonder: true, desc: '+12 alloys per cycle, empire-wide' },
  observatory: { name: 'Grand Observatory',  tech: 'fab',   alloys: 240, crystals: 60, credits: 220, wonder: true, desc: '+10 research per cycle' },
  citadel:     { name: 'Aegis Citadel',      tech: 'nano',  alloys: 260, crystals: 60, credits: 240, wonder: true, desc: 'Every colony gains +40 hull' },
  concord:     { name: 'Concord Beacon',     tech: 'xeno',  alloys: 200, crystals: 70, credits: 260, wonder: true, desc: '+6 influence and +10 credits per cycle' },
  warpgate:    { name: 'Warp Gate',          tech: 'range', alloys: 260, crystals: 80, credits: 300, wonder: true, desc: 'All fleets gain +1 movement' }
};
const REFIT = {
  hull:   { name: 'Reinforced Hull',   alloys: 60, credits: 60,  crystals: 0,  max: 3, desc: '+8 max hull' },
  weapon: { name: 'Weapon Array',      alloys: 70, credits: 0,   crystals: 15, max: 3, desc: '+2 attack' },
  engine: { name: 'Ion Thrusters',     alloys: 80, credits: 0,   crystals: 20, max: 2, desc: '+1 movement' },
  sensor: { name: 'Sensor Suite',      alloys: 50, credits: 0,   crystals: 10, max: 2, desc: '+1 vision' },
  shield: { name: 'Shield Capacitors', alloys: 60, credits: 0,   crystals: 20, max: 3, desc: '+6 max shield' }
};
const RELICS = {
  salvage_plate: { name: 'Salvaged Hull Plate', rarity: 'general', slot: 'ship', effect: { hp: 10 }, desc: '+10 max hull', color: '#c5d3df' },
  prism_cell: { name: 'Prismatic Shield Cell', rarity: 'general', slot: 'ship', effect: { shield: 12 }, desc: '+12 max shields', color: '#77dbff' },
  phase_compass: { name: 'Phase Navigator', rarity: 'rare', slot: 'ship', effect: { move: 1, vision: 1 }, desc: '+1 movement and vision', color: '#63eaff' },
  xeno_hull: { name: 'Xenosteel Carapace', rarity: 'rare', slot: 'ship', effect: { hp: 20, shield: 8 }, desc: '+20 hull and +8 shields', color: '#6cf0bc' },
  terra_seed: { name: 'Ancient Terra Seed', rarity: 'rare', slot: 'colony', effect: { hp: 25, regen: 2 }, desc: '+25 settlement integrity and +2 repair each cycle', color: '#6cf0bc' },
  singularity_shard: { name: 'Singularity Shard', rarity: 'epic', slot: 'material', effect: {}, desc: 'A volatile crafting component', color: '#b28bff' },
  precursor_lance: { name: 'Precursor Lance', rarity: 'epic', slot: 'ship', effect: { atk: 4, range: 1 }, desc: '+4 attack and +1 range', color: '#d36bff' },
  bastion_heart: { name: 'Bastion Heart', rarity: 'epic', slot: 'colony', effect: { hp: 50, regen: 3 }, desc: '+50 settlement integrity and +3 repair each cycle', color: '#ffd166' },
  blackhole_shield: { name: 'Alien Ultra Blackhole Shield', rarity: 'legendary', slot: 'ship', effect: { hp: 20, shield: 48 }, desc: '+20 hull and +48 shields; bends incoming fire into a singularity', color: '#a78bfa', craft: true },
  void_echo: { name: 'Void Echo', rarity: 'legendary', slot: 'hero', effect: {}, desc: 'A living imprint. Required to awaken a named Voidbound Hero.', color: '#ff647f' }
};
const LOOT = { general: ['salvage_plate', 'prism_cell'], rare: ['phase_compass', 'xeno_hull', 'terra_seed'], epic: ['singularity_shard', 'precursor_lance', 'bastion_heart'], legendary: ['blackhole_shield'] };
const MISSIONS = {
  colonist:    { title: 'The Colonist',     desc: 'Found 3 colonies.',                                       goal: 3,  prog: p => p.founded },
  hunter:      { title: 'The Hunter',       desc: 'Destroy 8 enemy fleets.',                                 goal: 8,  prog: p => p.kills },
  pathfinder:  { title: 'The Pathfinder',   desc: 'Succeed at 3 anomalies.',                                 goal: 3,  prog: p => p.anoms },
  diplomat:    { title: 'The Diplomat',     desc: 'Improve relations with a power 3 times.',                 goal: 3,  prog: p => p.diploUps },
  builder:     { title: 'The Builder',      desc: 'Build 6 structures or wonders.',                          goal: 6,  prog: p => p.builds },
  labrat:      { title: 'The Lab Rat',      desc: 'Boost research 6 times.',                                 goal: 6,  prog: p => p.boosts },
  untouchable: { title: 'The Untouchable',  desc: 'Reach cycle 14 without your fleet ever being destroyed.', goal: 14, prog: (p, g) => p.downs ? 0 : g.turn, fail: p => p.downs > 0 },
  dragonslayer:{ title: 'The Dragonslayer', desc: 'Land the killing blow on the Void Leviathan.',            goal: 1,  prog: p => p.leviathanBlow ? 1 : 0 },
  tycoon:      { title: 'The Tycoon',       desc: 'Hold 1,500 credits at the end of a cycle.',               goal: 1,  prog: p => p.tycoon ? 1 : 0 },
  nestbuster:  { title: 'The Nest Buster',  desc: 'Land the killing blow on 2 enemy strongholds.',           goal: 2,  prog: p => p.nests || 0 }
};
const NEM_NAMES = {
  choir: ['Gravetooth', 'The Hollow Choirmaster', 'Sister Marrow', 'Void-Mother Ysh', 'Skreel the Unsung', 'Nightsong'],
  syndicate: ['Captain Redjack', 'Mad Molly Vex', 'Bonesaw Tiller', 'One-Eye Dray', 'Scrap Queen Orla'],
  helix: ['Arbiter Sol', 'Auditor Prime'], leviathan: ['The Key']
};
const NEM_TAUNT = {
  choir: ['{v}... your ship sang so sweetly as it broke.', 'I remember your engine song, {v}. I will learn it by heart.', 'Hush now, {v}. The hive is patient.'],
  syndicate: ['Remember me, {v}? You will.', 'That ship was a down payment, {v}. I want the rest.', 'You and me, {v}. Personal now.'],
  helix: ['{v}. An error, now corrected.', 'Your trajectory has been noted, {v}.'], leviathan: ['…{v}…']
};
const KINDS = {
  rocky: { name: 'Rocky World',      y: { alloys: 4, credits: 3 } },
  ocean: { name: 'Ocean World',      y: { food: 6, credits: 2 } },
  ice:   { name: 'Ice Moons',        y: { crystals: 3, food: 1 } },
  gas:   { name: 'Gas Giant',        y: { crystals: 3, alloys: 2 } },
  ruins: { name: 'Precursor Ruins',  y: { crystals: 2, credits: 2 } },
  forge: { name: 'Forge World',      y: { alloys: 7 } }
};

const FACTIONS = {
  choir:     { name: 'The Choir',            color: '#d36bff', stance: 0, locked: true, glyph: '◈', tag: 'A hive that sings its prey to sleep.' },
  syndicate: { name: 'Free Belt Syndicates', color: '#ff9a3d', stance: 0, glyph: '⬟', tag: 'Pirate clans that sell protection to whoever will pay.' },
  helix:     { name: 'Helix Combine',        color: '#6cf0b0', stance: 2, glyph: '⬢', tag: 'A cold technocracy that trades in knowledge.' },
  leviathan: { name: 'Void Leviathan',       color: '#ff3b5c', stance: 0, locked: true, hidden: true, glyph: '✹', tag: 'What the Signal was calling.' },
  /* 12.35.0 Phase 7 New World powers: dormant until landfall, hidden
     from public state until met (gal>0 filter in publicState). */
  mycelial:  { name: 'The Mycelial Concord', color: '#5ee8a0', stance: 2, glyph: '♧', gal: 1, tag: 'A networked biosphere that grows toward you and remembers ecological harm forever.' },
  spore:     { name: 'Spore Corsairs',       color: '#9be15d', stance: 0, locked: true, glyph: '✿', gal: 1, tag: 'They board and infect ships rather than destroying them.' },
  forge:     { name: 'The Forge Clans',      color: '#ffb35c', stance: 2, glyph: '⚒', gal: 2, tag: 'Industrial houses: diplomacy is bidding, reputation is credit.' },
  claimjumpers: { name: 'Claimjumpers',      color: '#ff8a5c', stance: 0, locked: true, glyph: '⚓', gal: 2, tag: 'They steal infrastructure instead of fighting fleets.' }
};
const STANCE = ['hostile', 'wary', 'neutral', 'friendly', 'allied'];

const UNITS = {
  drone:     { n: 'Swarm Drone',       hp: 20,  sh: 0,  atk: 5,  mv: 3, vis: 3, rng: 1, ev: 1 },
  spitter:   { n: 'Void Spitter',      hp: 28,  sh: 0,  atk: 7,  mv: 2, vis: 3, rng: 2, ev: 0 },
  brood:     { n: 'Brood Warden',      hp: 46,  sh: 6,  atk: 8,  mv: 2, vis: 3, rng: 1, ev: 0 },
  raider:    { n: 'Belt Raider',       hp: 28,  sh: 8,  atk: 6,  mv: 3, vis: 3, rng: 1, ev: 2 },
  corsair:   { n: 'Syndicate Corsair', hp: 46,  sh: 14, atk: 9,  mv: 3, vis: 3, rng: 1, ev: 1 },
  patrol:    { n: 'Helix Sentinel',    hp: 44,  sh: 22, atk: 8,  mv: 3, vis: 3, rng: 2, ev: 1 },
  leviathan: { n: 'Void Leviathan',    hp: 260, sh: 50, atk: 15, mv: 2, vis: 4, rng: 1, ev: 0 },
  /* 12.35.0 Phase 7 roster — new behaviours, not reskins (plan §10). */
  concord_tender: { n: 'Concord Seed-Tender', hp: 70, sh: 18, atk: 4, mv: 2, vis: 3, rng: 1, ev: 0 },
  spore_corsair:  { n: 'Spore Corsair',       hp: 52, sh: 10, atk: 6, mv: 3, vis: 3, rng: 1, ev: 2 },
  mother_of_gardens: { n: 'Mother of Gardens', hp: 420, sh: 40, atk: 0, mv: 1, vis: 4, rng: 1, ev: 0 },
  forge_mercenary: { n: 'Forge Clan Mercenary', hp: 76, sh: 20, atk: 11, mv: 3, vis: 3, rng: 2, ev: 0 },
  claimjumper:    { n: 'Claimjumper Tug',     hp: 44, sh: 8, atk: 3, mv: 3, vis: 3, rng: 1, ev: 2 },
  kiln:           { n: 'The Kiln',            hp: 380, sh: 30, atk: 14, mv: 1, vis: 4, rng: 1, ev: 0 }
};
const SHIP_DESIGNS = {
  gunboat: { name: 'Gunboat', hp: 38, shield: 8, atk: 7, move: 4, vision: 2, range: 1, cost: { credits: 90, alloys: 35 } },
  frigate: { name: 'Frigate', hp: 54, shield: 18, atk: 8, move: 3, vision: 2, range: 1, tech: 'ion', cost: { credits: 130, alloys: 55, crystals: 8 } },
  captain_ship: { name: 'Captain Ship', hp: 96, shield: 42, atk: 12, move: 4, vision: 6, range: 2, cargoCapacity: 2, desc: 'Personal exploration flagship. Carries two ground units; dedicated explorers remain faster.' },
  commander_ship: { name: 'Commander Ship', hp: 132, shield: 64, atk: 15, move: 3, vision: 5, range: 2, cargoCapacity: 4, desc: 'Fleet command carrier. Carries four ground units and improves fleet command.' },
  destroyer: { name: 'Destroyer', hp: 66, shield: 16, atk: 12, move: 3, vision: 2, range: 2, tech: 'range', cost: { credits: 190, alloys: 70, crystals: 20 } },
  cruiser: { name: 'Cruiser', hp: 82, shield: 30, atk: 11, move: 2, vision: 3, range: 2, tech: 'sing', cost: { credits: 260, alloys: 100, crystals: 40 } },
  carrier: { name: 'Fleet Carrier', hp: 110, shield: 42, atk: 13, move: 2, vision: 4, range: 2, tech: 'carrier', cargoCapacity: 6, cost: { credits: 360, alloys: 145, crystals: 55 } },
  assault_cruiser: { name: 'Assault Transport Cruiser', hp: 126, shield: 48, atk: 15, move: 3, vision: 4, range: 2, tech: 'carrier', cargoCapacity: 4, cost: { credits: 430, alloys: 175, crystals: 65 }, desc: 'Armored assault cruiser; carries four ground units and deploys them onto adjacent hexes.' },
  dreadnought: { name: 'Dreadnought', hp: 155, shield: 55, atk: 20, move: 2, vision: 3, range: 3, tech: 'dreadnought', cost: { credits: 520, alloys: 220, crystals: 90 } },
  command_vessel: { name: 'Command Cruiser', hp: 125, shield: 58, atk: 12, move: 3, vision: 5, range: 2, tech: 'command', commander: true, cost: { credits: 850, alloys: 360, crystals: 160, influence: 35 } },
  supply_convoy: { name: 'Supply Convoy', hp: 42, shield: 8, atk: 0, move: 3, vision: 2, range: 0, cost: { credits: 75, alloys: 35 } },
  ancient_interceptor: { name: 'Precursor Interceptor', hp: 92, shield: 42, atk: 16, move: 4, vision: 5, range: 2, unique: true, cost: { credits: 220, alloys: 90, crystals: 35 } },
  skyfire_interceptor: { name: 'Skyfire Interceptor', hp: 78, shield: 26, atk: 17, move: 5, vision: 4, range: 2, tech: 'ion', cost: { credits: 240, alloys: 95, crystals: 25 }, species: 'Avian' },
  merchant_escort: { name: 'Free Trader Escort', hp: 88, shield: 34, atk: 12, move: 4, vision: 4, range: 2, tech: 'warp', cost: { credits: 220, alloys: 90, crystals: 20 }, government: 'Merchant League' },
  missile_frigate: { name: 'Missile Frigate', hp: 62, shield: 20, atk: 14, move: 3, vision: 3, range: 3, tech: 'range', cost: { credits: 205, alloys: 82, crystals: 24 } },
  stealth_frigate: { name: 'Ghostline Stealth Frigate', hp: 58, shield: 26, atk: 13, move: 4, vision: 5, range: 2, tech: 'electronic_warfare', cost: { credits: 255, alloys: 105, crystals: 45 } },
  survey_cruiser: { name: 'Pathfinder Survey Cruiser', hp: 88, shield: 38, atk: 7, move: 3, vision: 7, range: 1, tech: 'deep_survey', cost: { credits: 285, alloys: 110, crystals: 48 } },
  fleet_tender: { name: 'Aegis Fleet Tender', hp: 96, shield: 42, atk: 3, move: 3, vision: 4, range: 1, tech: 'logistics', cost: { credits: 230, alloys: 92, crystals: 30 } },
  medevac_ship: { name: 'Sanctuary Medevac Ship', hp: 92, shield: 46, atk: 1, move: 3, vision: 4, range: 0, tech: 'xenomedical', cost: { credits: 245, alloys: 95, crystals: 42 } },
  orbital_bomber: { name: 'Lancer Orbital Bomber', hp: 74, shield: 30, atk: 19, move: 4, vision: 3, range: 2, tech: 'orbital_warfare', cost: { credits: 290, alloys: 118, crystals: 44 } },
  void_seeker: { name: 'Void Seeker', hp: 105, shield: 60, atk: 17, move: 4, vision: 7, range: 2, tech: 'void_navigation', cost: { credits: 390, alloys: 160, crystals: 90 } },
  autonomous_constructor: { name: 'Autonomous Construction Ark', hp: 115, shield: 44, atk: 2, move: 2, vision: 4, range: 0, tech: 'industrial_automation', cost: { credits: 315, alloys: 150, crystals: 55 } }
};
const GROUND_UNITS = {
  settler: { name: 'Settler Convoy', glyph: '⌂', hp: 42, shield: 0, atk: 0, move: 3, vision: 2, range: 0 },
  scout: { name: 'Pathfinder Scout', glyph: '➤', hp: 34, shield: 4, atk: 4, move: 5, vision: 5, range: 1 },
  marines: { name: 'Marine Squad', glyph: '✚', hp: 48, shield: 0, atk: 8, move: 3, vision: 2, range: 1 },
  engineer: { name: 'Engineer Corps', glyph: '⚒', hp: 46, shield: 8, atk: 4, move: 3, vision: 3, range: 1 },
  explorer: { name: 'Frontier Explorer', glyph: '⌖', hp: 36, shield: 6, atk: 3, move: 6, vision: 6, range: 1 },
  defense_engineer: { name: 'Defense Engineer', glyph: '▦', hp: 58, shield: 12, atk: 5, move: 2, vision: 3, range: 1 },
  beacon_tender: { name: 'Beacon Tender', glyph: '⌁', hp: 48, shield: 10, atk: 2, move: 3, vision: 4, range: 1 },
  rangers: { name: 'Ranger Team', glyph: '➤', hp: 38, shield: 0, atk: 6, move: 4, vision: 4, range: 1, cost: { credits: 75, alloys: 20 }, tech: 'carto' },
  mechs: { name: 'Assault Mech', glyph: '▣', hp: 78, shield: 16, atk: 12, move: 2, vision: 2, range: 1, cost: { credits: 130, alloys: 60, crystals: 10 }, tech: 'beam' },
  medic: { name: 'Field Medic Company', glyph: '✚', hp: 44, shield: 10, atk: 3, move: 3, vision: 3, range: 1, cost: { credits: 105, alloys: 32, crystals: 10 }, tech: 'xeno' },
  combat_drones: { name: 'Combat Drone Platoon', glyph: '✥', hp: 62, shield: 24, atk: 12, move: 4, vision: 4, range: 2, cost: { credits: 155, alloys: 68, crystals: 25 }, tech: 'robotics' },
  heavy_infantry: { name: 'Powered Heavy Infantry', glyph: '⬟', hp: 92, shield: 14, atk: 16, move: 3, vision: 3, range: 1, cost: { credits: 190, alloys: 82, crystals: 18 }, tech: 'exosuits' },
  mobile_artillery: { name: 'Mobile Artillery Battery', glyph: '◉', hp: 54, shield: 4, atk: 15, move: 3, vision: 3, range: 3, cost: { credits: 185, alloys: 78, crystals: 22 }, tech: 'range' },
  anti_air: { name: 'Skyguard Anti-Air Team', glyph: '⌁', hp: 58, shield: 12, atk: 13, move: 3, vision: 4, range: 2, cost: { credits: 145, alloys: 60, crystals: 18 }, tech: 'ion' },
  recon_mech: { name: 'Recon Mech Squadron', glyph: '▣', hp: 72, shield: 20, atk: 10, move: 4, vision: 6, range: 2, cost: { credits: 185, alloys: 80, crystals: 20 }, tech: 'exosuits' },
  siege_mech: { name: 'Siege Mech Battalion', glyph: '⬢', hp: 118, shield: 22, atk: 22, move: 2, vision: 3, range: 2, cost: { credits: 275, alloys: 125, crystals: 42 }, tech: 'dreadnought' },
  artillery: { name: 'Siege Artillery', glyph: '◉', hp: 44, shield: 0, atk: 11, move: 2, vision: 2, range: 2, cost: { credits: 115, alloys: 45, crystals: 12 }, tech: 'range' },
  warclaw: { name: 'Warclaw Assault Cohort', glyph: '⚔', hp: 96, shield: 12, atk: 17, move: 3, vision: 3, range: 1, tech: 'exosuits', species: 'Reptilian', cost: { credits: 185, alloys: 82, crystals: 16 } },
  broodweaver: { name: 'Broodweaver Drone Swarm', glyph: '✥', hp: 70, shield: 22, atk: 13, move: 4, vision: 4, range: 1, tech: 'robotics', species: 'Insectoid', cost: { credits: 175, alloys: 72, crystals: 22 } },
  tideguard: { name: 'Tideguard Amphibious Corps', glyph: '◉', hp: 88, shield: 20, atk: 13, move: 4, vision: 3, range: 1, tech: 'xeno', species: 'Aquatic', cost: { credits: 170, alloys: 65, crystals: 18 } },
  sentinel: { name: 'Synthetic Sentinel Cohort', glyph: '▣', hp: 100, shield: 35, atk: 15, move: 3, vision: 4, range: 2, tech: 'robotics', species: 'Synthetic', cost: { credits: 210, alloys: 95, crystals: 28 } },
  lithic_colossus: { name: 'Lithic Colossus', glyph: '⬢', hp: 145, shield: 28, atk: 21, move: 2, vision: 3, range: 1, tech: 'gravmap', species: 'Silicon-based', cost: { credits: 260, alloys: 130, crystals: 45 } },
  sky_lancers: { name: 'Aerie Sky Lancers', glyph: '➤', hp: 68, shield: 10, atk: 12, move: 5, vision: 5, range: 1, tech: 'carto', species: 'Avian', cost: { credits: 145, alloys: 55, crystals: 10 } },
  tidal_rangers: { name: 'Tidal Ranger Cadre', glyph: '⌁', hp: 78, shield: 18, atk: 11, move: 4, vision: 5, range: 1, tech: 'xenology', species: 'Amphibious', cost: { credits: 165, alloys: 62, crystals: 18 } },
  field_logistics: { name: 'Field Logistics Company', glyph: '▤', hp: 72, shield: 16, atk: 4, move: 3, vision: 3, range: 1, tech: 'logistics', cost: { credits: 145, alloys: 62, crystals: 18 } },
  signal_jammers: { name: 'Signal Jammer Team', glyph: '⌁', hp: 58, shield: 18, atk: 5, move: 3, vision: 5, range: 2, tech: 'electronic_warfare', cost: { credits: 165, alloys: 65, crystals: 28 } },
  orbital_rangers: { name: 'Orbital Ranger Battalion', glyph: '⬇', hp: 76, shield: 20, atk: 16, move: 4, vision: 4, range: 2, tech: 'orbital_warfare', cost: { credits: 220, alloys: 88, crystals: 30 } },
  xenomedics: { name: 'Xenomedical Response Corps', glyph: '✚', hp: 66, shield: 22, atk: 4, move: 3, vision: 4, range: 1, tech: 'xenomedical', cost: { credits: 180, alloys: 68, crystals: 32 } },
  anomaly_surveyors: { name: 'Anomaly Survey Team', glyph: '⌖', hp: 54, shield: 18, atk: 3, move: 4, vision: 7, range: 1, tech: 'deep_survey', cost: { credits: 195, alloys: 72, crystals: 38 } },
  autonomous_sappers: { name: 'Autonomous Sapper Swarm', glyph: '⚒', hp: 82, shield: 28, atk: 11, move: 4, vision: 4, range: 1, tech: 'industrial_automation', cost: { credits: 215, alloys: 95, crystals: 36 } },
  void_guard: { name: 'Void Guard Exo-Cohort', glyph: '⬢', hp: 118, shield: 42, atk: 19, move: 3, vision: 4, range: 2, tech: 'void_navigation', cost: { credits: 295, alloys: 145, crystals: 70 } },
  hero: { name: 'Voidbound Champion', glyph: '✹', hp: 120, shield: 30, atk: 16, move: 3, vision: 3, range: 1, hero: true }
};
const UNIT_PRODUCTION = {
  settler:{name:'Settler Convoy',domain:'ground',design:'settler',turns:5,tech:null,cost:{credits:110,alloys:35,food:20},desc:'Found a new city on an unoccupied star system.'},
  scout:{name:'Pathfinder Scout',domain:'ground',design:'scout',turns:3,tech:null,cost:{credits:65,alloys:18},desc:'Fast exploration and long-range vision.'},
  marines:{name:'Marine Squad',domain:'ground',design:'marines',turns:4,tech:null,cost:{credits:75,alloys:28},desc:'Basic planetary defense and assault.'},
  engineer:{name:'Engineer Corps',domain:'ground',design:'engineer',turns:5,tech:'robotics',cost:{credits:95,alloys:42,crystals:8},desc:'General field construction and support.'},
  explorer:{name:'Frontier Explorer',domain:'ground',design:'explorer',turns:4,tech:'carto',cost:{credits:110,alloys:32,crystals:12},desc:'Dedicated exploration, survey missions and discovery rewards.'},
  defense_engineer:{name:'Defense Engineer',domain:'ground',design:'defense_engineer',turns:6,tech:'robotics',cost:{credits:135,alloys:70,crystals:15},desc:'Constructs armed defensive emplacements inside your territory.'},
  beacon_tender:{name:'Beacon Tender',domain:'ground',design:'beacon_tender',turns:7,tech:'carto',cost:{credits:180,alloys:90,crystals:25},desc:'Establishes communications beacons to extend and connect your territory.'},
  rangers:{name:'Ranger Team',domain:'ground',design:'rangers',turns:5,tech:'carto',cost:{credits:95,alloys:30},desc:'Elite reconnaissance and rapid response.'},
  mechs:{name:'Assault Mech',domain:'ground',design:'mechs',turns:7,tech:'exosuits',cost:{credits:160,alloys:75,crystals:15},desc:'Heavy mechanized assault unit.'},
  medic:{name:'Field Medic Company',domain:'ground',design:'medic',turns:5,tech:'xeno',cost:{credits:120,alloys:38,crystals:12},desc:'Repairs nearby friendly ground units after each cycle.'},
  combat_drones:{name:'Combat Drone Platoon',domain:'ground',design:'combat_drones',turns:7,tech:'robotics',cost:{credits:175,alloys:72,crystals:26},desc:'Fast autonomous ranged infantry.'},
  heavy_infantry:{name:'Powered Heavy Infantry',domain:'ground',design:'heavy_infantry',turns:8,tech:'exosuits',cost:{credits:205,alloys:90,crystals:20},desc:'Durable frontline assault infantry.'},
  mobile_artillery:{name:'Mobile Artillery Battery',domain:'ground',design:'mobile_artillery',turns:8,tech:'range',cost:{credits:195,alloys:82,crystals:24},desc:'Mobile long-range ground support.'},
  anti_air:{name:'Skyguard Anti-Air Team',domain:'ground',design:'anti_air',turns:6,tech:'ion',cost:{credits:155,alloys:64,crystals:20},desc:'Specialized defense against fighters and airborne threats.'},
  recon_mech:{name:'Recon Mech Squadron',domain:'ground',design:'recon_mech',turns:8,tech:'exosuits',cost:{credits:195,alloys:85,crystals:22},desc:'Fast mechanized scouting and screening.'},
  siege_mech:{name:'Siege Mech Battalion',domain:'ground',design:'siege_mech',turns:12,tech:'dreadnought',cost:{credits:290,alloys:135,crystals:45},desc:'Heavy late-era assault and siege formation.'},
  artillery:{name:'Siege Artillery',domain:'ground',design:'artillery',turns:7,tech:'range',cost:{credits:145,alloys:60,crystals:15},desc:'Long-range siege and city bombardment.'},
  gunboat:{name:'Gunboat',domain:'space',design:'gunboat',turns:4,tech:null,cost:{credits:100,alloys:40},desc:'Fast patrol and escort ship.'},
  frigate:{name:'Frigate',domain:'space',design:'frigate',turns:6,tech:'ion',cost:{credits:145,alloys:60,crystals:10},desc:'Multi-role escort and combat ship.'},
  destroyer:{name:'Destroyer',domain:'space',design:'destroyer',turns:8,tech:'range',cost:{credits:210,alloys:85,crystals:25},desc:'Heavy weapons and fleet defense.'},
  cruiser:{name:'Cruiser',domain:'space',design:'cruiser',turns:10,tech:'sing',cost:{credits:285,alloys:115,crystals:45},desc:'Powerful line ship with extended range.'},
  carrier:{name:'Fleet Carrier',domain:'space',design:'carrier',turns:13,tech:'carrier',cost:{credits:390,alloys:155,crystals:60},desc:'Advanced fleet command and strike platform; carries six ground units.'},
  assault_cruiser:{name:'Assault Transport Cruiser',domain:'space',design:'assault_cruiser',turns:14,tech:'carrier',cost:{credits:450,alloys:185,crystals:70},desc:'Armored transport cruiser; carries four ground units and deploys them onto adjacent hexes.'},
  dreadnought:{name:'Dreadnought',domain:'space',design:'dreadnought',turns:17,tech:'dreadnought',cost:{credits:560,alloys:235,crystals:95},desc:'A late-era capital ship.'},
  command_vessel:{name:'Command Cruiser',domain:'space',design:'command_vessel',turns:22,tech:'command',cost:{credits:850,alloys:360,crystals:160,influence:35},desc:'An additional Commander Ship. Requires a Command Academy; no fixed fleet-wide commander limit.'},
  supply_convoy:{name:'Supply Convoy',domain:'space',design:'supply_convoy',turns:4,tech:null,cost:{credits:85,alloys:40},desc:'Autonomous relief shipment. Assigns to a friendly colony and advances each cycle; nearby warships escort it.'},
  ancient_interceptor:{name:'Precursor Interceptor',domain:'space',design:'ancient_interceptor',turns:9,tech:null,unique:true,cost:{credits:240,alloys:100,crystals:40},desc:'A rare recovered ship blueprint. Requires an archaeological expedition.'},
  skyfire_interceptor:{name:'Skyfire Interceptor',domain:'space',design:'skyfire_interceptor',turns:8,tech:'ion',species:'Avian',cost:{credits:240,alloys:95,crystals:25},desc:'Avian civilization fighter optimized for rapid interception.'},
  merchant_escort:{name:'Free Trader Escort',domain:'space',design:'merchant_escort',turns:8,tech:'warp',government:'Merchant League',cost:{credits:220,alloys:90,crystals:20},desc:'Merchant League escort ship with exceptional speed and convoy defense.'},
  warclaw:{name:'Warclaw Assault Cohort',domain:'ground',design:'warclaw',turns:8,tech:'exosuits',species:'Reptilian',cost:{credits:185,alloys:82,crystals:16},desc:'Reptilian shock infantry; powerful close-assault specialists.'},
  broodweaver:{name:'Broodweaver Drone Swarm',domain:'ground',design:'broodweaver',turns:7,tech:'robotics',species:'Insectoid',cost:{credits:175,alloys:72,crystals:22},desc:'Insectoid coordinated swarm with high mobility.'},
  tideguard:{name:'Tideguard Amphibious Corps',domain:'ground',design:'tideguard',turns:7,tech:'xeno',species:'Aquatic',cost:{credits:170,alloys:65,crystals:18},desc:'Aquatic shock troops adapted to hostile planetary environments.'},
  sentinel:{name:'Synthetic Sentinel Cohort',domain:'ground',design:'sentinel',turns:8,tech:'robotics',species:'Synthetic',cost:{credits:210,alloys:95,crystals:28},desc:'Synthetic precision-defense formation with integrated targeting.'},
  lithic_colossus:{name:'Lithic Colossus',domain:'ground',design:'lithic_colossus',turns:11,tech:'gravmap',species:'Silicon-based',cost:{credits:260,alloys:130,crystals:45},desc:'Silicon-based heavy construct; slow, resilient and devastating.'},
  sky_lancers:{name:'Aerie Sky Lancers',domain:'ground',design:'sky_lancers',turns:6,tech:'carto',species:'Avian',cost:{credits:145,alloys:55,crystals:10},desc:'Avian reconnaissance and rapid-response cadre.'},
  tidal_rangers:{name:'Tidal Ranger Cadre',domain:'ground',design:'tidal_rangers',turns:7,tech:'xenology',species:'Amphibious',cost:{credits:165,alloys:62,crystals:18},desc:'Amphibious expeditionary specialists with superior sensor reach.'},
  field_logistics:{name:'Field Logistics Company',domain:'ground',design:'field_logistics',turns:6,tech:'logistics',cost:{credits:155,alloys:66,crystals:20},desc:'A protected mobile support unit for remote garrisons and long-range ground campaigns.'},
  signal_jammers:{name:'Signal Jammer Team',domain:'ground',design:'signal_jammers',turns:7,tech:'electronic_warfare',cost:{credits:175,alloys:70,crystals:30},desc:'Disrupts hostile targeting and supports stealth operations; weak in direct firefights.'},
  orbital_rangers:{name:'Orbital Ranger Battalion',domain:'ground',design:'orbital_rangers',turns:8,tech:'orbital_warfare',cost:{credits:235,alloys:95,crystals:34},desc:'Rapid-deployment troops trained to seize landing zones and secure orbital assault corridors.'},
  xenomedics:{name:'Xenomedical Response Corps',domain:'ground',design:'xenomedics',turns:7,tech:'xenomedical',cost:{credits:190,alloys:72,crystals:34},desc:'Specialist battlefield medicine and casualty recovery for multi-species forces.'},
  anomaly_surveyors:{name:'Anomaly Survey Team',domain:'ground',design:'anomaly_surveyors',turns:8,tech:'deep_survey',cost:{credits:205,alloys:78,crystals:40},desc:'Investigates dangerous phenomena and precursor sites with extended sensor reach.'},
  autonomous_sappers:{name:'Autonomous Sapper Swarm',domain:'ground',design:'autonomous_sappers',turns:8,tech:'industrial_automation',cost:{credits:225,alloys:100,crystals:38},desc:'Robotic field engineers that prepare defensive positions and remote construction sites.'},
  void_guard:{name:'Void Guard Exo-Cohort',domain:'ground',design:'void_guard',turns:11,tech:'void_navigation',cost:{credits:305,alloys:150,crystals:75},desc:'Elite void-adapted heavy infantry equipped for spatial anomalies and high-threat frontier deployments.'},
  missile_frigate:{name:'Missile Frigate',domain:'space',design:'missile_frigate',turns:8,tech:'range',cost:{credits:220,alloys:88,crystals:26},desc:'A standoff escort that pressures enemy formations from beyond standard engagement distance.'},
  stealth_frigate:{name:'Ghostline Stealth Frigate',domain:'space',design:'stealth_frigate',turns:10,tech:'electronic_warfare',cost:{credits:270,alloys:110,crystals:48},desc:'A low-signature raider and reconnaissance ship built to approach, observe and disengage.'},
  survey_cruiser:{name:'Pathfinder Survey Cruiser',domain:'space',design:'survey_cruiser',turns:11,tech:'deep_survey',cost:{credits:300,alloys:115,crystals:50},desc:'A long-range exploration vessel with advanced sensors for mapping anomalies and new frontier regions.'},
  fleet_tender:{name:'Aegis Fleet Tender',domain:'space',design:'fleet_tender',turns:9,tech:'logistics',cost:{credits:245,alloys:98,crystals:32},desc:'A support ship for expeditionary fleets; prioritizes repairs, stores and sustained operations.'},
  medevac_ship:{name:'Sanctuary Medevac Ship',domain:'space',design:'medevac_ship',turns:9,tech:'xenomedical',cost:{credits:260,alloys:100,crystals:45},desc:'A protected medical and evacuation platform for wounded personnel and endangered colonies.'},
  orbital_bomber:{name:'Lancer Orbital Bomber',domain:'space',design:'orbital_bomber',turns:10,tech:'orbital_warfare',cost:{credits:305,alloys:122,crystals:46},desc:'A strike craft specialized in coordinated orbital support against fortified positions.'},
  void_seeker:{name:'Void Seeker',domain:'space',design:'void_seeker',turns:13,tech:'void_navigation',cost:{credits:405,alloys:165,crystals:95},desc:'A frontier vessel designed to chart routes through gravitational and spatial anomalies.'},
  autonomous_constructor:{name:'Autonomous Construction Ark',domain:'space',design:'autonomous_constructor',turns:12,tech:'industrial_automation',cost:{credits:330,alloys:155,crystals:58},desc:'A mobile industrial platform for assembling remote infrastructure and frontier installations.'}
};
// 10.11.0 common military and logistics roster additions. These are normal
// production designs, not civilization-exclusive showcase units.
Object.assign(GROUND_UNITS, {
 anti_armor_team:{name:'Anti-Armor Team',glyph:'⌖',hp:52,shield:6,atk:17,move:3,vision:3,range:2,cost:{credits:150,alloys:58,crystals:12},tech:'beam'},
 sniper_team:{name:'Sniper Team',glyph:'◎',hp:38,shield:2,atk:13,move:3,vision:6,range:3,cost:{credits:125,alloys:38,crystals:10},tech:'carto'},
 combat_engineer_vehicle:{name:'Combat Engineer Vehicle',glyph:'⚒',hp:82,shield:12,atk:8,move:3,vision:3,range:1,cost:{credits:175,alloys:88,crystals:15},tech:'robotics'},
 electronic_warfare_vehicle:{name:'Electronic Warfare Vehicle',glyph:'⌁',hp:64,shield:20,atk:7,move:4,vision:5,range:2,cost:{credits:195,alloys:72,crystals:28},tech:'countercloak'},
 heavy_siege_tank:{name:'Heavy Siege Tank',glyph:'▰',hp:128,shield:18,atk:23,move:2,vision:3,range:2,cost:{credits:265,alloys:130,crystals:35},tech:'dreadnought'},
 orbital_drop:{name:'Orbital Drop Infantry',glyph:'⬇',hp:62,shield:10,atk:12,move:4,vision:4,range:1,cost:{credits:175,alloys:70,crystals:20},tech:'carrier'},
 assault_drones:{name:'Autonomous Assault Drones',glyph:'✥',hp:68,shield:28,atk:15,move:5,vision:4,range:2,cost:{credits:205,alloys:82,crystals:30},tech:'robotics'},
 amphibious_marines:{name:'Amphibious Marines',glyph:'◉',hp:78,shield:12,atk:14,move:4,vision:4,range:1,cost:{credits:165,alloys:65,crystals:16},tech:'xeno'}
});
Object.assign(SHIP_DESIGNS, {
 scout_corvette:{name:'Scout Corvette',hp:44,shield:12,atk:5,move:5,vision:6,range:1,cost:{credits:115,alloys:42}},
 missile_frigate:{name:'Missile Frigate',hp:58,shield:18,atk:13,move:3,vision:3,range:3,tech:'range',cost:{credits:180,alloys:72,crystals:20}},
 stealth_frigate:{name:'Stealth Frigate',hp:48,shield:24,atk:8,move:4,vision:5,range:2,tech:'countercloak',cost:{credits:205,alloys:78,crystals:32}},
 heavy_cruiser:{name:'Heavy Cruiser',hp:105,shield:38,atk:16,move:2,vision:3,range:2,tech:'sing',cost:{credits:330,alloys:135,crystals:48}},
 battlecruiser:{name:'Battlecruiser',hp:132,shield:45,atk:21,move:3,vision:4,range:3,tech:'dreadnought',cost:{credits:460,alloys:185,crystals:70}},
 battleship:{name:'Battleship',hp:165,shield:58,atk:24,move:2,vision:4,range:3,tech:'dreadnought',cost:{credits:540,alloys:225,crystals:88}},
 siege_cruiser:{name:'Siege Cruiser',hp:118,shield:40,atk:19,move:2,vision:3,range:3,tech:'dreadnought',cost:{credits:430,alloys:180,crystals:72}},
 electronic_warfare_ship:{name:'Electronic Warfare Ship',hp:78,shield:46,atk:8,move:3,vision:6,range:2,tech:'countercloak',cost:{credits:290,alloys:110,crystals:55}},
 repair_tender:{name:'Repair Tender',hp:88,shield:24,atk:2,move:3,vision:4,range:0,tech:'robotics',cost:{credits:220,alloys:90,crystals:25}},
 mining_ship:{name:'Mining Ship',hp:68,shield:16,atk:2,move:3,vision:3,range:0,tech:'gravmap',cost:{credits:185,alloys:78,crystals:18}},
 survey_vessel:{name:'Survey Vessel',hp:62,shield:20,atk:3,move:4,vision:7,range:1,tech:'carto',cost:{credits:190,alloys:70,crystals:24}},
 colony_ship:{name:'Colony Ship',hp:94,shield:22,atk:0,move:3,vision:3,range:0,cost:{credits:260,alloys:110,food:25}},
 construction_vessel:{name:'Construction Vessel',hp:90,shield:30,atk:3,move:3,vision:4,range:1,tech:'robotics',cost:{credits:310,alloys:130,crystals:35}},
 supply_tender:{name:'Supply Tender',hp:72,shield:22,atk:1,move:4,vision:4,range:0,cost:{credits:185,alloys:68}}
});
for (const [id,design] of Object.entries(GROUND_UNITS)) if (!UNIT_PRODUCTION[id] && !design.hero) UNIT_PRODUCTION[id]={name:design.name,domain:'ground',design:id,turns:Math.max(5,Math.ceil((design.hp||50)/12)),tech:design.tech||null,cost:design.cost||{credits:140,alloys:55},desc:`Common ${id.replaceAll('_',' ')} formation. ${design.role||'Combined-arms support unit.'}`};
for (const [id,design] of Object.entries(SHIP_DESIGNS)) if (!UNIT_PRODUCTION[id]) UNIT_PRODUCTION[id]={name:design.name,domain:'space',design:id,turns:Math.max(5,Math.ceil((design.hp||60)/12)),tech:design.tech||null,cost:design.cost||{credits:180,alloys:70},desc:`Common ${id.replaceAll('_',' ')} starship design.`};

const COMMANDER_SKILLS = { tactics:{name:'Combat Tactics',max:3,desc:'+2 attack per rank'}, recon:{name:'Deep Recon',max:3,desc:'+1 sensor range per rank'}, logistics:{name:'Fleet Logistics',max:2,desc:'+1 movement per rank'}, shields:{name:'Shield Doctrine',max:3,desc:'+10 maximum shields per rank'}, legendary_protocol:{name:'Legendary Protocol',max:1,reqLevel:8,desc:'At commander level 8: +2 attack, +1 movement and +1 sensor range.'} };
const DIFF = { easy: 0.75, normal: 1, hard: 1.3 };

const SYS_NAMES = ['Kestrel', 'Vega', 'Ardent', 'Halcyon', 'Tycho', 'Mirage', 'Orpheus', 'Lyra', 'Cinder', 'Solace', 'Meridian', 'Aurora', 'Nyx', 'Talos', 'Pyre', 'Zenith', 'Echo', 'Sable', 'Obsidian', 'Eden', 'Caldera', 'Hyperion', 'Thule', 'Argent', 'Bastion', 'Corvus', 'Drift', 'Ember', 'Fathom', 'Gale', 'Haven', 'Icarus', 'Juno', 'Kepler', 'Lumen', 'Marrow', 'Nadir', 'Onyx', 'Paragon', 'Quill', 'Rhea', 'Selene', 'Tempest', 'Umbra', 'Vesper', 'Wraith', 'Xanadu', 'Yonder', 'Zephyr'];
const ROMAN = ['', ' II', ' III', ' IV', ' V'];

/* ───────────────────────────── WORLD GENERATION ───────────────────────────── */
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function genWorld(seed, opts = {}) {
  const rnd = mulberry32(seed), ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const tiles = {}; SF.allTiles().forEach(t => { tiles[key(t.q, t.r)] = { q: t.q, r: t.r, t: 'void' }; });
  const cr = (c, r) => ({ q: c - Math.floor(r / 2), r });
  const list = Object.values(tiles);
  const T = ct => tiles[key(ct.q, ct.r)];
  /* 12.30.0 Phase 2: galaxies are continents. Layout first, then terrain and
   * systems only inside landmasses (plus sparse rim shoals); the deep void
   * between galaxies stays ocean. multiGalaxy:false keeps the legacy
   * single-galaxy board for old saves / map option off. */
  const multi = opts.multiGalaxy !== false;
  const lay = GalaxyLayout.layout(seed, { multiGalaxy: multi, shape: opts.shape });
  GalaxyLayout.stampTiles(tiles, lay);
  const charOf = t => (lay.galaxies[t.gal] || lay.galaxies[0]).character;
  const inGalaxy = t => t.gal >= 0;
  const shoal = t => t.gal < 0 && t.shoal != null;
  const landTiles = list.filter(inGalaxy);
  const landByGal = [0, 1, 2].map(id => landTiles.filter(t => t.gal === id));
  const pickLand = (galId) => {
    const pool = galId == null ? landTiles : landByGal[galId];
    return pool[Math.floor(rnd() * pool.length)];
  };
  const nebulaClusters = multi ? 64 : 88, asteroidBelts = multi ? 54 : 72, holes = multi ? 44 : 88;
  for (let i = 0; i < nebulaClusters; i++) {
    const ct = multi ? pickLand() : cr(ri(3, SF.W - 2), ri(1, SF.H - 2)), rad = 2 + rnd() * 1.9;
    const density = multi ? .8 * charOf(ct).nebula : .8;
    list.filter(t => dist(t, ct) <= rad && (inGalaxy(t) || (shoal(t) && rnd() < .35))).forEach(t => { if (rnd() < Math.min(.95, density)) t.t = 'nebula'; });
  }
  /* Rim shoals: sparse nebula/asteroid reefs staging a future crossing. */
  if (multi) for (const t of list) {
    if (!shoal(t)) continue;
    const roll = rnd();
    if (roll < .16) t.t = 'nebula';
    else if (roll < .27) { t.t = 'asteroid'; t.rich = ri(1, 3); }
  }
  for (let i = 0; i < asteroidBelts; i++) {
    let cur = multi ? pickLand() : cr(ri(2, SF.W - 2), ri(1, SF.H - 2)), dir = ri(0, 5); const len = ri(4, 8);
    const density = multi ? charOf(cur).asteroid : 1;
    for (let s = 0; s < len; s++) { const t = T(cur); if (t && t.t !== 'hole' && (inGalaxy(t) || shoal(t)) && rnd() < Math.min(1, density)) { t.t = 'asteroid'; t.rich = ri(2, 4); t.res = rnd() < .12 ? pick(['titanium', 'helium', 'xenocrystal', 'rare-earth']) : null; if(t.res)t.resStock=36; } dir = (dir + ri(-1, 1) + 6) % 6; cur = { q: cur.q + SF.DIRS[dir][0], r: cur.r + SF.DIRS[dir][1] }; }
  }
  for (let i = 0; i < holes; i++) { const t = multi ? pickLand(0) : T(cr(ri(5, SF.W - 3), ri(2, SF.H - 2))); if (!t) continue; t.t = 'hole'; if (i < 3) neighbors(t.q, t.r).forEach(n => { const nt = tiles[key(n.q, n.r)]; if (nt && inGalaxy(nt) && rnd() < .35) nt.t = 'hole'; }); }

  const used = new Set(), blocked = new Set(); let nameIdx = 0;
  const nm = () => { const base = SYS_NAMES[(nameIdx++) % SYS_NAMES.length]; const cycle = Math.floor((nameIdx - 1) / SYS_NAMES.length); const suffix = ROMAN[cycle] ?? ` ${cycle + 1}`; return base + suffix; };
  const kindPool = ['rocky', 'rocky', 'rocky', 'ocean', 'ocean', 'ice', 'ice', 'gas', 'gas', 'gas', 'ruins', 'forge', 'forge'];
  const systems = [];
  const clearHoles = t => neighbors(t.q, t.r).forEach(n => { const nt = tiles[key(n.q, n.r)]; if (nt && nt.t === 'hole') nt.t = 'void'; });
  const place = (ct, kind, name) => { const t = T(ct); t.t = 'system'; t.rich = 2; t.sys = { n: name, k: kind }; t.a = 0; t.res = rnd() < .20 ? pick(['titanium', 'helium', 'xenocrystal', 'rare-earth']) : null; if(t.res)t.resStock=36; clearHoles(t); used.add(key(t.q, t.r)); blocked.add(key(t.q, t.r)); SF.ring(t.q,t.r,multi?1:2).forEach(x=>blocked.add(key(x.q,x.r))); systems.push(t); return t; };

  /* Named starts all live on the home continent in multi-galaxy universes;
   * distant galaxies stay dormant until Phase 7 landfall. */
  const homeSpot = (c, r) => {
    let t = T(cr(c, r));
    if (t && t.gal === 0 && t.t !== 'hole') return t;
    const home = landTiles.filter(x => x.gal === 0 && x.t !== 'hole');
    home.sort((a, b) => dist(a, cr(c, r)) - dist(b, cr(c, r)));
    return home[0];
  };
  const capital = place(multi ? homeSpot(24, 22) : cr(8, 8), 'ocean', 'Kestrel Station');
  const beacon = multi ? homeSpot(46, 36) : T(cr(Math.floor(SF.W / 2), Math.floor(SF.H / 2))); beacon.t = 'beacon'; beacon.sys = { n: 'The Shattered Signal', k: 'beacon' }; clearHoles(beacon); systems.push(beacon); blocked.add(key(beacon.q, beacon.r)); SF.ring(beacon.q, beacon.r, multi ? 1 : 2).forEach(x => blocked.add(key(x.q, x.r)));
  const helixPrime = place(multi ? homeSpot(68, 17) : cr(SF.W - 10, 5), 'rocky', 'Helix Prime'), helixTwo = place(multi ? homeSpot(58, 25) : cr(SF.W - 18, 11), 'ice', 'Helix Meridian');
  const choirSpots = multi
    ? [place(homeSpot(72, 42), 'rocky', 'Hive Alpha'), place(homeSpot(60, 56), 'gas', 'Hive Beta'), place(homeSpot(70, 60), 'ice', 'Hive Gamma')]
    : [place(cr(SF.W - 10, Math.floor(SF.H/2)), 'rocky', 'Hive Alpha'), place(cr(SF.W - 21, SF.H - 10), 'gas', 'Hive Beta'), place(cr(SF.W - 8, SF.H - 8), 'ice', 'Hive Gamma')];
  const synSpots = multi
    ? [place(homeSpot(22, 54), 'forge', 'Haven Rook'), place(homeSpot(33, 60), 'rocky', 'Haven Cutlass')]
    : [place(cr(9, SF.H - 9), 'forge', 'Haven Rook'), place(cr(20, SF.H - 6), 'rocky', 'Haven Cutlass')];
  const keep = t => !blocked.has(key(t.q,t.r)) && t.t !== 'hole' && inGalaxy(t);
  /* System budget split by continent: home carries the campaign, distant
   * galaxies are seeded rich but sparse until discovered. */
  const systemTargets = multi ? [480, 110, 110] : [740];
  for (let galId = 0; galId < systemTargets.length; galId++) {
    let count = systems.filter(x => x.t === 'system' && x.gal === galId).length;
    const pool = (multi ? landByGal[galId].slice() : list.slice());
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    for (const t of pool) {
      if (count >= systemTargets[galId]) break;
      if (!t || t.t === 'asteroid' || t.t === 'system' || !keep(t)) continue;
      if (multi && rnd() > charOf(t).systems) continue;
      place(t, pick(kindPool), nm()); count++;
      if (multi && charOf(t).richness > 1 && rnd() < .3) t.rich = Math.min(5, (t.rich || 2) + 1);
    }
  }
  const near = () => systems.filter(s => s.t === 'system' && dist(s, capital) > 1 && dist(s, capital) <= 7 && !used.has('x' + key(s.q, s.r))).length;
  for (let i = 0; near() < 6 && i < 300; i++) { const t = multi ? homeSpot(ri(16, 32), ri(15, 29)) : T(cr(ri(1, 8), ri(3, 11))); if (t && t.t !== 'asteroid' && t.t !== 'system' && keep(t) && dist(t, capital) > 2) place(t, pick(kindPool), nm()); }
  const anomalyKinds = ['cache', 'core', 'wreck', 'nursery', 'depot'];
  const specialKinds = ['ancient_knowledge','quantum_spring','exotic_matter','gravity_well','precursor_beacon','temporal_rift','nanite_cloud','energy_nexus','forgotten_arsenal','bio_sanctuary','lost_colony','dark_matter','wormhole'];
  for (let i = 0, n = 0; i < 12000 && n < 168; i++) { const t = multi ? pickLand(rnd() < .78 ? 0 : ri(1, 2)) : T(cr(ri(2, SF.W - 3), ri(1, SF.H - 2))); if (!t || !['void', 'nebula'].includes(t.t) || t.a || dist(t, capital) < 4 || systems.some(s => dist(s, t) < 1)) continue; t.a = 1; t.ak = pick(anomalyKinds); if (rnd() < .72) t.special = { kind: pick(specialKinds), discovered: false, seed: Math.floor(rnd()*1e9) }; n++; }
  // Every campaign contains one paired wormhole route, hidden until mapped or crossed.
  const wormSites=list.filter(t=>['void','nebula','asteroid'].includes(t.t)&&!t.a&&t.t!=='hole'&&(!multi||t.gal===0));
  if(wormSites.length>1){const a=wormSites[Math.floor(rnd()*wormSites.length)],b=wormSites.filter(t=>t!==a&&dist(a,t)>14).sort((x,y)=>dist(a,y)-dist(a,x))[0];if(b){a.special={kind:'wormhole',discovered:false,pair:'A'};b.special={kind:'wormhole',discovered:false,pair:'A'};}}
  // Seeded hazards make difficult terrain readable and repeatable across saves.
  for (const t of list) {
    const roll = rnd();
    if (t.t === 'nebula' && roll < .16) t.hazard = 'ion';
    else if (t.t === 'asteroid' && roll < .12) t.hazard = 'debris';
    else if (t.t === 'system' && ['forge', 'ruins'].includes(t.sys.k) && roll < .24) t.hazard = 'radiation';
    else if (t.t === 'void' && neighbors(t.q, t.r).some(n => T(n) && T(n).t === 'hole') && roll < .34) t.hazard = 'shear';
  }
  Object.values(tiles).forEach(t=>{if(t.deepVoid)t.region='deep_void';else if(t.t==='nebula')t.region='nebula';else if(t.t==='hole')t.region='deadzone';else if(t.t==='asteroid')t.region='graveyard';else if(t.t==='system'){const k=t.sys?.k;t.region=k==='ruins'?'ancient':k==='gas'?'stellar_nursery':k==='ocean'?'living':k==='forge'?'industrial':'frontier';}});
  return { tiles, capital, beacon, universeMap: GalaxyLayout.metadata(lay), spots: { choir: choirSpots, syndicate: synSpots, helix: [helixPrime, helixTwo] } };
}

function seedMysteries(g) {
  const rnd=mulberry32((g.seed||1)^0x51f15e);
  const pool = Object.values(g.tiles).filter(t => ['void','nebula','asteroid','system'].includes(t.t) && !t.a && (t.gal == null || t.gal === 0) && !g.strongholds.some(s=>s.q===t.q&&s.r===t.r));
  const prefixes=['THE SILENT','THE GLASS','THE FORGOTTEN','THE HOLLOW','THE LAST','THE DROWNED','THE PALE','THE FRACTURED','THE VANISHED'];const nouns=['EMPIRE','ARCHITECTS','OCEAN','TRANSMISSION','GATE','COVENANT','ARCHIVE','CIVILIZATION','STARFORGE'];const names=[];while(names.length<5){const n=`${prefixes[Math.floor(rnd()*prefixes.length)]} ${nouns[Math.floor(rnd()*nouns.length)]}`;if(!names.includes(n))names.push(n);}
  for (let i=0;i<5 && pool.length;i++) { const t=pool.splice(Math.floor(rnd()*pool.length),1)[0]; t.mystery={id:'m'+i,stage:0,kind:['signal','ruins','gate','life','archive'][i]}; t.a=1;t.ak='core';t.special=t.special||{kind:'precursor_beacon',discovered:false,seed:i}; g.mysteries.push({id:'m'+i,name:names[i],q:t.q,r:t.r,stage:0,discovered:false,steps:[]}); }
}

/* ───────────────────────────── GAME CREATION ───────────────────────────── */
const nid = (g, p) => p + (g.nid++);
function fx(g, type, data = {}) {
  g.fx.push({ id: ++g.fxSeq, type, ...data });
  // Major milestones also receive camera cues so the galaxy remains watchable
  // while other captains are resolving their turns.
  const milestone={found:[2,'COLONY FOUNDED',`A new settlement, ${data.name||'colony'}, has been established.`],wonder:[2,'GALACTIC WONDER COMPLETED',`${data.name||'A wonder'} has changed the strategic landscape.`],doom:[3,'MAJOR GALACTIC THREAT', 'The Leviathan has awakened.'],levelup:[1,'COMMANDER PROMOTED',`${data.name||'A commander'} has advanced.`],tech:[1,'NEW TECHNOLOGY',`${data.name||'A technology'} has been unlocked.`],destroy:data.big?[2,'MAJOR HOSTILE DESTROYED','A major hostile target has been eliminated.']:null}[type];
  if(milestone){let q=data.q,r=data.r;if((!Number.isFinite(q)||!Number.isFinite(r))&&type==='tech'){const actor=g.players.find(p=>p.id===g._actingPid);const active=actor&&g.fleets.find(f=>f.id===(actor.activeFleetId||actor.fleetId));q=active?.q;r=active?.r;}if(Number.isFinite(q)&&Number.isFinite(r))g.fx.push({id:++g.fxSeq,type:'cameraEvent',priority:milestone[0],event:type,q,r,title:milestone[1],detail:milestone[2]});}
  // Strategic camera cues are authoritative game events, not UI guesses.
  if(type==='move' && data.owner && data.owner!=='terran'){
    const path=Array.isArray(data.path)?data.path:[];const step=path[path.length-1];
    const tile=step&&g.tiles?.[key(step.q,step.r)];
    if(tile?.own&&String(tile.own).startsWith('player:'))g.fx.push({id:++g.fxSeq,type:'cameraEvent',priority:2,event:'hostile_movement',q:step.q,r:step.r,title:'HOSTILE MOVEMENT IN YOUR TERRITORY',detail:'An enemy force has entered territory claimed by your civilization.'});
  }
  if(type==='combatReport' && data.targetPlayerId){g.fx.push({id:++g.fxSeq,type:'cameraEvent',priority:3,event:'combat_report',q:(g.fleets.find(f=>f.id===data.targetId)||{}).q,r:(g.fleets.find(f=>f.id===data.targetId)||{}).r,title:'SHIP UNDER FIRE',detail:`${data.attacker} attacked ${data.target}.`});}
  if(type==='attack' && data.owner && data.owner!=='terran'){
    const to=data.to||{};const tile=g.tiles?.[key(to.q,to.r)];
    if(tile?.own&&String(tile.own).startsWith('player:'))g.fx.push({id:++g.fxSeq,type:'cameraEvent',priority:3,event:'incoming_attack',q:to.q,r:to.r,title:'YOUR FORCE IS UNDER ATTACK',detail:'Hostile weapons fire detected. Review the combat report.'});
  }
  if (g.fx.length > 140) g.fx.splice(0, g.fx.length - 140);
}
function log(g, text, kind = 'event') { g.log.unshift({ t: Date.now(), kind, text, turn: g.turn }); if (g.log.length > 120) g.log.length = 120; }
function comms(g, faction, text) { const t = String(text || '').replace(/\s+/g, ' ').slice(0, 140); if (!t) return; g.comms.unshift({ t: Date.now(), faction, text: t, turn: g.turn }); if (g.comms.length > 12) g.comms.length = 12; if (g.factions[faction]) g.factions[faction].say = t; fx(g, 'comms', { faction, text: t }); }
const techOwner = (_g, pid) => pid;
const playerTech = (g, pid) => g.players.find(p => p.id === techOwner(g, pid));
const hasTech = (g, id, pid) => { const p = playerTech(g, pid); return pid ? !!(p && (p.techs || []).includes(id)) : (g.empire.techs || []).includes(id); };
/* 12.35.0 Phase 7 helpers handed to new-world.js (no require cycle). */
const NW_HELPERS = () => ({ log, fx, beat, comms, nid, hasTech, applyDamage, explore, computeTerritory, computeVisible, makePlayerUnit });
function unitAvailability(g,p,id){const d=UNIT_PRODUCTION[id];if(!d)return{ok:false,reason:'Unknown unit'};const species=p.civ?.profile?.species||'Human';if(d.species&&d.species!==species)return{ok:false,reason:`Exclusive to ${d.species} civilizations`};if(d.government&&p.civ?.government!==d.government)return{ok:false,reason:`Requires ${d.government}`};if(d.tech&&!hasTech(g,d.tech,p.id))return{ok:false,reason:`Requires ${TECHS[d.tech]?.name||d.tech}`};if(d.unique&&!(p.unlocks||[]).includes(id))return{ok:false,reason:'Recover its unique blueprint first'};return{ok:true,reason:'Available'};}
/* Narration beats: short factual lines the narrator (AI or fallback) turns into spoken commentary. */
function beat(g, kind, text, w = 3) { g._beats = g._beats || []; g._beats.push({ kind, text, w, turn: g.turn }); if (g._beats.length > 24) g._beats.shift(); }
function say(g, text, kind = 'live') {
  const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 420); if (!t) return null;
  g.narr.unshift({ id: ++g.narrSeq, t: Date.now(), text: t, kind, turn: g.turn }); if (g.narr.length > 20) g.narr.length = 20;
  g.story = t; log(g, t, 'gm'); return g.narr[0];
}
const ACH = {
  first_blood: ['FIRST BLOOD', 'Destroy your first enemy fleet.'], pioneer: ['PIONEER', 'Found your first colony.'], frontier: ['FRONTIER', 'Hold five colonies at once.'],
  scholar: ['SCHOLAR', 'Complete your first technology.'], polymath: ['POLYMATH', 'Master five technologies.'], nest_breaker: ['NEST BREAKER', 'Destroy an enemy stronghold.'],
  wonder_maker: ['WONDER MAKER', 'Complete a wonder.'], peacemaker: ['PEACEMAKER', 'Ally with a power.'], explorer: ['EXPLORER', 'Succeed at an anomaly.'], slayer: ['LEVIATHAN SLAYER', 'Destroy the Void Leviathan.'], nemesis_slayer: ['SETTLED SCORE', 'Destroy a named nemesis.'], secret_kept: ['QUIET PROFESSIONAL', 'Complete a secret objective.'], spy_hunter: ['SPY HUNTER', 'Expose the traitor.']
};
function award(g, id, p) {
  if (g.ach[id]) return; g.ach[id] = { by: p ? p.name : 'The crew', turn: g.turn };
  const a = ACH[id]; log(g, `ACHIEVEMENT: ${a[0]} — ${a[1]}`, 'sys'); fx(g, 'achievement', { title: a[0], desc: a[1], by: p ? p.name : null });
  beat(g, 'ach', `${p ? p.name : 'The crew'} earns the ${a[0].toLowerCase()} distinction.`, 3); if (p) gainXp(g, p, 40);
}
function assignTraitor(g) {
  if (g.traitor || !g.opts.traitor || g.players.length < 3) return false;
  const p = pick(g.players); g.traitor = { pid: p.id, exposed: false, heat: 0, evidence: 0, lastSabotage: 0, objective: pick(['cripple_defenses','delay_research','feed_choir']), objectiveProgress:0, objectiveGoal:2, objectiveComplete:false }; g.accuse = {};
  log(g, 'A TRAITOR now hides among the crew. Watch each other closely.', 'sys'); fx(g, 'banner', { text: 'A TRAITOR HIDES AMONG YOU', sub: 'Someone serves the Choir', color: '#ff647f' }); fx(g, 'traitor', {});
  beat(g, 'traitor', 'A whisper moves through the fleet: one of the captains serves the hive.', 7); return true;
}
function accuse(g, p, target) {
  if (!g.opts.traitor) throw Error('Traitor mode is not active.'); if (g.players.length < 3) throw Error('Need at least 3 captains.');
  if (target && (target === p.id || !g.players.some(x => x.id === target))) throw Error('Pick another captain.');
  if (target) g.accuse[p.id] = target; else delete g.accuse[p.id];
  fx(g, 'accuse', { to: target || null });
  const need = Math.ceil(g.players.length / 2), tally = {}; Object.values(g.accuse).forEach(t => { tally[t] = (tally[t] || 0) + 1; });
  const hit = Object.keys(tally).find(t => tally[t] >= need); if (!hit) return;
  const acc = g.players.find(x => x.id === hit); g.accuse = {};
  if (g.traitor && g.traitor.pid === hit && !g.traitor.exposed) {
    g.traitor.exposed = true; g.players.filter(x=>x.id!==hit).forEach(x => { x.civ.resources.credits += Math.floor(150/Math.max(1,g.players.length-1)); gainXp(g, x, 50); x.bonus += 20; }); award(g, 'spy_hunter', null);
    log(g, `TRIBUNAL: ${acc.name} was the traitor! +150 credits.`, 'sys'); fx(g, 'banner', { text: 'THE TRAITOR IS EXPOSED', sub: acc.name, color: '#ffd166' }); beat(g, 'traitor', `The tribunal is right: ${acc.name} was the traitor all along.`, 8);
  } else {
    acc.mistrust = 1; acc.energy = 0; g.players.forEach(x=>{x.civ.resources.influence=Math.max(0,x.civ.resources.influence-10);});
    log(g, `TRIBUNAL: ${acc.name} was falsely accused. Trust is shaken (-10 influence).`, 'sys'); fx(g, 'banner', { text: 'FALSE ACCUSATION', sub: acc.name + ' is innocent', color: '#ffae5c' }); beat(g, 'traitor', `The tribunal accuses ${acc.name}, and is wrong. The real spy smiles.`, 6);
  }
}
function assignMission(g, p) {
  const taken = new Set(g.players.filter(x => x !== p && x.mission).map(x => x.mission.id)), ids = Object.keys(MISSIONS).filter(id => !taken.has(id)), id = pick(ids.length ? ids : Object.keys(MISSIONS));
  p.mission = { id, done: false, failed: false };
}
function checkMissions(g) {
  g.players.forEach(p => {
    const m = p.mission; if (!m || m.done || m.failed) return; const def = MISSIONS[m.id];
    if (def.fail && def.fail(p, g)) { m.failed = true; return; }
    if (def.prog(p, g) >= def.goal) {
      m.done = true; p.bonus += 50; gainXp(g, p, 60); p.civ.resources.credits += 150;
      log(g, 'A secret objective has been completed. (+150 credits)', 'sys'); fx(g, 'secret', {}); beat(g, 'secret', 'Someone in the crew has quietly achieved a secret aim, and told no one.', 3); award(g, 'secret_kept', p);
    }
  });
}
function upgrade(g) { // fill fields that older saves lack
  // Expand older campaigns without disturbing their explored galaxy.
  if (g.tiles) { const extra = genWorld(g.seed || Date.now(), { multiGalaxy: !!(g.universeMap && g.universeMap.multi) }).tiles; const oldBeacon = Object.values(g.tiles).find(t => t.t === 'beacon'); SF.allTiles().forEach(t => { const k = key(t.q, t.r); if (!g.tiles[k]) { const add = extra[k]; if (add && add.t === 'beacon' && oldBeacon) { g.tiles[k] = { q:t.q, r:t.r, t:'void' }; } else g.tiles[k] = add; } else if (!g.tiles[k].hazard && extra[k] && g.tiles[k].t === extra[k].t) g.tiles[k].hazard = extra[k].hazard || undefined; }); }
  g.narr = g.narr || []; g.narrSeq = g.narrSeq || 0; g.ach = g.ach || {}; g.wonders = g.wonders || []; g.council = g.council || null; g.lastCouncil = g.lastCouncil || 0; g.councilHist = g.councilHist || [];
  g.mode = g.mode || 'standard'; g.hasFoundedColony = g.hasFoundedColony ?? (g.colonies || []).some(c => c.ownerPid); g.battle = g.battle || null; g.fx = g.fx || []; g.fxSeq = g.fxSeq || 0; g.log = g.log || []; g.stats = g.stats || { kills: 0, colonies: (g.colonies || []).length }; g.empire.research = g.empire.research || 0; g.opts = g.opts || { traitor: false }; g.traitor = g.traitor || null; g.accuse = g.accuse || {}; g.surge = null;
  if ((g.rulesVersion || 0) < 640) { if (g.doom && !g.doom.spawned && !g.doom.defeated) g.doom.turn = Math.max(Number(g.doom.turn) || 0, g.mode === 'quick' ? 30 : 45); }
  g.rulesVersion = 801; g.rts = { elapsed: 0, lastEconomyAt: 0, lastAiAt: 0, speed: 1, ...(g.rts || {}), enabled: false }; g.players.forEach(p => { p.ready = false; });
  g.playerDiplomacy = g.playerDiplomacy || {}; g.factionDiplomacy = g.factionDiplomacy || {}; g.discoveries = g.discoveries || []; g.mysteries = g.mysteries || []; g.galacticHistory = g.galacticHistory || []; g.economy = g.economy || null; g.espionage = g.espionage || null; g.storylines = g.storylines || null; g.beacons = g.beacons || []; g.discoveryClaims = g.discoveryClaims || {};
  g.fleets.forEach(f => { if (f.owner === 'terran' && (f.commander || f.id === ('f' + f.playerId))) f.commander = f.commander || { level:1, xp:0, points:0, skills:{} }; });
  g.fleets.forEach(f=>{if(f.owner==='terran'&&f.unitDesign==='miner'){f.unitDesign='engineer';f.name='Frontier Engineer';delete f.mining;refreshFleet(g,f);}});
  g.fleets.forEach(f=>{f.xp=Math.max(0,Number(f.xp)||0);f.promotions=f.promotions||[];f.pendingPromotion=Math.max(0,Number(f.pendingPromotion)||0);}); /* 12.38.0 combat XP */
  g.colonies.forEach(c=>{c.turretTargeting=Combat.TARGETING_MODES.includes(c.turretTargeting)?c.turretTargeting:'weakest';c.queue=(c.queue||[]).filter(q=>q.item!=='miner');c.tier=Math.max(1,Math.min(6,Number(c.tier)||1));c.buildingLevels=c.buildingLevels||{};c.buildingSites=c.buildingSites||[]; (c.buildings||[]).forEach(id=>{c.buildingLevels[id]=Math.max(1,Number(c.buildingLevels[id])||1);}); ensureBuildingSites(g,c);});
  const legacyPlayers = new Set(g.players.filter(p=>!p.civ).map(p=>p.id));
  const legacyShare = Math.max(1, g.players.length);
  g.players.forEach(p => { if (!p.civ) { const share = {}; ['credits','alloys','crystals','food','influence'].forEach(k => share[k] = Math.floor((g.empire[k] || 0) / legacyShare)); p.civ = makeCivilization(p, { resources: share }); } p.civ.resources = { ...CIV_START, ...(p.civ.resources || {}) }; p.civ.stockpiles = p.civ.stockpiles || { titanium:0, helium:0, xenocrystal:0, 'rare-earth':0 }; p.civ.government = p.civ.government || 'Republic'; p.civ.policy = p.civ.policy || 'balanced'; p.civ.edict = p.civ.edict || null; p.civ.lastEdictTurn = p.civ.lastEdictTurn || 0; });
  g.players.forEach(p => { p.founded = p.founded || 0; p.dmg = p.dmg || 0; p.techs = legacyPlayers.has(p.id) ? Array.from(new Set([...(p.techs||[]), ...(g.empire.techs||[])])) : (p.techs || []); p.researching = p.researching || null; p.research = p.research || 0; p.mods = p.mods || { hull: 0, weapon: 0, engine: 0, sensor: 0, shield: 0 }; ['anoms', 'diploUps', 'builds', 'boosts', 'downs', 'nests', 'bonus'].forEach(k => { p[k] = p[k] || 0; }); p.t = p.t || { kills: 0, dmg: 0, found: 0, builds: 0 }; if (!p.mission) assignMission(g, p); });
  if (g.players.length && !g.colonies.some(c => c.ownerPid) && g.phase === 'play') {
    const first = g.players[0], home = g.colonies.find(c => c.capital && !c.ownerFaction) || g.colonies.find(c=>!c.ownerFaction); if (home) home.ownerPid = first.id;
  }
  g.colonies.forEach(c => { if (!c.ownerPid && !c.ownerFaction && g.players.length) c.ownerPid = (g.players.find(p => p.name === c.founder) || g.players[0]).id; });
  g.players.forEach(p => {
    if (g.colonies.some(c => c.ownerPid === p.id) || !legacyPlayers.has(p.id)) return;
    const sites = Object.values(g.tiles).filter(t => t.t === 'system' && !g.colonies.some(c => c.q === t.q && c.r === t.r) && !g.strongholds.some(s => s.q === t.q && s.r === t.r));
    sites.sort((a, b) => Math.min(...g.colonies.map(c => dist(c, b)), 99) - Math.min(...g.colonies.map(c => dist(c, a)), 99)); const s = sites[0]; if (!s) return;
    g.colonies.push({ id: nid(g, 'c'), name: s.sys.n + ' Home', q: s.q, r: s.r, kind: s.sys.k, pop: 2, hp: 80, maxHp: 80, buildings: ['shipyard'], wonders: [], growth: 0, capital: true, founder: p.name, ownerPid: p.id }); explore(g, s.q, s.r, 3, p.id);
  });
  g.colonies.forEach(c => { c.wonders = c.wonders || []; c.queue = c.queue || []; c.specialty = CITY_SPECIALTIES.includes(c.specialty) ? c.specialty : 'balanced'; c.specialtyChangedTurn = c.specialtyChangedTurn || 0; });
  g.empire.techs = Array.from(new Set([...(g.empire.techs || []), ...g.players.flatMap(p => p.techs || [])]));
  Campaign.ensure(g); Progression.ensure(g); Galactic.ensure(g);
  GalaxyLayout.ensureUniverse(g); // pre-12.30 saves load as single-galaxy, never re-carved
  NewWorld.ensure(g, NW_HELPERS()); /* 12.35.0: multi saves seed dormant continents; single-galaxy saves untouched */
  if(!g.mysteries.length)seedMysteries(g);
  Object.values(g.tiles||{}).forEach(t=>{if(t.res&&(!Number.isFinite(t.resStock)||t.resStock<=0))t.resStock=36;});
  g.players.forEach(p => {
    const ownCities = g.colonies.filter(c => c.ownerPid === p.id);
    if (ownCities.length) { g.hasFoundedColony = true; return; }
    // An expeditionary campaign has no capital until the settler founds one.
    // Repair incomplete early saves rather than leaving the player stranded.
    const living = g.fleets.filter(f => f.owner === 'terran' && f.playerId === p.id && f.hp > 0);
    let flagship = g.fleets.find(f => f.owner === 'terran' && f.playerId === p.id && (f.id === p.fleetId || f.design === 'captain_ship')) || living.find(f => f.id === p.fleetId && !f.unitDesign);
    let settler = living.find(f => f.unitDesign === 'settler');
    const old = g.fleets.find(f => f.owner === 'terran' && f.playerId === p.id);
    const origin = old || Object.values(g.tiles).filter(t => t.t === 'system' && !g.strongholds.some(x => x.q===t.q&&x.r===t.r))
      .sort((a,b) => Math.min(...g.strongholds.map(x=>dist(a,x)),99)-Math.min(...g.strongholds.map(x=>dist(b,x)),99))[0];
    if (!origin) return;
    if (!flagship) {
      const c = CLASSES[p.class] || CLASSES.Vanguard;
      flagship = { id: p.fleetId || ('f'+p.id), owner:'terran', playerId:p.id, name:p.name, cls:p.class, type:c.ship,
        commander:{level:1,xp:0,points:0,skills:{},personality:'Stoic',specialization:'Vanguard',scars:[],commendations:[],rivalries:[],legend:0,title:'Commander'},
        q:origin.q,r:origin.r,hp:1,maxHp:1,shield:0,maxShield:0,atk:1,move:1,vision:1,range:1,mp:1,ap:2,fort:0,cloak:0,ev:1 };
      refreshFleet(g,flagship); flagship.hp=flagship.maxHp; flagship.shield=flagship.maxShield; flagship.mp=flagship.move; g.fleets.push(flagship);
      p.fleetId=flagship.id;
    }
    if (!settler) {
      const pseudo={...origin,name:origin.sys?.n||'Expedition Site'};
      settler=makePlayerUnit(g,p,pseudo,'settler');
    }
    p.activeFleetId = living.some(f=>f.id===p.activeFleetId&&f.hp>0) ? p.activeFleetId : flagship.id;
    if (g.turn < 6) { [flagship,settler].forEach(f=>{f.hp=f.maxHp;f.shield=f.maxShield;}); }
  });
  // 12.9 migration: upgrade existing campaigns in place. Older saves commonly
  // contain a Frigate/flagship plus a Settler Convoy; convert that command ship
  // into the Captain Ship and add the missing Commander Ship without resetting
  // the player's campaign, colonies, units or exploration.
  g.players.forEach(p=>{
    const owned=()=>g.fleets.filter(f=>f.owner==='terran'&&f.playerId===p.id);
    // Exactly one personal Captain Ship per civilization. Legacy duplicate
    // captain hulls are retained as Commander Ships, including their crew data.
    const captainCandidates=owned().filter(f=>f.design==='captain_ship');
    let captain=captainCandidates.find(f=>f.id===p.fleetId)||captainCandidates[0]||owned().find(f=>f.id===p.fleetId&&!f.unitDesign)||owned().find(f=>!f.unitDesign&&f.domain!=='ground');
    captainCandidates.filter(f=>f!==captain).forEach((extra,index)=>{
      extra.design='commander_ship';extra.type='Commander Ship';extra.name=extra.name?.includes('Commander')?extra.name:`${p.name} · Commander Ship ${index+2}`;
      extra.cargoCapacity=Math.max(4,extra.cargoCapacity||0);extra.cargo=extra.cargo||[];
      extra.commander=extra.commander||{level:1,xp:0,points:0,skills:{},personality:'Methodical',specialization:'Quartermaster',scars:[],commendations:[],rivalries:[],legend:0,title:'Commander'};
      refreshFleet(g,extra);
    });
    if(captain&&captain.design!=='captain_ship'){
      const hpRatio=captain.maxHp>0?Math.max(.1,Math.min(1,captain.hp/captain.maxHp)):1,shieldRatio=captain.maxShield>0?Math.max(0,Math.min(1,captain.shield/captain.maxShield)):1;
      captain.design='captain_ship';captain.type='Captain Ship';captain.name=`${p.name} · Captain Ship`;captain.cargoCapacity=Math.max(2,captain.cargoCapacity||0);captain.cargo=captain.cargo||[];captain.newCaptainShield=g.turn<=12;
      captain.commander=captain.commander||{level:1,xp:0,points:0,skills:{},personality:'Methodical',specialization:'Pathfinder',scars:[],commendations:[],rivalries:[],legend:0,title:'Captain'};
      refreshFleet(g,captain);captain.hp=Math.max(1,Math.round(captain.maxHp*hpRatio));captain.shield=Math.round(captain.maxShield*shieldRatio);
    }
    if(!captain){const settler=owned().find(f=>f.unitDesign==='settler');const origin=settler||Object.values(g.tiles).find(t=>t.t==='system');if(origin){captain={id:p.fleetId||nid(g,'captain'),owner:'terran',playerId:p.id,newCaptainShield:g.turn<=12,name:`${p.name} · Captain Ship`,cls:p.class,type:'Captain Ship',design:'captain_ship',cargoCapacity:2,cargo:[],commander:{level:1,xp:0,points:0,skills:{},personality:'Methodical',specialization:'Pathfinder',scars:[],commendations:[],rivalries:[],legend:0,title:'Captain'},q:origin.q,r:origin.r,hp:1,maxHp:1,shield:0,maxShield:0,atk:1,move:1,vision:1,range:1,mp:0,ap:0,ev:1};refreshFleet(g,captain);captain.hp=captain.maxHp;captain.shield=captain.maxShield;g.fleets.push(captain);p.fleetId=captain.id;}}
    if(captain&&!owned().some(f=>f.design==='commander_ship')){
      const spot=SF.ring(captain.q,captain.r,1).find(t=>g.tiles[key(t.q,t.r)]?.t!=='hole'&&!g.fleets.some(f=>f.hp>0&&f.q===t.q&&f.r===t.r))||{q:captain.q,r:captain.r};
      const commandShip={id:nid(g,'cmd'),owner:'terran',playerId:p.id,newCaptainShield:g.turn<=12,name:`${p.name} · Commander Ship`,cls:'Unit',type:'Commander Ship',design:'commander_ship',cargoCapacity:4,cargo:[],commander:{level:1,xp:0,points:0,skills:{},personality:'Methodical',specialization:'Quartermaster',scars:[],commendations:[],rivalries:[],legend:0,title:'Commander'},q:spot.q,r:spot.r,hp:1,maxHp:1,shield:0,maxShield:0,atk:1,move:1,vision:1,range:1,mp:0,ap:0,fort:0,cloak:0,ev:1};
      refreshFleet(g,commandShip);commandShip.hp=commandShip.maxHp;commandShip.shield=commandShip.maxShield;commandShip.mp=g.turn===1?commandShip.move:0;commandShip.ap=g.turn===1?2:0;g.fleets.push(commandShip);log(g,`${p.name}'s expeditionary command fleet has been modernized with a Commander Ship.`,'sys');
    }
    if(captain){captain.name=`${p.name} · Captain Ship`;p.fleetId=captain.id;}
  });
  computeTerritory(g); computeVisible(g);
  return g;
}

function makeUnit(g, faction, type, q, r) {
  const u = UNITS[type], scale = 1 + 0.03 * (g.turn - 1), d = DIFF[g.diff] || 1;
  return { id: nid(g, 'e'), owner: faction, type, name: u.n, q, r, hp: Math.round(u.hp * scale), maxHp: Math.round(u.hp * scale), shield: Math.round(u.sh * scale), maxShield: Math.round(u.sh * scale), atk: Math.max(1, Math.round(u.atk * (0.9 + 0.1 * d) * (1 + 0.015 * (g.turn - 1)))), move: u.mv, vision: u.vis, range: u.rng, ev: u.ev, stun: 0 };
}
function makeStronghold(g, faction, kind, name, t, hp, atk) { return { id: nid(g, 's'), faction, kind, name, q: t.q, r: t.r, hp, maxHp: hp, atk, range: 1 }; }

const CIV_START = { credits: 420, alloys: 105, crystals: 38, food: 70, influence: 12 };
const CIV_GOVERNMENTS = ['Republic', 'Technocracy', 'Merchant League', 'Militarist Directorate', 'Ecological Compact'];
const CIV_POLICIES = ['balanced', 'industrial', 'research', 'expansion', 'prosperity', 'defense'];
const CITY_SPECIALTIES = ['balanced', 'industrial', 'science', 'agriculture', 'commerce', 'fortress', 'extraction'];
const CIV_EDICTS = {
  industrial_drive: { name: 'Industrial Mobilization', cost: 18, desc: '+35% alloy production for 3 cycles.' },
  research_consortium: { name: 'Research Consortium', cost: 18, desc: '+35% research output for 3 cycles.' },
  frontier_charter: { name: 'Frontier Charter', cost: 18, desc: '+50% influence and 20% cheaper colony founding for 3 cycles.' },
  public_works: { name: 'Public Works', cost: 18, desc: '+30% credits and food for 3 cycles.' },
  fortress_protocol: { name: 'Fortress Protocol', cost: 18, desc: 'Cities repair +8 hull per cycle for 3 cycles.' }
};
const CIV_AGES = [
  { id: 'frontier', name: 'Frontier Age', techs: 0, cities: 1, pop: 0, territory: 0 },
  { id: 'industrial', name: 'Industrial Age', techs: 3, cities: 2, pop: 6, territory: 8 },
  { id: 'stellar', name: 'Stellar Age', techs: 6, cities: 4, pop: 14, territory: 20 },
  { id: 'ascendant', name: 'Ascendant Age', techs: 10, cities: 6, pop: 24, territory: 36 }
];
const CIV_CREATOR = {
  species: ['Human','Reptilian','Insectoid','Aquatic','Avian','Synthetic','Amphibious','Silicon-based'],
  origins: ['Homeworld Civilization','Generation Ship','Lost Colony','Ancient Remnant','Corporate Expedition','Military Expedition','Scientific Expedition','Refugees','Underground Civilization','Artificial Creation'],
  governments: ['Democracy','Technocracy','Military Junta','Corporate Directorate','Imperial Monarchy','Collective','AI Administration','Theocracy','Council Federation','Hive Collective'],
  doctrines: ['Territorial Expansion','Peaceful Colonization','Frontier Development','Fleet Supremacy','Defensive Warfare','Free Markets','State-Controlled Industry','Galactic Cooperation','Cultural Influence','Artificial Intelligence','Biological Advancement','Cybernetic Integration'],
  homeworlds: ['Terran','Oceanic','Desert','Volcanic','Frozen','Jungle','Mountainous','Arid Steppe','Artificial World','Underground World'],
  traits: ['Industrialists','Expansionists','Technologists','Militarists','Merchants','Explorers','Adaptable','Disciplined','Industrious','Long-Lived','Communal','Opportunistic','Efficient Administrators','Genetic Pioneers'],
  flaws: ['Isolationist','Overpopulating','Militaristic Culture','Fragile Biology','Bureaucratic','Resource Hungry','Factionalized','Technological Conservatism','Corporate Greed','Aggressive'],
  perks: ['None','Master Engineers','Galactic Pioneers','Ancient Bloodline','Industrial Revolution','Scientific Renaissance','Fleet Tradition','Merchant Heritage','Adaptive Evolution','Lost Knowledge','Natural Leaders']
};
function makeCivilization(p, keep = {}) {
  const pick = (v, list, fallback) => list.includes(v) ? v : fallback;
  const profile = keep.profile || {};
  const profileClean = {
    species: pick(profile.species,CIV_CREATOR.species,'Human'), origin: pick(profile.origin,CIV_CREATOR.origins,'Homeworld Civilization'),
    government: pick(profile.government,CIV_CREATOR.governments,'Democracy'), doctrine: pick(profile.doctrine,CIV_CREATOR.doctrines,'Frontier Development'),
    homeworld: pick(profile.homeworld,CIV_CREATOR.homeworlds,'Terran'), trait: pick(profile.trait,CIV_CREATOR.traits,'Adaptable'),
    flaw: pick(profile.flaw,CIV_CREATOR.flaws,'Bureaucratic'), perk: pick(profile.perk,CIV_CREATOR.perks,'None'),
    attributes: (()=>{const out={},keys=['STR','PER','END','CHA','INT','AGI','LCK','WIL'];let points=8;for(const k of keys){const raw=Math.max(1,Math.min(10,Math.floor(Number(profile.attributes?.[k])||4)));const value=Math.min(raw,4+points);out[k]=value;points-=Math.max(0,value-4);}return out;})(),
    forceAttunement: Galaxy.FORCES.some(x=>x.id===profile.forceAttunement)?profile.forceAttunement:'gravity'
  };
  const resources = { ...CIV_START, ...(keep.resources || {}) };
  const policyForDoctrine = { 'Territorial Expansion':'expansion','Peaceful Colonization':'expansion','Frontier Development':'expansion','Fleet Supremacy':'defense','Defensive Warfare':'defense','Free Markets':'prosperity','State-Controlled Industry':'industrial','Artificial Intelligence':'research','Biological Advancement':'research','Cybernetic Integration':'research' };
  const policy = policyForDoctrine[profileClean.doctrine] || 'balanced';
  const speciesBonus = { Reptilian:{alloys:8},Insectoid:{food:15},Aquatic:{food:10},Avian:{credits:8},Synthetic:{research:8},Amphibious:{food:8},'Silicon-based':{alloys:10} }[profileClean.species] || {};
  const homeworldBonus = { Oceanic:{food:20},Desert:{credits:20},Volcanic:{alloys:20},Frozen:{crystals:10},Jungle:{food:15},Mountainous:{alloys:10},'Arid Steppe':{food:8},'Artificial World':{research:10},'Underground World':{alloys:12} }[profileClean.homeworld] || {};
  const governmentBonus = { Democracy:{influence:5},Technocracy:{research:10},'Military Junta':{alloys:20},'Corporate Directorate':{credits:40},'Imperial Monarchy':{influence:5},Collective:{food:15},'AI Administration':{research:8},Theocracy:{influence:8},'Council Federation':{influence:8},'Hive Collective':{food:10} }[profileClean.government] || {};
  for(const bonus of [speciesBonus,homeworldBonus,governmentBonus])Object.entries(bonus).forEach(([k,v])=>resources[k]=(resources[k]||0)+v);
  const a=profileClean.attributes;
  const specialBonus={alloys:Math.max(0,a.STR-4)*3,crystals:Math.max(0,a.PER-4)*2,food:Math.max(0,a.END-4)*2,influence:Math.max(0,a.CHA-4)*2,research:Math.max(0,a.INT-4)*2,credits:Math.max(0,a.AGI-4)*4,rareFinds:Math.max(0,a.LCK-4),stability:Math.max(0,a.WIL-4)};
  for(const k of ['alloys','crystals','food','influence','research','credits'])resources[k]=(resources[k]||0)+specialBonus[k];
  const originBonus = { 'Generation Ship':{food:25,crystals:12}, 'Corporate Expedition':{credits:150,alloys:25}, 'Military Expedition':{alloys:45,influence:8}, 'Scientific Expedition':{crystals:25,research:15}, 'Refugees':{food:35,influence:8}, 'Ancient Remnant':{crystals:30,research:20}, 'Lost Colony':{credits:60,food:20}, 'Underground Civilization':{alloys:25,food:15}, 'Artificial Creation':{crystals:20,research:15} }[profileClean.origin] || {};
  Object.entries(originBonus).forEach(([k,v])=>resources[k]=(resources[k]||0)+v);
  const traitBonus = { Industrialists:{alloys:20}, Expansionists:{credits:70}, Technologists:{crystals:12}, Militarists:{alloys:25}, Merchants:{credits:90}, Explorers:{crystals:15}, Adaptable:{food:12}, Disciplined:{influence:8}, Industrious:{alloys:15}, 'Efficient Administrators':{credits:35}, 'Genetic Pioneers':{research:10} }[profileClean.trait] || {};
  Object.entries(traitBonus).forEach(([k,v])=>resources[k]=(resources[k]||0)+v);
  const perkBonus = { 'Master Engineers':{alloys:35}, 'Galactic Pioneers':{credits:60}, 'Ancient Bloodline':{crystals:20}, 'Industrial Revolution':{alloys:45}, 'Scientific Renaissance':{research:25}, 'Fleet Tradition':{alloys:30}, 'Merchant Heritage':{credits:120}, 'Adaptive Evolution':{food:20}, 'Lost Knowledge':{research:20,crystals:15}, 'Natural Leaders':{influence:15} }[profileClean.perk] || {};
  Object.entries(perkBonus).forEach(([k,v])=>resources[k]=(resources[k]||0)+v);
  return { id:p.id, name:keep.name||`${p.name} Dominion`, color:p.color, government:profileClean.government, policy, profile:profileClean, specialBonuses:{...specialBonus,species:speciesBonus,homeworld:homeworldBonus,government:governmentBonus}, resources, stockpiles:{titanium:0,helium:0,xenocrystal:0,'rare-earth':0}, techs:p.techs||[], foundedTurn:keep.foundedTurn||1, score:0, diplomacy:{}, diplomacyAP:0, diplomacyIncome:0, edict:keep.edict||null, lastEdictTurn:keep.lastEdictTurn||0 };
}
function relationKey(a, b) { return [a, b].sort().join('|'); }
function playerRelation(g, a, b) { return (g.playerDiplomacy || {})[relationKey(a, b)] || { status: 'neutral' }; }

function createGame(seed, crew = [], opts = {}) {
  seed = seed || (Date.now() % 1e9);
  const w = genWorld(seed, { multiGalaxy: opts.multiGalaxy !== false, shape: opts.shape });
  const g = {
    v: 2, rulesVersion: 800, seed, name: 'THE SHATTERED SIGNAL', turn: 1, phase: 'play', hasFoundedColony: false, victory: null, paused: false, resolving: false, rts: { enabled: false, elapsed: 0, lastEconomyAt: 0, lastAiAt: 0, speed: 1 }, diff: opts.diff || 'normal', mode: opts.mode === 'quick' ? 'quick' : 'standard', opts: { traitor: !!opts.traitor }, traitor: null, accuse: {}, recap: null, surge: null,
    scene: 'The Derelict at Kestrel Reach',
    story: 'You arrive with a captain ship and one settler convoy. Find a resource-rich star system, establish your first colony, then build an empire before the Signal wakes.',
    objective: 'Explore the Reach, settle beside valuable resource deposits, build automated extraction networks, establish cities and industry, master technology, and outlast rival powers.',
    headline: 'STARFALL — DESCENT PROTOCOL',
    tiles: w.tiles, universeMap: w.universeMap, explored: {}, colonies: [], fleets: [], strongholds: [], players: [], tradeRoutes: [], playerDiplomacy: {}, factionDiplomacy: {}, beacons: [], discoveryClaims: {}, discoveries: [], mysteries: [], galacticHistory: [],
    empire: { credits: opts.mode === 'quick' ? 750 : 500, alloys: opts.mode === 'quick' ? 180 : 120, crystals: opts.mode === 'quick' ? 70 : 45, food: opts.mode === 'quick' ? 110 : 80, research: 0, influence: 10, techs: [], researching: null, progress: 0, discoveries: [], income: {} },
    factions: {}, doom: { turn: opts.doomTurn || (opts.mode === 'quick' ? 30 : 45), spawned: false, defeated: false }, beacon: { studied: 0 },
    log: [], fx: [], fxSeq: 0, epoch: Date.now() * 1000 + (seed % 1000), /* deterministic: no Math.random, seeded games stay reproducible */ stateSeq: 0, comms: [], worldEvents: [], narr: [], narrSeq: 0, ach: {}, wonders: [], council: null, lastCouncil: 0, councilHist: [], timer: { secs: opts.timer || 0, deadline: 0 }, nid: 1, stats: { kills: 0, colonies: 0 }
  };
  for (const id in FACTIONS) g.factions[id] = { id, name: FACTIONS[id].name, color: FACTIONS[id].color, stance: FACTIONS[id].stance, doctrine: 'guard', target: null, met: false, say: '', frenzy: 0 };
  // Rival civilizations use the same expeditionary opening as human captains:
  // one command fleet, one settler convoy, the same starting treasury and no free colonies/fortresses.
  const rivalStarts = { choir: w.spots.choir[0], syndicate: w.spots.syndicate[0], helix: w.spots.helix[0] };
  const rivalShips = { choir: 'drone', syndicate: 'raider', helix: 'patrol' };
  for (const fid of ['choir','syndicate','helix']) {
    const home=rivalStarts[fid], ship=makeUnit(g,fid,rivalShips[fid],home.q,home.r); ship.name=FACTIONS[fid].name+' Expeditionary Flagship'; ship.commander={level:1,xp:0,points:0,skills:{}}; g.fleets.push(ship);
    const settler={id:nid(g,'ai'),owner:fid,type:'settler',unitDesign:'settler',domain:'ground',name:FACTIONS[fid].name+' Settler Convoy',q:home.q,r:home.r,hp:42,maxHp:42,shield:0,maxShield:0,atk:0,move:3,vision:2,range:0,mp:0,ap:0,ev:0};g.fleets.push(settler);
    g.factions[fid].startPos={q:home.q,r:home.r};
    g.factions[fid].aiCiv={credits:420,alloys:105,crystals:38,food:70,influence:12,research:0,techs:[],policy:fid==='helix'?'research':fid==='syndicate'?'industrial':'expansion',coloniesFounded:0};
  }
  /* Distant continents are stronghold-seeded but dormant (Phase 2): no
   * territory, no contact, no AI until Phase 7 landfall wakes them. */
  if (w.universeMap && w.universeMap.multi) {
    for (const gal of w.universeMap.galaxies.filter(x => x.role === 'distant')) {
      const site = Object.values(g.tiles)
        .filter(t => t.gal === gal.id && t.t === 'system')
        .sort((a, b) => dist(a, gal.centre) - dist(b, gal.centre))[0];
      if (site) g.strongholds.push({ id: nid(g, 's'), faction: 'dormant', kind: 'dormant', name: 'Dormant Stronghold', q: site.q, r: site.r, hp: 160, maxHp: 160, atk: 0, range: 0, gal: gal.id, dormant: true });
    }
  }
  NewWorld.ensure(g, NW_HELPERS()); /* 12.35.0: seed dormant New World continents */
  SF.ring(w.capital.q, w.capital.r, 4).forEach(t => { g.explored[key(t.q, t.r)] = 1; });
  g.beaconPos = { q: w.beacon.q, r: w.beacon.r };
  crew.forEach(c => addPlayer(g, c.name, c.class, c));
  // Rival powers begin as expeditions and must establish their own first colonies.
  computeTerritory(g); computeVisible(g);
  log(g, 'STARFALL initialized. The expeditionary flotilla enters the Reach with a captain ship and settler convoy. The Signal stirs.', 'sys');
  beat(g, 'start', 'The captain ship and settler convoy emerge above the Reach. A first home must be found among the resource-rich systems.', 4);
  Campaign.ensure(g); Progression.ensure(g); Galactic.ensure(g);
  seedMysteries(g);
  return g;
}

function addPlayer(g, name, cls, keep = {}) {
  if (g.players.length >= 6) throw Error('The crew is full (6 players).');
  name = String(name || 'Crew').trim().slice(0, 18) || 'Crew';
  if (g.players.some(p => p.name.toLowerCase() === name.toLowerCase())) throw Error('That callsign is already in use.');
  if (!CLASSES[cls]) cls = 'Vanguard';
  const c = CLASSES[cls], used = g.players.map(p => p.color);
  let color = 0; while (used.includes(color)) color++;
  const p = { id: keep.id || 'p' + crypto.randomBytes(4).toString('hex'), token: keep.token || crypto.randomBytes(24).toString('hex'), name, class: cls, role: c.role, stats: c.stats, level: keep.level || 1, xp: keep.xp || 0, energy: c.energy, maxEnergy: c.energy, ready: false, color, kills: 0, founded: 0, dmg: 0, anoms: 0, diploUps: 0, builds: 0, boosts: 0, downs: 0, nests: 0, bonus: keep.bonus || 0, t: { kills: 0, dmg: 0, found: 0, builds: 0 }, mods: keep.mods || { hull: 0, weapon: 0, engine: 0, sensor: 0, shield: 0 }, loot: keep.loot || [], heroCreated: !!keep.heroCreated };
  assignMission(g, p); p.galacticStats={surveys:0,discoveries:0,stations:0,expeditions:0,convoys:0,escorts:0,salvage:0,defended:0,damageTaken:0,beaconsHeld:0}; p.unlocks=[];
  g.players.push(p);
  p.techs = keep.techs || []; p.researching = keep.researching || null; p.research = keep.research || 0; p.civ = makeCivilization(p, keep.civ || {});
  // Every captain begins as an expeditionary force: flagship + settler, no city.
  // Prefer a safe star system with several nearby strategic deposits, while keeping
  // co-op starts separated and away from hostile capitals.
  g.startingSites = g.startingSites || [];
  const allSites = Object.values(g.tiles).filter(t => t.t === 'system' && (t.gal == null || t.gal === 0) &&
    !g.colonies.some(x => x.q === t.q && x.r === t.r) &&
    !g.strongholds.some(x => x.q === t.q && x.r === t.r));
  const resourceSites = Object.values(g.tiles).filter(x => x.res && ['system','asteroid'].includes(x.t));
  const resourcesNear = t => resourceSites.reduce((n,x) => n + (dist(x,t) <= 5 ? 1 : 0), 0);
  // 12.10.0: rivals now open as expeditions with no strongholds, so measure distance to their start positions,
  // live fleets and colonies too. Previously this was always 999 and captains could spawn beside a hive.
  const hostileAnchors = [
    ...g.strongholds.filter(x => x.faction !== 'terran' && !x.dormant),
    ...['choir', 'syndicate', 'helix'].map(fid => g.factions[fid] && g.factions[fid].startPos).filter(Boolean),
    ...g.fleets.filter(x => x.owner !== 'terran' && x.hp > 0),
    ...g.colonies.filter(x => x.ownerFaction)
  ];
  const hostileNear = t => Math.min(999, ...hostileAnchors.map(x => dist(x,t)));
  // New captains deploy in a broad neutral interior, not beside a rival border.
  // Co-op starts are also separated so each captain has room to establish a home region.
  // 12.10.0: the opening settler must be able to reach a second settlement site on its first move.
  const sysTiles = Object.values(g.tiles).filter(x => x.t === 'system');
  const terrainCost = (q,r) => { const x = g.tiles[key(q,r)]; return !x || x.t === 'hole' ? Infinity : SF.COST[x.t]; };
  const sysKeys = new Set(sysTiles.map(x => key(x.q,x.r)));
  const siteMemo = new Map();
  const neighbourSystems = t => { const k = key(t.q,t.r); if (!siteMemo.has(k)) { const res = SF.dijkstra(t, terrainCost, 2); let n = 0; for (const [kk,c] of res.cost) if (c >= 2 && sysKeys.has(kk)) n++; siteMemo.set(k, n); } return siteMemo.get(k); };
  const connected = list => { const ok = list.filter(t => neighbourSystems(t) > 0); return ok.length ? ok : list; };
  let sites;
  if (keep.frontierJoin) {
    const otherStarts = g.fleets.filter(x => x.owner === 'terran' && x.playerId && x.playerId !== p.id && x.hp > 0);
    const otherColonies = g.colonies.filter(x => x.ownerPid && x.ownerPid !== p.id);
    const frontierDistance = t => Math.min(999, ...otherStarts.map(x => dist(x,t)), ...otherColonies.map(x => dist(x,t)));
    sites = connected(allSites.filter(t => hostileNear(t) >= 12 && frontierDistance(t) >= 12 && !g.startingSites.some(x => dist(x,t) < 8)));
    if (!sites.length) sites = allSites.filter(t => frontierDistance(t) >= 8 && !g.startingSites.some(x => dist(x,t) < 5));
    sites.sort((a,b) => (frontierDistance(b)*5 + resourcesNear(b)*14 + (b.res?5:0) + Math.min(40,hostileNear(b))) - (frontierDistance(a)*5 + resourcesNear(a)*14 + (a.res?5:0) + Math.min(40,hostileNear(a))));
  } else {
    sites = connected(allSites.filter(t => hostileNear(t) >= 20 && !g.startingSites.some(x => dist(x,t) < 14)));
    if (!sites.length) sites = connected(allSites.filter(t => hostileNear(t) >= 14 && !g.startingSites.some(x => dist(x,t) < 10)));
    if (!sites.length) sites = allSites.filter(t => !g.startingSites.some(x => dist(x,t) < 7));
    sites.sort((a,b) => {
      const score = t => resourcesNear(t)*12 + (t.res?4:0) + Math.min(60,hostileNear(t))*3;
      return score(b)-score(a);
    });
  }
  const cap = sites[0] || Object.values(g.tiles).find(t => t.t === 'system');
  if (!cap) throw Error('No suitable star system is available for the expedition.');
  g.startingSites.push({q:cap.q,r:cap.r,playerId:p.id,frontier:!!keep.frontierJoin});
  if (keep.frontierJoin) p.joinedAtTurn = g.turn;
  const f = { id: 'f' + p.id, owner: 'terran', playerId: p.id, newCaptainShield: g.turn <= 12, name: `${name} · Captain Ship`, cls, type: 'Captain Ship', design: 'captain_ship', cargoCapacity: 2, cargo: [], commander: { level:1, xp:0, points:0, skills:{}, personality:Galactic.PERSONALITIES[(g.players.length*3+g.turn)%Galactic.PERSONALITIES.length], specialization:cls==='Scout'?'Pathfinder':cls==='Vanguard'?'Vanguard':'Quartermaster', scars:[], commendations:[], rivalries:[], legend:0, title:'Captain' }, q: cap.q, r: cap.r, hp: 1, maxHp: 1, shield: 0, maxShield: 0, atk: 1, move: 1, vision: 1, range: 1, mp: 0, ap: 2, fort: 0, cloak: 0, ev: 1 };
  refreshFleet(g, f); f.hp = f.maxHp; f.shield = f.maxShield; f.mp = f.move;
  g.fleets.push(f); p.fleetId = f.id;
  const commanderSpot = SF.ring(cap.q,cap.r,1).find(t=>g.tiles[key(t.q,t.r)]?.t!=='hole'&&!g.fleets.some(x=>x.hp>0&&x.q===t.q&&x.r===t.r)) || cap;
  const commandShip = {id:nid(g,'cmd'),owner:'terran',playerId:p.id,newCaptainShield:g.turn<=12,name:`${name} · Commander Ship`,cls:'Unit',type:'Commander Ship',design:'commander_ship',cargoCapacity:4,cargo:[],commander:{level:1,xp:0,points:0,skills:{},personality:'Methodical',specialization:'Quartermaster',scars:[],commendations:[],rivalries:[],legend:0,title:'Commander'},q:commanderSpot.q,r:commanderSpot.r,hp:1,maxHp:1,shield:0,maxShield:0,atk:1,move:1,vision:1,range:1,mp:0,ap:2,fort:0,cloak:0,ev:1};
  refreshFleet(g,commandShip);commandShip.hp=commandShip.maxHp;commandShip.shield=commandShip.maxShield;commandShip.mp=commandShip.move;g.fleets.push(commandShip);
  const openingSettler = makePlayerUnit(g, p, { ...cap, name: cap.sys?.n || 'Expedition Site' }, 'settler'); p.activeFleetId = openingSettler.id;
  // 12.10.0: put the opening settler on the adjacent hex that reaches the most free settlement sites on move 1.
  { const reachable = hex => { const probe = { ...openingSettler, q: hex.q, r: hex.r }; const res = SF.dijkstra(probe, costFn(g, probe), openingSettler.mp || 3); let n = 0; for (const [k,c] of res.cost) { const t = g.tiles[k]; if (c > 0 && t && t.t === 'system' && !g.colonies.some(x => x.q === t.q && x.r === t.r) && !g.fleets.some(x => x !== openingSettler && x.hp > 0 && x.q === t.q && x.r === t.r)) n++; } return n; };
    const options = SF.ring(cap.q, cap.r, 1).filter(h => { const t = g.tiles[key(h.q,h.r)]; return t && t.t !== 'hole' && !t.deepVoid && !(t.special && !t.special.discovered) && !g.fleets.some(x => x !== openingSettler && x.hp > 0 && x.q === h.q && x.r === h.r); });
    let best = { q: openingSettler.q, r: openingSettler.r }, bestN = reachable(best);
    for (const h of options) { const n = reachable(h); if (n > bestN) { best = h; bestN = n; } }
    if (best.q !== openingSettler.q || best.r !== openingSettler.r) { openingSettler.q = best.q; openingSettler.r = best.r; explore(g, best.q, best.r, 3, p.id); } }
  log(g, `${name} takes command of a ${c.ship} (${cls}).`, 'join');
  fx(g, 'spawn', { q: f.q, r: f.r, owner: 'terran', color: p.color });
  explore(g, cap.q, cap.r, 5); computeTerritory(g); computeVisible(g);
  return p;
}

function refreshFleet(g, f) {
  if (f.owner !== 'terran') return;
  const p = g.players.find(x => x.id === f.playerId), c = CLASSES[f.cls] || CLASSES.Vanguard, lv = p ? p.level : 1;
  const m = (p && p.mods) || {};
  const d = f.design && SHIP_DESIGNS[f.design], u = f.unitDesign && GROUND_UNITS[f.unitDesign], base = u || d, gear = (f.relics || []).reduce((sum, id) => { const e = (RELICS[id] || {}).effect || {}; for (const k in e) sum[k] = (sum[k] || 0) + e[k]; return sum; }, {});
  const activeCommander=f.commander&&!f.commander.recovering?f.commander:null;const cs = activeCommander&&activeCommander.skills || {};
  const legendary=cs.legendary_protocol?1:0;
  const networkBoost = p && f.domain !== 'ground' && (g.beacons || []).some(b=>b.ownerPid===p.id&&dist(b,f)<=3&&(g.colonies.some(c=>c.ownerPid===p.id&&dist(c,b)<=4)||(g.beacons||[]).some(x=>x!==b&&x.ownerPid===p.id&&dist(x,b)<=6))) ? 1 : 0;
  const personality=activeCommander?.personality||'',specialization=activeCommander?.specialization||'';
  const cmdHp=personality==='Stoic'?6:0,cmdShield=personality==='Protective'||specialization==='Sentinel'?6:0,cmdAtk=(personality==='Bold'||specialization==='Vanguard'?2:0)+legendary*2,cmdMove=(personality==='Unorthodox'||specialization==='Quartermaster'?1:0)+legendary,cmdVision=(personality==='Methodical'||specialization==='Pathfinder'?1:0)+legendary;
  const promo = Combat.promotionBonuses(f);
  f.maxHp = (base ? base.hp : c.hp) + promo.maxHp + cmdHp + (lv - 1) * 6 + (m.hull || 0) * 8 + (gear.hp || 0) + (f.bonusHull||0); f.maxShield = (base ? base.shield : c.shield) + cmdShield + (lv - 1) * 2 + (hasTech(g, 'shield', p && p.id) ? 10 : 0) + (m.shield || 0) * 6 + (gear.shield || 0) + (cs.shields || 0) * 10 + (f.bonusShield||0);
  f.atk = (base ? base.atk : c.atk) + promo.atk + cmdAtk + Math.floor((lv - 1) / 2) + (hasTech(g, 'beam', p && p.id) ? 2 : 0) + (hasTech(g, 'sing', p && p.id) ? 4 : 0) + (m.weapon || 0) * 2 + (gear.atk || 0) + (cs.tactics || 0) * 2;
  f.move = (base ? base.move : c.move) + (f.perkMove||0) + cmdMove + (hasTech(g, 'ion', p && p.id) ? 1 : 0) + (hasTech(g, 'slip', p && p.id) ? 1 : 0) + (m.engine || 0) + (g.wonders.includes('warpgate') ? 1 : 0) + (gear.move || 0) + (cs.logistics || 0) + networkBoost;
  if(f.design==='captain_ship')f.move=Math.min(4+Math.min(1,f.shipUpgrades?.engines||0),f.move);
  if(f.design==='commander_ship')f.move=Math.min(3+Math.min(1,f.shipUpgrades?.engines||0),f.move);
  f.vision = (base ? base.vision : c.vision) + cmdVision + (hasTech(g, 'sensors', p && p.id) ? 2 : 0) + (hasTech(g, 'slip', p && p.id) ? 1 : 0) + (hasTech(g, 'carto', p && p.id) ? 1 : 0) + (m.sensor || 0) + (gear.vision || 0) + (cs.recon || 0) + (f.bonusVision||0);
  f.range = Math.max(base ? base.range : 1, hasTech(g, 'range', p && p.id) ? 2 : 1) + (gear.range || 0); if (base) f.type = base.name;
  f.hp = Math.min(f.hp, f.maxHp); f.shield = Math.min(f.shield, f.maxShield);
  if (p) { p.maxEnergy = c.energy + (lv - 1); }
}
const refreshAll = g => g.fleets.filter(f => f.owner === 'terran').forEach(f => refreshFleet(g, f));
/* 12.16.1 — Nearest settlement sites. Same rules as the founding action, ranked by travel cost from each Settler Convoy,
   so the map can highlight the few closest places a convoy can actually found a settlement instead of every eligible system. */
function settleBlockReason(g, p, t, q, r) {
  if (!t || t.t !== 'system') return 'not-system';
  if (g.colonies.some(c => c.q === q && c.r === r) || g.strongholds.some(s => s.q === q && s.r === r)) return 'occupied';
  if (t.own && t.own !== 'terran' && t.own !== `player:${p.id}`) { const rivalPid = t.own.startsWith('player:') ? t.own.slice(7) : null; const atWar = rivalPid ? playerRelation(g, p.id, rivalPid).status === 'war' : isHostile(g, t.own); if (!atWar) return 'foreign'; }
  return null;
}
function settlementSites(g, p, limit = 6) {
  const out = {}, settlers = g.fleets.filter(f => f.owner === 'terran' && f.playerId === p.id && f.hp > 0 && !f.embarkedOn && f.unitDesign === 'settler');
  if (!settlers.length) return out;
  const own = g.playerExplored && g.playerExplored[p.id], explored = own || g.explored || {};
  const sig = `${g.turn}|${Object.keys(explored).length}|${g.colonies.length}|${g.fleets.length}|${g._terrRev || 0}`; g._siteMemo = g._siteMemo || {};
  for (const s of settlers) {
    const mk = `${p.id}|${s.id}|${s.q},${s.r}|${s.mp}|${sig}`; if (g._siteMemo[mk]) { out[s.id] = g._siteMemo[mk]; continue; }
    const flood = SF.dijkstra(s, costFn(g, s), 40), cand = [];
    const taken = new Set(g.fleets.filter(f => f.hp > 0 && !f.embarkedOn && f.id !== s.id).map(f => key(f.q, f.r)));
    for (const [k, c] of flood.cost) {
      const t = g.tiles[k]; if (!t || t.t !== 'system' || !explored[k]) continue; const pos = SF.parse(k);
      if (c > 0 && taken.has(k)) continue; if (settleBlockReason(g, p, t, pos.q, pos.r)) continue;
      cand.push({ q: pos.q, r: pos.r, name: (t.sys && t.sys.n) || 'Unnamed system', kind: (t.sys && t.sys.k) || 'rocky', cost: c, turns: c === 0 ? 0 : Math.max(1, Math.ceil(c / Math.max(1, s.move || 3))), here: c === 0, rich: t.rich || 0 });
    }
    cand.sort((a, b) => a.cost - b.cost || b.rich - a.rich || a.q - b.q || a.r - b.r);
    out[s.id] = g._siteMemo[mk] = cand.slice(0, limit);
    for (const old of Object.keys(g._siteMemo)) if (!old.endsWith(sig)) delete g._siteMemo[old];
  }
  return out;
}

function makePlayerUnit(g, p, city, unitId) {
  const def=UNIT_PRODUCTION[unitId]; if(!def) throw Error('Unknown production unit.');
  const spot=findOpenUnitHex(g, city, 3);
  const f={id:nid(g,'u'),owner:'terran',playerId:p.id,newCaptainShield:g.turn<=12,name:`${def.name} · ${city.name}`,cls:'Unit',type:def.name,domain:def.domain,unitDesign:def.domain==='ground'?def.design:null,design:def.domain==='space'?def.design:null,commander:def.design==='command_vessel'?{level:1,xp:0,points:0,skills:{},personality:Galactic.PERSONALITIES[(g.turn+p.id.length)%Galactic.PERSONALITIES.length],specialization:'Quartermaster',scars:[],commendations:[],rivalries:[],legend:0,title:'Commander'}:null,q:spot.q,r:spot.r,hp:1,maxHp:1,shield:0,maxShield:0,atk:1,move:1,vision:1,range:1,mp:0,ap:2,fort:0,cloak:0,ev:1};
  refreshFleet(g,f); f.hp=f.maxHp; f.shield=f.maxShield; f.mp=f.move; g.fleets.push(f); explore(g,f.q,f.r,Math.max(2,f.vision)); fx(g,'spawn',{q:f.q,r:f.r,owner:'terran',color:p.color,unit:true}); return f;
}

/* ───────────────────────────── FOG / TERRITORY ───────────────────────────── */
function explore(g, q, r, rad, pid) { let n = 0; const own = pid ? (g.playerExplored ||= {}, g.playerExplored[pid] ||= {}) : null; SF.ring(q, r, rad).forEach(t => { const k = key(t.q, t.r); if (g.tiles[k]) { if (!g.explored[k]) { g.explored[k] = 1; n++; } if (own && !own[k]) own[k] = 1; } }); return n; }
function computeVisible(g) {
  const vis = new Set(), add = (q, r, rad) => SF.ring(q, r, rad).forEach(t => vis.add(key(t.q, t.r)));
  g.fleets.forEach(f => { if (f.owner === 'terran' && f.hp > 0 && !f.embarkedOn) add(f.q, f.r, f.vision); });
  g.colonies.forEach(c => { const tier=Math.max(1,Number(c.tier)||1),territory=Math.min(3,(c.capital?2:1)+Math.floor((tier-1)/2)),vision=2+(hasTech(g,'carto',c.ownerPid)?1:0)+(c.buildings.includes('sensorArray')?2+Math.floor(((c.buildingLevels?.sensorArray||1)-1)/2):0)+(c.buildings.includes('sensorOutpost')?3:0); add(c.q,c.r,Math.max(territory,vision)); });
  Object.values(g.tiles).forEach(t=>{if(t.structure&&['sensorOutpost','commsRelay','antiCloak'].includes(t.structure.id))add(t.q,t.r,t.structure.id==='antiCloak'?4:3);});
  g.fleets.filter(f=>f.owner!=='terran'&&f.cloak&&f.hp>0).forEach(f=>{const detected=g.players.some(p=>hasTech(g,'countercloak',p.id)&&([...g.fleets.filter(x=>x.owner==='terran'&&x.playerId===p.id&&x.hp>0),...g.colonies.filter(c=>c.ownerPid===p.id),...Object.values(g.tiles).filter(t=>t.structure?.ownerPid===p.id&&t.structure.id==='antiCloak')].some(x=>dist(x,f)<=4)));f.detected=!!detected;if(detected)f.cloak=0;});
  vis.forEach(k => { g.explored[k] = 1; });
  for (const p of (g.players || [])) { const own = (g.playerExplored ||= {}, g.playerExplored[p.id] ||= {}); const ownVis = new Set(); g.fleets.filter(f => f.owner === 'terran' && f.playerId === p.id && f.hp > 0 && !f.embarkedOn).forEach(f => SF.ring(f.q, f.r, f.vision).forEach(t => ownVis.add(key(t.q,t.r)))); g.colonies.filter(c => c.ownerPid === p.id).forEach(c => SF.ring(c.q,c.r,3).forEach(t => ownVis.add(key(t.q,t.r)))); ownVis.forEach(k => { if (g.tiles[k]) own[k] = 1; }); }
  for (const fid in g.factions) {
    const F = g.factions[fid];
    if (!F.met && (g.strongholds.some(s => s.faction === fid && g.explored[key(s.q, s.r)]) || g.fleets.some(f => f.owner === fid && vis.has(key(f.q, f.r))))) { F.met = true; if (!FACTIONS[fid].hidden) { log(g, `First contact: ${F.name}.`, 'diplo'); fx(g, 'contact', { faction: fid }); beat(g, 'contact', `Sensors resolve a new presence in the dark: ${F.name}. ${FACTIONS[fid].tag}`, 5); } }
  }
  g._vis = vis; return vis;
}
function computeTerritory(g) { g._terrRev = (g._terrRev || 0) + 1;
  const src = [];
  g.colonies.forEach(c => { const tier=Math.max(1,Math.min(6,Number(c.tier)||1)); const base=Math.min(3,(c.capital?2:1)+Math.floor((tier-1)/2)); src.push({ q: c.q, r: c.r, rad: base, own: c.ownerFaction || (c.ownerPid ? `player:${c.ownerPid}` : 'terran') }); });
  g.strongholds.forEach(s => { if (!s.dormant) src.push({ q: s.q, r: s.r, rad: s.kind === 'capital' ? 3 : 2, own: s.faction }); });
  (g.beacons || []).forEach(b => src.push({ q:b.q, r:b.r, rad:2 + ((b.level||1)>=2?1:0), own:`player:${b.ownerPid}` }));
  for (const k in g.tiles) {
    const t = g.tiles[k]; let best = null, bd = 99; delete t.own;
    if (t.t === 'hole' || t.deepVoid) continue;
    for (const s of src) { const d = dist(t, s); if (d <= s.rad && d < bd) { bd = d; best = s.own; } }
    if (best) t.own = best;
  }
}

/* ───────────────────────────── MOVEMENT HELPERS ───────────────────────────── */
function occupied(g, f) {
  // STARFALL stacking rule: exactly one on-map unit per hex, regardless of
  // ownership or faction. Embarked cargo is not on the map and does not occupy
  // an additional hex. The moving unit itself is excluded.
  const s = new Set();
  g.fleets.forEach(x => { if (x !== f && !x.embarkedOn && x.hp > 0) s.add(key(x.q, x.r)); });
  if (f.owner !== 'terran') g.colonies.forEach(x => s.add(key(x.q, x.r)));
  g.strongholds.forEach(x => s.add(key(x.q, x.r)));
  return s;
}
function findOpenUnitHex(g, origin, radius = 3) {
  for (let ring = 1; ring <= radius; ring++) {
    const spot = SF.ring(origin.q, origin.r, ring).find(t => {
      const tile = g.tiles[key(t.q, t.r)];
      return tile && tile.t !== 'hole' && !g.fleets.some(x => x.hp > 0 && !x.embarkedOn && x.q === t.q && x.r === t.r) && !g.strongholds.some(x => x.q === t.q && x.r === t.r);
    });
    if (spot) return spot;
  }
  throw Error('No unoccupied hex is available nearby. Move a unit or clear a deployment hex first.');
}
function costFn(g, f, allow) {
  const occ = occupied(g, f), warp = f.owner === 'terran' && hasTech(g, 'warp', f.playerId);
  /* 12.35.0 Phase 7: deep void is ocean — rim shoals enterable, true
   * crossing gated by Void Navigation, new-world/home fleets confined
   * to their continent (new-world.js tileGate). */
  const voidNav = f.owner === 'terran' && hasTech(g, 'void_navigation', f.playerId);
  return (q, r) => {
    const k = key(q, r), t = g.tiles[k]; if (!t || t.t === 'hole') return Infinity;
    if (occ.has(k) && !(allow && allow === k)) return Infinity;
    const gate = NewWorld.tileGate(g, f, t, voidNav);
    if (gate != null) return gate;
    let c = SF.COST[t.t]; if (warp && (t.t === 'nebula' || t.t === 'asteroid')) c = 1; return c;
  };
}

/* ───────────────────────────── COMBAT ───────────────────────────── */
function applyDamage(t, n, pierce = 0) {
  // New-captain protection prevents an unexplained early campaign wipe. The
  // flagship/settler remain vulnerable enough to teach positioning, but cannot
  // be destroyed by routine early encounters before players have defenses.
  const incoming = Math.max(0, Number(n) || 0);
  const protectedFleet = t && t.owner === 'terran' && t.newCaptainShield === true;
  const adjusted = protectedFleet ? Math.max(1, Math.ceil(incoming * 0.4)) : incoming;
  const sh = t.shield || 0, hp = t.hp || 0, absorb = Math.min(sh, Math.round(adjusted * (1 - pierce)));
  t.shield = sh - absorb;
  const hullDamage = adjusted - absorb;
  t.hp = protectedFleet ? Math.max(1, hp - hullDamage) : Math.max(0, hp - hullDamage);
  t.lastDamage = { amount: Math.max(0,hp-t.hp), shieldAbsorbed: sh-t.shield, protected: protectedFleet };
  return Math.max(0,hp-t.hp) + (sh-t.shield);
}

function strike(g, att, tgt, o = {}) {
  /* 12.38.0 Civ combat: the preview and the resolution read the same
     strength model (combat.js). Terrain, fortify, flanking, support,
     wounded penalties and melee-vs-ranged all land here, once. */
  const p = att.owner === 'terran' ? g.players.find(x => x.id === att.playerId) : null;
  const weapon=o.weapon||att.weaponName||att.weapon||(({drone:'Pulse stingers',spitter:'Corrosive plasma',brood:'Bio-plasma projector',raider:'Particle repeaters',corsair:'Heavy particle cannons',patrol:'Helix beam array',leviathan:'Void-energy lance',frigate:'Ion cannon battery',missile_frigate:'Guided missile salvo',destroyer:'Heavy railguns',cruiser:'Plasma lance battery',carrier:'Strike-craft wing',battleship:'Heavy spinal cannon',dreadnought:'Siege beam array'})[String(att.type||att.design||'').toLowerCase()]||((att.domain==='ground'||att.unitDesign)?'Kinetic cannon':'Plasma battery'));
  const targetKind = o.targetKind || (tgt.buildings ? 'colony' : tgt.isTurret ? 'turret' : tgt.faction ? 'stronghold' : 'fleet');
  const strengthTarget = o.strengthTarget || tgt;
  const preview = Combat.combatPreview(g, att, strengthTarget, targetKind, { flat: o.flat || 0, mult: o.mult || 1, acc: o.acc || 0, agi: p ? p.stats.agi : 0 });
  const roll = rollN(20) + (p ? p.stats.agi : 0) + (o.acc || 0) + Combat.promotionBonuses(att).acc, need = 8 + (tgt.ev || 0);
  const crit = roll >= 20, hit = crit || roll >= need;
  const reportBase = { attackerId: att.id, attacker: att.name || att.type || 'Unknown attacker', weapon, targetId: tgt.id, target: tgt.name || tgt.type || 'Target', targetPlayerId: tgt.playerId || null, attackStrength: preview.attackStrength, defenseStrength: preview.defenseStrength, attackerClass: preview.attackerClass, defenderClass: preview.defenderClass, flankers: preview.flankers, supporters: preview.supporters, verdict: preview.verdict, shieldBefore: tgt.shield || 0, hullBefore: tgt.hp || 0 };
  if (!hit) {
    if (att.id && att.hp > 0) Combat.gainCombatXp(att, 1);
    const report = { ...reportBase, damage: 0, shieldLost: 0, hullLost: 0, shieldRemaining: tgt.shield || 0, hullRemaining: tgt.hp || 0, critical: false, missed: true, retreatAdvisable: (tgt.hp || 0) < (tgt.maxHp || 1) * .45 || (tgt.shield || 0) < (tgt.maxShield || 1) * .2 };
    fx(g, 'combatReport', report); return { hit: false, dmg: 0, preview, report };
  }
  const mult = Combat.strengthMultiplier(preview.attackStrength, preview.defenseStrength)
    * (targetKind === 'colony' || targetKind === 'turret' ? Combat.cityDamageMultiplier(att) : 1);
  let dmg = Math.max(1, Math.round((att.atk + rollN(6) + (o.flat || 0)) * (o.mult || 1) * mult * (crit ? 1.5 : 1)));
  if (att.owner !== 'terran') dmg = Math.round(dmg * (DIFF[g.diff] || 1));
  const before = { shield: Number(tgt.shield) || 0, hp: Number(tgt.hp) || 0 };
  applyDamage(tgt, dmg, (o.pierce || 0) + (att.owner === 'terran' && hasTech(g, 'sing', att.playerId) ? .5 : 0));
  const detail = tgt.lastDamage || {};
  if (att.id && att.hp > 0) Combat.gainCombatXp(att, 2);
  if (tgt.id && tgt.hp > 0 && targetKind === 'fleet') Combat.gainCombatXp(tgt, 1);
  const report = { ...reportBase, damage: dmg, shieldLost: detail.shieldAbsorbed || 0, hullLost: detail.amount || 0, shieldRemaining: Number(tgt.shield) || 0, hullRemaining: Number(tgt.hp) || 0, shieldBefore: before.shield, hullBefore: before.hp, critical: crit, commandSupport: preview.supporters > 0, retreatAdvisable: (Number(tgt.hp) || 0) < (Number(tgt.maxHp) || 1) * .45 || (Number(tgt.shield) || 0) < (Number(tgt.maxShield) || 1) * 2 / 10 };
  fx(g, 'combatReport', report);
  return { hit: true, crit, dmg, preview, report };
}
/* 12.38.0 counterattack, Civ rules: a defender answers only inside its
   own range — melee cannot answer ranged fire from 2+ hexes, ranged
   caught in melee answers weakly, cities answer with a turret. */
function counterAttack(g, defender, attacker, opts = {}) {
  if (!defender || defender.hp <= 0 || !attacker || attacker.hp <= 0) return null;
  const d = dist(defender, attacker);
  if (opts.turret) {
    const t = opts.turret;
    if (!t.operational || d > t.range) return null;
    const dmg = Math.max(1, Math.round(t.atk * .5 * Combat.turretDamageVs(t, attacker)));
    const before = { shield: attacker.shield || 0, hp: attacker.hp || 0 };
    applyDamage(attacker, dmg);
    if (t.site) { const up = Combat.gainCombatXp(t.site, 2); if (up.promoted) log(g, `${t.label} at ${t.colonyName} is promoted (rank ${up.rank}): +1 attack.`, 'combat'); }
    fx(g, 'attack', { from: { q: t.q, r: t.r }, to: { q: attacker.q, r: attacker.r }, dmg, hit: true, owner: t.ownerFaction || 'terran', kind: 'turret', target: attacker.id });
    log(g, `${t.colonyName}'s ${t.label} answers: ${dmg} damage to ${attacker.name}.`, 'combat');
    return { dmg, by: t.label, before };
  }
  const rng = defender.range || 1;
  if (d > rng || !(defender.atk > 0)) return null;
  const backStr = Combat.attackStrength(g, defender, attacker).strength;
  const myDef = Combat.defenseStrength(g, attacker, defender).strength;
  const rangedCaught = Combat.unitClass(defender) === 'ranged' && d <= 1 ? .6 : 1;
  const back = Math.max(1, Math.round((defender.atk * .5 + rollN(4)) * Combat.strengthMultiplier(backStr, myDef) * rangedCaught * (defender.owner !== 'terran' ? (DIFF[g.diff] || 1) : 1)));
  const before = { shield: attacker.shield || 0, hp: attacker.hp || 0 };
  applyDamage(attacker, back); const detail = attacker.lastDamage || {};
  Combat.gainCombatXp(defender, 2);
  fx(g, 'combatReport', { attackerId: defender.id, attacker: defender.name || defender.type || 'Hostile vessel', weapon: defender.weaponName || 'Return-fire battery', targetId: attacker.id, target: attacker.name || attacker.type || 'Your ship', damage: back, shieldLost: detail.shieldAbsorbed || 0, hullLost: detail.amount || 0, shieldRemaining: attacker.shield || 0, hullRemaining: attacker.hp || 0, shieldBefore: before.shield, hullBefore: before.hp, counter: true, retreatAdvisable: (attacker.hp || 0) < (attacker.maxHp || 1) * .45 });
  fx(g, 'attack', { from: { q: defender.q, r: defender.r }, to: { q: attacker.q, r: attacker.r }, dmg: back, hit: true, owner: defender.owner || defender.faction, kind: 'return', target: attacker.id });
  log(g, `${defender.name} returns fire: ${back} damage to ${attacker.name}.`, 'combat');
  return { dmg: back, by: defender.name, before };
}
const isHostile = (g, fid) => fid === 'choir' || fid === 'leviathan' || (g.factions[fid] && g.factions[fid].stance === 0);

function gainXp(g, p, n) {
  if (!p) return; const activeCommander=fleetOf(g,p); if(activeCommander&&activeCommander.commander)gainCommanderXp(g,activeCommander,Math.max(1,Math.floor(n*.6))); p.xp += n;
  while (p.xp >= p.level * 100) { p.xp -= p.level * 100; p.level++; p.skillPoints = (p.skillPoints || 0) + 1; const units = g.fleets.filter(x => x.playerId === p.id); units.forEach(f => { refreshFleet(g, f); f.hp = Math.min(f.maxHp, f.hp + 8); }); const f = units.find(x => x.id === p.activeFleetId) || units[0]; log(g, `${p.name} reaches level ${p.level}! Fleet upgraded.`, 'sys'); fx(g, 'levelup', { q: f && f.q, r: f && f.r, name: p.name, level: p.level }); beat(g, 'level', `${p.name} grows into a legend of the fleet, reaching rank ${p.level}.`, 3); }
}
function gainCommanderXp(g, f, amount) {
  if (!f || !f.commander || f.commander.recovering || amount <= 0) return;
  const c = f.commander; c.level = c.level || 1; c.personality=c.personality||'Methodical';c.specialization=c.specialization||'Vanguard';c.scars=c.scars||[];c.commendations=c.commendations||[];c.rivalries=c.rivalries||[];c.legend=c.legend||0;c.title=c.title||'Commander'; c.xp = (c.xp || 0) + amount; c.points = c.points || 0; c.skills = c.skills || {};
  while (c.xp >= c.level * 120) { c.xp -= c.level * 120; c.level++; c.points++; c.legend+=10; if(c.level===3||c.level===5||c.level===8){c.title=c.level>=8?'Legendary Commander':c.level>=5?'Fleet Ace':'Frontier Captain';c.commendations.push({turn:g.turn,title:c.title});} refreshFleet(g, f); log(g, `${f.name} commander reaches level ${c.level}. Ability point earned.`, 'sys'); if(c.level>=8){log(g,`${f.name} is now a LEGENDARY COMMANDER. The Reach recognizes the name.`, 'sys');beat(g,'commander',`${f.name} becomes a legendary commander, known across the Reach for a lifetime of service.`,7);} fx(g, 'levelup', {q:f.q,r:f.r,name:f.name,level:c.level,commander:true}); }
}
function rewardAll(g, xp) { g.players.forEach(p => gainXp(g, p, xp)); }
function lootOwner(g, p, q, r) { return p || g.players.slice().sort((a, b) => { const fa = fleetOf(g, a), fb = fleetOf(g, b); return (fa ? dist(fa, { q, r }) : Infinity) - (fb ? dist(fb, { q, r }) : Infinity); })[0]; }
function giveRelic(g, p, id, q, r, crafted = false) {
  if (!p) return null; p.loot = p.loot || [];
  const def = RELICS[id]; if (!def) return null;
  const item = { uid: nid(g, 'loot'), id, turn: g.turn }; p.loot.push(item);
  log(g, `${p.name} ${crafted ? 'forges' : 'recovers'} ${def.rarity.toUpperCase()} RELIC: ${def.name}.`, 'sys');
  fx(g, 'banner', { text: `${def.rarity.toUpperCase()} RELIC ${crafted ? 'FORGED' : 'RECOVERED'}`, sub: `${p.name} · ${def.name}`, color: def.color, small: true });
  fx(g, 'relic', { q, r, color: def.color, name: def.name });
  return item;
}
function countRelic(p, id) { return ((p && p.loot) || []).filter(x => x.id === id).length; }
function consumeRelic(p, id, n = 1) { p.loot = p.loot || []; for (let i = 0; i < n; i++) { const at = p.loot.findIndex(x => x.id === id); if (at < 0) return false; p.loot.splice(at, 1); } return true; }
function dropRelic(g, p, q, r, elite = false) {
  p = lootOwner(g, p, q, r); if (!p) return null;
  const roll = Math.random(), rarity = elite ? (roll < .15 ? 'legendary' : roll < .62 ? 'epic' : roll < .92 ? 'rare' : 'general') : (roll < .04 ? 'legendary' : roll < .19 ? 'epic' : roll < .49 ? 'rare' : 'general');
  const id = pick(LOOT[rarity]); return giveRelic(g, p, id, q, r);
}

function killEnemy(g, e, byPlayer) {
  g.fleets = g.fleets.filter(x => x !== e);
  if (NewWorld.MONSTER_TYPES.includes(e.type)) NewWorld.onMonsterKilled(g, NW_HELPERS(), e, byPlayer);
  g.stats.kills++; const E = byPlayer && byPlayer.civ ? byPlayer.civ.resources : g.empire;
  const bounty = e.owner === 'leviathan' ? 300 : 20;
  E.credits += bounty; if (byPlayer && e.owner) { try { Personality.onKill(g, e.owner, byPlayer.id, { log, fx }); } catch (_) {} }
  if (byPlayer) { byPlayer.kills++; byPlayer.t.kills++; gainXp(g, byPlayer, e.owner === 'leviathan' ? 250 : 25); if (e.owner === 'leviathan') byPlayer.leviathanBlow = true; }
  if (e.nem) { E.credits += 150; if (byPlayer) { byPlayer.galacticStats=byPlayer.galacticStats||{};byPlayer.galacticStats.nemeses=(byPlayer.galacticStats.nemeses||0)+1; gainXp(g, byPlayer, 100); award(g, 'nemesis_slayer', byPlayer); } log(g, `NEMESIS SLAIN: ${e.name}! +150 credits.`, 'combat'); beat(g, 'nemesis', `${e.name} has finally fallen. Old debts are paid.`, 8); fx(g, 'banner', { text: 'NEMESIS SLAIN', sub: e.name, color: '#ffd166' }); }
  log(g, `${e.name} destroyed${byPlayer ? ' by ' + byPlayer.name : ''}. +${bounty} credits.`, 'combat');
  if (e.owner !== 'leviathan') beat(g, 'kill', byPlayer ? `${byPlayer.name} sends a ${e.name} spinning into the void.` : `A ${e.name} dies in the fire of the colony guns.`, 3);
  if (byPlayer) award(g, 'first_blood', byPlayer);
  fx(g, 'destroy', { q: e.q, r: e.r, what: 'fleet', id: e.id, big: e.owner === 'leviathan' });
  if (e.owner === 'leviathan' || e.nem) giveRelic(g, lootOwner(g, byPlayer, e.q, e.r), 'void_echo', e.q, e.r);
  if (e.owner !== 'leviathan' && (e.nem || Math.random() < .22)) dropRelic(g, byPlayer, e.q, e.r, !!e.nem);
  if (e.owner === 'leviathan') { g.doom.defeated = true; g.objective = g.galaxy?.endgame?.unlocked ? 'THE LEVIATHAN IS DEAD. Research Exotic Propulsion and complete three frontier discoveries to ascend — or win by conquest, economy or diplomacy.' : 'THE LEVIATHAN IS DEAD. Complete the Descent Protocol to open the Beyond, or win by conquest, economy or diplomacy.'; g.players.forEach(p=>{p.civ.resources.credits+=50;}); rewardAll(g, 200); fx(g, 'banner', { text: 'THE LEVIATHAN FALLS', sub: 'The Signal falls silent.', color: '#6cf0bc' }); log(g, 'THE VOID LEVIATHAN IS SLAIN. The frontier is safe to explore again.', 'sys'); beat(g, 'leviathan', 'The Void Leviathan collapses in a storm of ruptured light, and for the first time in a century the Signal falls silent.', 10); award(g, 'slayer', byPlayer); }
}
function killStronghold(g, s, byPlayer) {
  g.strongholds = g.strongholds.filter(x => x !== s);
  const t = g.tiles[key(s.q, s.r)]; if (t) t.rich = 2;
  if (byPlayer && byPlayer.civ) byPlayer.civ.resources.credits += 120; else g.players.forEach(p=>p.civ.resources.credits+=Math.floor(120/Math.max(1,g.players.length))); if (byPlayer) { gainXp(g, byPlayer, 90); byPlayer.nests++; if(['station','blockade','outpost'].includes(s.kind)){byPlayer.galacticStats=byPlayer.galacticStats||{};byPlayer.galacticStats.stations=(byPlayer.galacticStats.stations||0)+1;} }
  log(g, `${s.name} has been destroyed! +120 credits, +20 research.`, 'combat');
  beat(g, 'stronghold', `${s.name} burns. ${FACTIONS[s.faction].name} loses its grip on this corner of the Reach.`, 8); if (byPlayer) award(g, 'nest_breaker', byPlayer);
  fx(g, 'destroy', { q: s.q, r: s.r, what: 'stronghold', id: s.id, big: true });
  if (Math.random() < .72) dropRelic(g, byPlayer, s.q, s.r, true);
  fx(g, 'banner', { text: s.name.toUpperCase() + ' DESTROYED', sub: FACTIONS[s.faction].name + ' loses ground.', color: FACTIONS[s.faction].color });
  computeTerritory(g);
}
function downFleet(g, f) {
  f.hp = 0; f.shield = 0; if((f.cargo||[]).length){for(const id of f.cargo){const cargo=g.fleets.find(x=>x.id===id);if(cargo){cargo.hp=0;cargo.shield=0;cargo.embarkedOn=null;}}f.cargo=[];log(g,`Transport lost with its embarked ground forces.`, 'combat');} const p = g.players.find(x => x.id === f.playerId); if (p) { p.galacticStats=p.galacticStats||{};p.galacticStats.damageTaken=(p.galacticStats.damageTaken||0)+1;if(f.commander){f.commander.scars=f.commander.scars||[];f.commander.scars.push({turn:g.turn,kind:'Hull breach',text:'Lost in action; awaiting capital recovery'});f.commander.legend=(f.commander.legend||0)+1;f.commander.recovering=true;f.commander.reviveAt=g.turn+3;} const next = g.fleets.find(x => x.playerId === p.id && x.owner === 'terran' && x.hp > 0); if (next) p.activeFleetId = next.id; else p.ready = true; p.downs++;
    if (f.id === p.fleetId || f.design === 'captain_ship' || f.design === 'commander_ship' || f.commander) {
      // Flagships and commander-led vessels are recoverable assets, not
      // disposable respawn tokens. Keep the original hull/identity for revival.
      if (f.design === 'captain_ship') p.captainShipLostAt = g.turn;
      if (f.design === 'commander_ship' || f.design === 'command_vessel') p.commanderShipLosses = (p.commanderShipLosses || 0) + 1;
      log(g,`${f.name} and its command crew are awaiting recovery at the capital. No replacement flagship is created.`, 'sys');
    }
  }
  log(g, `${f.name}'s fleet is destroyed! Use Emergency Recovery.`, 'combat');
  beat(g, 'down', `${f.name}'s ship breaks apart under fire. The crew must rebuild.`, 7);
  fx(g, 'destroy', { q: f.q, r: f.r, what: 'player', id: f.id });
}
function colonyDestroyed(g, c) {
  g.colonies = g.colonies.filter(x => x !== c);
  const t = g.tiles[key(c.q, c.r)]; if (t && t.sys) { t.sys.k = 'ruins'; t.rich = 1; }
  log(g, `${c.name} has been destroyed!`, 'combat');
  beat(g, 'colonylost', `${c.name} goes dark. A light the crew built is gone.`, 9);
  fx(g, 'destroy', { q: c.q, r: c.r, what: 'colony', id: c.id, big: true });
  fx(g, 'banner', { text: c.name.toUpperCase() + ' HAS FALLEN', sub: 'A colony is lost.', color: '#ff647f' });
  if (c.capital) { const successors=g.colonies.filter(x=>c.ownerPid?x.ownerPid===c.ownerPid:c.ownerFaction?x.ownerFaction===c.ownerFaction:false); if(successors.length){const n=successors.sort((a,b)=>b.pop-a.pop)[0];n.capital=true;n.maxHp+=20;log(g,`${n.name} becomes the new capital.`, 'sys');} }
  computeTerritory(g);
}
function makeNemesis(g, e, victim) {
  // 12.24: the Leviathan (and any doom entity) never becomes a nemesis.
  // In the 12.23 replay its devouring strikes killed 12 warships and each
  // kill fed the nemesis system: +40% max hull/+30% heal, then +15%/+25%
  // per rank — max hull 814 -> 1,508, hull back to 1,261, unkillable.
  // The boss is already the apex predator; it does not grow by feeding.
  if (!e || e.owner === 'leviathan' || e.doom || e.boss) return;
  const fid = e.owner, vname = victim ? victim.name : 'the Concord', taunt = pick(NEM_TAUNT[fid] || NEM_TAUNT.choir).replace('{v}', vname);
  if (!e.nem) {
    const names = NEM_NAMES[fid] || NEM_NAMES.choir, used = new Set(g.fleets.filter(x => x.nem).map(x => x.name)), pool = names.filter(n => !used.has(n));
    e.nem = { rank: 1, grudge: victim ? victim.id : null, grudgeName: vname }; e.title = e.name; e.name = pick(pool.length ? pool : names);
    e.maxHp = Math.round(e.maxHp * 1.4); e.hp = Math.min(e.maxHp, Math.round(e.hp + e.maxHp * .3)); e.maxShield += 4; e.shield = e.maxShield; e.atk += 2;
    log(g, `A NEMESIS RISES: ${e.name} (${e.title}) swears vengeance on ${vname}.`, 'combat'); beat(g, 'nemesis', `${e.name} drinks in the wreckage of ${vname}'s ship and rises as a nemesis.`, 8);
  } else {
    e.nem.rank++; if (victim) { e.nem.grudge = victim.id; e.nem.grudgeName = vname; } e.maxHp = Math.round(e.maxHp * 1.15); e.hp = Math.min(e.maxHp, Math.round(e.hp + e.maxHp * .25)); e.atk += 1;
    log(g, `${e.name} grows stronger (rank ${e.nem.rank}).`, 'combat'); beat(g, 'nemesis', `${e.name} claims another victory and grows more terrible.`, 7);
  }
  fx(g, 'nemesis', { q: e.q, r: e.r, name: e.name, faction: fid, rank: e.nem.rank }); comms(g, fid, `${e.name}: ${taunt}`);
}
function nemesisTaunt(g, e) {
  if (!e.nem || e.nem.lastTaunt === g.turn) return; e.nem.lastTaunt = g.turn;
  comms(g, e.owner, `${e.name}: ${pick(NEM_TAUNT[e.owner] || NEM_TAUNT.choir).replace('{v}', e.nem.grudgeName)}`);
}
function colonyRelicBonus(c, stat) { return (c.relics || []).reduce((n, id) => n + ((((RELICS[id] || {}).effect || {})[stat]) || 0), 0); }
function colonyMaxHp(g, c) { const lv=id=>Math.max(1,Number(c.buildingLevels?.[id])||1); return 40 + (c.capital ? 40 : 0) + (c.buildings.includes('defense') ? 40+10*(lv('defense')-1) : 0) + (c.buildings.includes('bastion') ? 40+10*(lv('bastion')-1) : 0) + (c.buildings.includes('bunker') ? 20+8*(lv('bunker')-1) : 0) + (c.buildings.includes('commandFortress') ? 60+15*(lv('commandFortress')-1) : 0) + Math.max(0,(Math.max(1,Number(c.tier)||1)-1))*8 + (hasTech(g, 'aegis', c.ownerPid) ? 30 : 0) + (g.wonders.includes('citadel') ? 40 : 0) + colonyRelicBonus(c, 'hp'); }

/* ───────────────────────────── RESEARCH ───────────────────────────── */
const techCost = (g, id) => Math.round(TECHS[id].cost * (g.mode === 'quick' ? .6 : 1));
const finalReq = g => g.mode === 'quick' ? 6 : 9;
function techAvailable(g, id, pid) {
  const t = TECHS[id], p = playerTech(g, pid); if (!t || hasTech(g, id, pid)) return false;
  const owned = p ? (p.techs || []) : (g.empire.techs || []); if (t.final) return owned.length >= finalReq(g);
  return t.req.every(r => hasTech(g, r, pid));
}
function checkTech(g, pid) {
  const p = playerTech(g, pid), E = p ? p : g.empire, progressKey = p ? 'research' : 'progress'; if (!E.researching) return;
  const target = E.researching, t = TECHS[target]; if (!t || !techAvailable(g, target, p && p.id)) { E.researching = null; return; }
  const cost = techCost(g, target); if (E[progressKey] < cost) return;
  E[progressKey] -= cost; if (!E.techs.includes(target)) E.techs.push(target); const id = target; E.researching = null;
  // Each player now leads an independent civilization and owns its discoveries.
  log(g, `CIVILIZATION TECHNOLOGY UNLOCKED: ${t.name}. ${t.desc}`, 'sys'); fx(g, 'tech', { name: t.name, desc: t.desc, branch: t.branch });
  beat(g, 'tech', `The science council unlocks ${t.name}. ${t.desc}`, 6);
  if (!g.ach.scholar) award(g, 'scholar', p || null); if (E.techs.length >= 5) award(g, 'polymath', p || null);
  refreshAll(g); g.colonies.forEach(c => { const old = c.maxHp; c.maxHp = colonyMaxHp(g, c); c.hp = Math.min(c.maxHp, c.hp + Math.max(0, c.maxHp - old)); });
  if (id === 'aegis') g.colonies.forEach(c => { c.hp += 30; });
  if (p) gainXp(g, p, 20); else rewardAll(g, 20);
  if (p && !startQueuedResearch(g, p)) autoResearch(g, p.id);
}
// 12.10.0 — research queue: when a project finishes, begin the next available queued technology.
function startQueuedResearch(g, p) {
  if (!p || p.researching) return null;
  p.researchQueue = (p.researchQueue || []).filter(id => TECHS[id] && !hasTech(g, id, p.id));
  while (p.researchQueue.length) { const id = p.researchQueue.shift(); if (techAvailable(g, id, p.id)) { p.researching = id; log(g, `${p.name}'s research council begins the queued project: ${TECHS[id].name}.`, 'sys'); return id; } }
  return null;
}
function autoResearch(g, pid) {
  const p = playerTech(g, pid), E = p || g.empire; if (E.researching) return;
  const opts = Object.keys(TECHS).filter(id => !TECHS[id].final && techAvailable(g, id, p && p.id)).sort((a, b) => TECHS[a].cost - TECHS[b].cost);
  if (techAvailable(g, 'descent', p && p.id)) opts.unshift('descent');
  if (opts.length) { E.researching = opts[0]; log(g, `${p ? p.name : 'The science council'} begins ${TECHS[opts[0]].name}.`, 'sys'); }
}
function addResearch(g, n, pid) { const p = playerTech(g, pid); if (p) { p.research += n; checkTech(g, p.id); } else if (g.players.length) { const share = n / g.players.length; g.players.forEach(x => { x.research += share; checkTech(g, x.id); }); } else { g.empire.progress += n; checkTech(g); } }

/* ───────────────────────────── PLAYER ACTIONS ───────────────────────────── */
const fleetOf = (g, p) => g.fleets.find(f => f.id === (p.activeFleetId || p.fleetId) && f.hp > 0 && !f.embarkedOn) || g.fleets.find(f => f.playerId===p.id && f.owner==='terran' && f.hp>0 && !f.embarkedOn);
function firstColonyCost(g, p) {
  // The first settlement is the campaign's onboarding gate, not a late-game
  // resource check. Keep it reachable from the expeditionary starting stockpile
  // even after a few exploratory turns; later colonies retain the full cost.
  const first = !g.colonies.some(c => c.ownerPid === p.id);
  return first
    ? { credits: 120, alloys: 25, food: 5, _disc: 1, _exp: 1 }
    : { credits: 200, alloys: 40, food: 10, _disc: 1, _exp: 1 };
}
/* 12.36.0: every building gets a real district hex so its silhouette
   (gantry shipyard, turret defense grid, spire lab...) actually renders.
   First-colony shipyard/defense and direct 'build' completions used to
   have no site, so early cities were core+filler only — plain/samey. */
function ensureBuildingSites(g, c) {
  c.buildingSites = c.buildingSites || [];
  const have = new Set(c.buildingSites.map(x => x.id));
  const taken = new Set(c.buildingSites.map(x => key(x.q, x.r)));
  for (const id of (c.buildings || []).concat(c.wonders || [])) {
    if (have.has(id)) continue;
    let spot = null;
    for (let rad = 1; rad <= 3 && !spot; rad++)
      spot = SF.ring(c.q, c.r, rad).find(h => { const t = g.tiles[key(h.q, h.r)];
        return t && !taken.has(key(h.q, h.r)) && !t.cityBuilding &&
          !g.colonies.some(x => x.q === h.q && x.r === h.r) &&
          !g.strongholds.some(x => x.q === h.q && x.r === h.r); });
    if (!spot) continue;
    const entry = { id, q: spot.q, r: spot.r, level: Math.max(1, Number(c.buildingLevels?.[id]) || 1) };
    Combat.ensureTurret(entry, entry.level); /* 12.38.0 turret HP/XP pool */
    c.buildingSites.push(entry); taken.add(key(spot.q, spot.r)); have.add(id);
    const t = g.tiles[key(spot.q, spot.r)];
    if (t) t.cityBuilding = { cityId: c.id, buildingId: id, level: entry.level, ownerPid: c.ownerPid || null, ownerFaction: c.ownerFaction || null };
  }
  return c;
}
function pay(g, cost) {
  const actor = g.players.find(x => x.id === g._actingPid), E = actor && actor.civ ? actor.civ.resources : g.empire, disc = (hasTech(g, 'fab', g._actingPid) ? .8 : 1) * (actor && actor.class === 'Builder' ? .85 : actor && actor.class === 'Settler' ? .85 : 1) * (actor && actor.civ && actor.civ.policy === 'expansion' && cost._exp ? .85 : 1) * (actor && actor.civ && actor.civ.edict && actor.civ.edict.id === 'frontier_charter' && actor.civ.edict.expires >= g.turn && cost._exp ? .8 : 1), c = {};
  for (const k of ['credits', 'alloys', 'crystals', 'food', 'influence']) if (cost[k]) c[k] = Math.ceil(cost[k] * (cost._disc ? disc : 1));
  for (const k in c) if (E[k] < c[k]) throw Error(`Not enough ${k}: need ${c[k]}, have ${Math.floor(E[k])}.`);
  for (const k in c) E[k] -= c[k]; return c;
}
const visSet = g => g._vis || computeVisible(g);

function act(g, p, type, a = {}, opts = {}) { // opts is server-internal only: socket handlers never pass it, so clients cannot spoof it via msg fields
  g.tradeRoutes = g.tradeRoutes || [];
  p.loot = p.loot || []; p.heroCreated = !!p.heroCreated;
  g._actingPid = p.id;
  const f = fleetOf(g, p), E = p.civ ? p.civ.resources : g.empire;
  if (type === 'reviveHero') {
    if(g.phase!=='play'||g.paused||g.resolving)throw Error('Hero recovery is unavailable while the campaign is paused or resolving.');
    const target=g.fleets.find(x=>x.id===a.fleetId&&x.owner==='terran'&&x.playerId===p.id&&x.commander?.recovering);
    if(!target)throw Error('No fallen Captain or Commander ship is awaiting revival.');
    const capital=g.colonies.find(x=>x.ownerPid===p.id&&x.capital);if(!capital)throw Error('A capital is required to revive a Captain or Commander ship.');
    target.commander.reviveAt=target.commander.reviveAt||g.turn+3;
    if(g.turn<target.commander.reviveAt)throw Error(`Recovery chamber ready in ${target.commander.reviveAt-g.turn} turns.`);
    const flagship=target.design==='captain_ship';const cost={credits:(flagship?400:250)+(target.commander.level||1)*(flagship?110:80),crystals:(flagship?50:30)+(target.commander.level||1)*(flagship?12:8)};
    if((E.credits||0)<cost.credits||(E.crystals||0)<cost.crystals)throw Error(`Revival requires ${cost.credits} credits and ${cost.crystals} crystals.`);
    E.credits-=cost.credits;E.crystals-=cost.crystals;target.q=capital.q;target.r=capital.r;target.hp=Math.max(1,Math.floor(target.maxHp*.65));target.shield=0;target.mp=0;target.ap=0;target.commander.reviveAt=null;target.commander.recovering=false;target.commander.scars=(target.commander.scars||[]).concat([{turn:g.turn,kind:'Revival',text:`${flagship?'Captain':'Commander'} ship restored at the capital recovery chamber`}]);
    log(g,`${target.name} has been revived at ${capital.name}. Recovery costs ${cost.credits} credits and ${cost.crystals} crystals.`,'sys');if(flagship)p.captainShipLostAt=null;fx(g,'spawn',{q:target.q,r:target.r,owner:'terran',color:p.color});return;
  }
  if (type === 'respawn') {
    if (!f) throw Error('No surviving fleet to respawn — revive your Captain Ship at the capital.');
    if (f.hp > 0) throw Error('Your fleet is still operational.');
    const c = g.colonies.find(x => x.ownerPid === p.id) || g.colonies[0]; if (!c) throw Error('No colony remains to recover at.');
    const spot = SF.ring(c.q, c.r, 1).find(t => !g.fleets.some(x => x !== f && x.hp > 0 && x.owner !== 'terran' && x.q === t.q && x.r === t.r) && !(t.q === c.q && t.r === c.r && false)) || c;
    f.q = spot.q; f.r = spot.r; f.hp = Math.ceil(f.maxHp * .5); f.shield = Math.ceil(f.maxShield * .5); f.mp = 0; f.ap = 0; p.ready = false; p.energy = Math.min(p.energy, p.maxEnergy);
    log(g, `${p.name}'s fleet is reconstructed at ${c.name}.`, 'sys'); fx(g, 'spawn', { q: f.q, r: f.r, owner: 'terran', color: p.color }); return;
  }
  if (g.phase !== 'play') throw Error('The campaign is over. Ask the host to restart.');
  if (g.paused) throw Error('The game is paused.');
  // 12.25: standing ENGAGE orders resolve during turn resolution (g.resolving=true);
  // their auto-attack is the one action allowed through. Manual player actions
  // during resolution stay blocked exactly as before.
  if (g.resolving && !(opts.standingOrder && type === 'attack')) throw Error('The galaxy is moving — wait for the new turn.');
  if (type === 'threatContribute') { return Galaxy.contributeThreat(g,p,String(a.threatId||''),{log,fx}); }
  if (['purgeSpores','shepherdMother','forgeBid','forgeBounty','lureKiln'].includes(type)) { p.ready = false; const actor = a.unitId || a.id && type !== 'forgeBounty' ? g.fleets.find(x => x.id === (a.unitId || a.id) && x.owner === 'terran' && x.playerId === p.id && x.hp > 0 && !x.embarkedOn) || f : f; return NewWorld.act(g, NW_HELPERS(), p, actor, type, a); }
  if (type === 'selectFleet') { const owned = g.fleets.find(x => x.id === a.id && x.owner === 'terran' && x.playerId === p.id && x.hp > 0 && !x.embarkedOn); if (!owned) throw Error('That ship is not in your fleet.'); p.activeFleetId = owned.id; return; }
  if (type === 'unitOrder') { const u=g.fleets.find(x=>x.id===a.id&&x.owner==='terran'&&x.playerId===p.id&&x.hp>0&&!x.embarkedOn); if(!u)throw Error('Select an operational unit you own.'); const order=String(a.order||'none'); if(!['none','alert','patrol','auto_explore','fortify','path','engage'].includes(order))throw Error('Unknown unit order.'); u.orders=u.orders||{}; u.orders.mode=order; u.orders.issuedTurn=g.turn; u.orders.patrolIndex=0; if(order==='path'||order==='engage'){const foe=a.targetId?g.fleets.find(x=>x.id===a.targetId&&x.hp>0&&x.owner!=='terran'):null;if(order==='engage'&&a.targetId&&!foe)throw Error('Engage target unavailable.');const target=foe?{q:foe.q,r:foe.r}:{q:Number(a.q),r:Number(a.r)};if(!Number.isInteger(target.q)||!Number.isInteger(target.r)||!SF.inMap(target.q,target.r)||!g.tiles[key(target.q,target.r)]||g.tiles[key(target.q,target.r)].t==='hole')throw Error('Choose a known, traversable destination hex.');if(order==='path'&&target.q===u.q&&target.r===u.r)throw Error('Choose a different destination.');u.orders.target=target;u.orders.route=[];
      // 12.24 fleet concentration: an explicit engage order — or a path
      // order whose destination is a hostile's hex — is an attack order,
      // not travel. It must not pause for hostile contact on approach
      // (in the 12.23 replay ~120 warships made only 56 attacks in 15
      // turns because approach routes kept pausing). Travel/explore
      // orders still pause; standing orders are unchanged.
      const hostileAtTarget=g.fleets.some(x=>x.hp>0&&!x.noncombatant&&x.owner!=='terran'&&isHostile(g,x.owner)&&dist(x,target)<=1);
      u.orders.engage=order==='engage'||!!a.engage||hostileAtTarget;
      u.orders.targetId=foe?foe.id:(a.targetId||null);}else if(order==='patrol'){const route=Array.isArray(a.route)?a.route.filter(t=>Number.isInteger(t.q)&&Number.isInteger(t.r)&&SF.inMap(t.q,t.r)).slice(0,8):[]; if(route.length<2||route.some(t=>g.tiles[key(t.q,t.r)]?.t==='hole'))throw Error('Patrol needs a valid route with two or more reachable waypoints.');u.orders.route=route;}else{u.orders.route=[];delete u.orders.target;delete u.orders.targetId;u.orders.engage=false;} if(order==='fortify'){u.orders.fortifyProgress=0;u.orders.fortified=false;} log(g,`${u.name} order set: ${order.replace('_',' ')}.`,'sys'); return; }
  if (type === 'groupMove') {
    /* 12.37.0 multi-unit select: plot/move a whole group to one hex.
       Server-validated end to end — every id must be an operational unit
       the captain owns, the destination must be traversable, and each
       unit is assigned a DISTINCT formation hex around the target (the
       one-unit-per-hex stacking rule still holds, so the group converges
       on the hex instead of stacking on it). Nothing is applied unless
       every unit validates and has a route. mode 'plot' sets standing
       path orders; mode 'move' spends current movement points on the
       first leg toward each assigned hex. */
    const mode = String(a.mode || 'move');
    if (!['move', 'plot'].includes(mode)) throw Error('Group order must be move or plot.');
    const ids = [...new Set((Array.isArray(a.ids) ? a.ids : []).map(x => String(x)))];
    if (ids.length < 2) throw Error('Select at least two of your units for a group order.');
    if (ids.length > 12) throw Error('A group order holds at most twelve units.');
    const units = ids.map(id => g.fleets.find(x => x.id === id && x.owner === 'terran' && x.playerId === p.id && x.hp > 0 && !x.embarkedOn));
    if (units.some(u => !u)) throw Error('Every unit in a group order must be an operational unit you own.');
    if (units.some(u => u.convoy)) throw Error('Supply convoys follow their assigned relief route and cannot join a group order.');
    const target = { q: Number(a.q), r: Number(a.r) };
    const targetTile = g.tiles[key(target.q, target.r)];
    if (!Number.isInteger(target.q) || !Number.isInteger(target.r) || !SF.inMap(target.q, target.r) || !targetTile || targetTile.t === 'hole') throw Error('Choose a traversable destination hex for the group.');
    const groupIds = new Set(ids);
    const reserved = new Set();
    const blockedFinal = (q, r, self) => {
      const t = g.tiles[key(q, r)];
      if (!t || t.t === 'hole' || reserved.has(key(q, r))) return true;
      if (g.strongholds.some(x => x.q === q && x.r === r)) return true;
      if (g.colonies.some(c => c.q === q && c.r === r && c.ownerPid !== p.id)) return true;
      /* Another group member's current hex is not a final hex: final
         occupancy must stay one unit per hex with no swaps. */
      return g.fleets.some(x => x !== self && x.hp > 0 && !x.embarkedOn && x.q === q && x.r === r && !groupIds.has(x.id))
        || g.fleets.some(x => x !== self && groupIds.has(x.id) && x.q === q && x.r === r);
    };
    const groupCost = u => {
      const warp = hasTech(g, 'warp', p.id), voidNav = hasTech(g, 'void_navigation', p.id);
      return (q, r) => {
        const k = key(q, r), t = g.tiles[k];
        if (!t || t.t === 'hole' || reserved.has(k)) return Infinity;
        if (g.strongholds.some(x => x.q === q && x.r === r)) return Infinity;
        if (g.fleets.some(x => x !== u && x.hp > 0 && !x.embarkedOn && x.q === q && x.r === r && !groupIds.has(x.id))) return Infinity;
        const gate = NewWorld.tileGate(g, u, t, voidNav);
        if (gate != null) return gate;
        let c = SF.COST[t.t]; if (warp && (t.t === 'nebula' || t.t === 'asteroid')) c = 1; return c;
      };
    };
    const candidates = SF.ring(target.q, target.r, 5)
      .sort((x, y) => dist(x, target) - dist(y, target) || x.q - y.q || x.r - y.r);
    const ordered = units.slice().sort((x, y) => dist(x, target) - dist(y, target) || (y.mp || 0) - (x.mp || 0));
    const assignments = [];
    for (const u of ordered) {
      const cost = groupCost(u);
      const route = SF.dijkstra(u, cost, 9999);
      let best = null;
      for (const cand of candidates) {
        if (blockedFinal(cand.q, cand.r, u)) continue;
        const ck = key(cand.q, cand.r);
        const routeCost = cand.q === u.q && cand.r === u.r ? 0 : route.cost.get(ck);
        if (routeCost == null || !Number.isFinite(routeCost)) continue;
        const score = dist(cand, target) * 100 + routeCost;
        if (!best || score < best.score) best = { cand, routeCost, score };
        if (dist(cand, target) === 0) break; /* the target hex itself, claimed */
      }
      if (!best) throw Error(`${u.name} has no clear route to a formation hex around ${target.q},${target.r}. Group order cancelled — nothing moved.`);
      const path = best.routeCost === 0 ? [] : SF.pathTo(route, u, best.cand);
      if (best.routeCost > 0 && !path) throw Error(`${u.name} has no clear route to ${target.q},${target.r}. Group order cancelled — nothing moved.`);
      let endpoint = { q: u.q, r: u.r }, spent = 0, traversed = [];
      if (mode === 'move') {
        for (const step of path) {
          const stepCostTotal = route.cost.get(key(step.q, step.r));
          if (stepCostTotal > (u.mp || 0)) break;
          if (blockedFinal(step.q, step.r, u)) continue;
          endpoint = step; spent = stepCostTotal;
          traversed = path.slice(0, path.indexOf(step) + 1);
        }
        reserved.add(key(endpoint.q, endpoint.r));
      } else {
        endpoint = best.cand; traversed = path;
        reserved.add(key(endpoint.q, endpoint.r));
      }
      assignments.push({ unit: u, from: { q: u.q, r: u.r }, destination: best.cand, endpoint, spent, traversed,
        arrived: mode === 'plot' ? (u.q === best.cand.q && u.r === best.cand.r) : (endpoint.q === best.cand.q && endpoint.r === best.cand.r) });
    }
    p.ready = false;
    const report = [];
    for (const asg of assignments) {
      const u = asg.unit;
      if (mode === 'plot') {
        u.orders = asg.arrived ? { mode: 'none', route: [] }
          : { mode: 'path', target: { ...asg.destination }, route: [], engage: false, targetId: null, issuedTurn: g.turn, groupTarget: { ...target } };
      } else if (asg.traversed.length) {
        u.mp = Math.max(0, (u.mp || 0) - asg.spent);
        u.q = asg.endpoint.q; u.r = asg.endpoint.r;
        g.fleets.filter(x => x.embarkedOn === u.id).forEach(x => { x.q = u.q; x.r = u.r; });
        asg.traversed.forEach(s => explore(g, s.q, s.r, u.vision, p.id));
        for (const step of asg.traversed) {
          const crossed = g.tiles[key(step.q, step.r)];
          if (crossed && crossed.special && !crossed.special.discovered && crossed.special.kind) { triggerSpecialTile(g, p, u, crossed); if (u._wormholeTransit) { delete u._wormholeTransit; u.mp = 0; break; } }
          const hazardTile = g.tiles[key(step.q, step.r)];
          if (!hazardTile || !hazardTile.hazard || u.hp <= 0) continue;
          const damage = { ion: 5, debris: 4, radiation: 6, shear: 7 }[hazardTile.hazard] || 4;
          applyDamage(u, damage);
          log(g, `${u.name} crosses ${hazardTile.hazard.toUpperCase()} on the group move; ${damage} damage absorbed by shields and hull.`, 'combat');
          fx(g, 'hazard', { q: step.q, r: step.r, hazard: hazardTile.hazard, damage, name: hazardTile.hazard.toUpperCase() });
          if (u.hp <= 0) { downFleet(g, u); break; }
        }
        g.fleets.filter(x => x.embarkedOn === u.id).forEach(x => { x.q = u.q; x.r = u.r; });
        fx(g, 'move', { id: u.id, path: [asg.from, ...asg.traversed], owner: 'terran', color: p.color });
        if (u.commander) gainCommanderXp(g, u, Math.max(1, asg.traversed.length * 2));
        NewWorld.onFleetMoved(g, NW_HELPERS(), p, u, asg.from);
        if (asg.arrived && u.orders?.mode === 'path') u.orders = { mode: 'none', route: [] };
      }
      report.push({ id: u.id, name: u.name, from: asg.from, to: mode === 'plot' ? asg.destination : asg.endpoint,
        destination: asg.destination, spent: asg.spent, arrived: asg.arrived });
    }
    p.activeFleetId = ordered[0].id;
    computeVisible(g);
    log(g, `${p.name} ${mode === 'plot' ? 'plots a group course for' : 'moves'} ${units.length} units ${mode === 'plot' ? 'to' : 'toward'} ${target.q},${target.r} in formation.`, 'sys');
    return { group: { mode, target, assignments: report } };
  }
  if (type === 'loadUnit') { const unit=g.fleets.find(x=>x.id===a.unitId&&x.owner==='terran'&&x.playerId===p.id&&x.domain==='ground'&&x.hp>0&&!x.embarkedOn); const carrier=g.fleets.find(x=>x.id===a.carrierId&&x.owner==='terran'&&x.playerId===p.id&&x.hp>0&&(x.cargoCapacity||0)>0); if(!unit||!carrier)throw Error('Select a ground unit and a transport you own.'); if(dist(unit,carrier)>1)throw Error('Move the ground unit adjacent to the transport before embarking.'); carrier.cargo=carrier.cargo||[]; if(carrier.cargo.length>=carrier.cargoCapacity)throw Error('Transport cargo is full.'); if(unit.ap<1)throw Error('The ground unit needs one action point to embark.'); unit.ap--;unit.embarkedOn=carrier.id;unit.orders={mode:'none',route:[]};carrier.cargo.push(unit.id);unit.q=carrier.q;unit.r=carrier.r;p.activeFleetId=carrier.id;log(g,`${unit.name} embarks aboard ${carrier.name}.`,'sys');return; }
  if (type === 'deployUnit') { const carrier=g.fleets.find(x=>x.id===a.carrierId&&x.owner==='terran'&&x.playerId===p.id&&x.hp>0&&(x.cargoCapacity||0)>0); const unit=g.fleets.find(x=>x.id===a.unitId&&x.owner==='terran'&&x.playerId===p.id&&x.embarkedOn===carrier?.id&&carrier.cargo?.includes(x.id)); const q=Number(a.q),r=Number(a.r),tile=g.tiles[key(q,r)]; if(!carrier||!unit)throw Error('Choose cargo aboard your selected transport.'); if(!Number.isInteger(q)||!Number.isInteger(r)||!SF.inMap(q,r)||dist(carrier,{q,r})!==1||!tile||tile.t==='hole')throw Error('Choose an adjacent, traversable deployment hex.'); if(g.fleets.some(x=>x!==carrier&&x!==unit&&x.hp>0&&!x.embarkedOn&&x.q===q&&x.r===r))throw Error('That deployment hex is occupied.'); if(carrier.ap<1)throw Error('The transport needs one action point to deploy cargo.');carrier.ap--;carrier.cargo=carrier.cargo.filter(id=>id!==unit.id);unit.embarkedOn=null;unit.q=q;unit.r=r;unit.mp=0;unit.ap=0;unit.orders={mode:'none',route:[]};p.activeFleetId=unit.id;explore(g,q,r,unit.vision||2);fx(g,'spawn',{q,r,owner:'terran',color:p.color,unit:true});log(g,`${unit.name} deploys from ${carrier.name} at ${q},${r}.`,'sys');return; }
  if (type === 'research') {
    const id = String(a.tech || ''); if (!techAvailable(g, id, p.id)) throw Error('That technology is not available yet.');
    p.researching = id; p.researchQueue = (p.researchQueue || []).filter(x => x !== id); checkTech(g, p.id); return;
  }
  if (type === 'respondOffer') return Personality.respond(g, p, String(a.id || ''), !!a.accept, { log, fx });
  if (type === 'directiveReroll') return Directives.reroll(g, p, a.slot, { log });
  if (type === 'openCache') { const loot = Directives.open(g, p, { log, fx, gainXp, explore }); Directives.check(g, p, { log, fx, gainXp, explore }); return { loot }; }
  if (type === 'researchQueue') {
    p.researchQueue = p.researchQueue || [];
    const op = String(a.op || 'add'), id = String(a.tech || '');
    if (op === 'clear') { p.researchQueue = []; return { queue: [] }; }
    if (op === 'remove') { p.researchQueue = p.researchQueue.filter(x => x !== id); return { queue: p.researchQueue.slice() }; }
    if (!TECHS[id]) throw Error('Unknown technology.');
    if (hasTech(g, id, p.id)) throw Error('That technology is already mastered.');
    if (p.researching === id) throw Error('That technology is already being researched.');
    if (p.researchQueue.includes(id)) throw Error('That technology is already queued.');
    if (p.researchQueue.length >= 5) throw Error('The research queue holds at most five projects.');
    p.researchQueue.push(id);
    if (!p.researching) startQueuedResearch(g, p);
    return { queue: p.researchQueue.slice(), started: p.researching || null };
  }
  if (type === 'civGovernment') {
    const government = String(a.government || ''); if (!CIV_GOVERNMENTS.includes(government)) throw Error('Unknown government.');
    p.civ.government = government; log(g, `${p.name} establishes a ${government}.`, 'diplo'); fx(g, 'civ', { pid:p.id, name:government }); return;
  }
  if (type === 'civPolicy') {
    const policy = String(a.policy || ''); if (!CIV_POLICIES.includes(policy)) throw Error('Unknown civic policy.');
    p.civ.policy = policy; log(g, `${p.name} changes civilization policy to ${policy}.`, 'sys'); return;
  }
  if (type === 'civEdict') {
    const id = String(a.edict || ''), def = CIV_EDICTS[id]; if (!def) throw Error('Choose a valid civilization edict.');
    if (p.civ.edict && p.civ.edict.expires >= g.turn) throw Error('An edict is already active. Wait for it to expire.');
    if (g.turn - (p.civ.lastEdictTurn || 0) < 2) throw Error('The council needs another cycle before issuing a new edict.');
    if (p.civ.resources.influence < def.cost) throw Error(`Need ${def.cost} influence to issue this edict.`);
    p.civ.resources.influence -= def.cost; p.civ.edict = { id, started: g.turn, expires: g.turn + 2 }; p.civ.lastEdictTurn = g.turn;
    log(g, `${p.name} issues the ${def.name} edict. ${def.desc}`, 'sys'); fx(g, 'civ', { pid: p.id, name: def.name }); return;
  }
  if (type === 'playerDiplomacy') {
    const target = g.players.find(x => x.id === a.target); if (!target || target.id === p.id) throw Error('Choose another captain.');
    const key = relationKey(p.id, target.id), current = playerRelation(g, p.id, target.id), stance = String(a.stance || '');
    const dCost=stance==='war'?0:stance==='peace'?2:stance==='accept'?1:3; if((p.civ.diplomacyAP||0)<dCost)throw Error(`Need ${dCost} Diplomatic Action Points.`); p.civ.diplomacyAP-=dCost;
    if (stance === 'propose') { if (current.status === 'war') throw Error('End the war before proposing an alliance.'); g.playerDiplomacy[key] = { status:'proposed', proposer:p.id, since:g.turn }; log(g, `${p.name} proposes an alliance to ${target.name}.`, 'diplo'); }
    else if (stance === 'accept') { if (current.status !== 'proposed' || current.proposer === p.id) throw Error('There is no alliance proposal from that captain.'); g.playerDiplomacy[key] = { status:'allied', since:g.turn }; log(g, `${p.name} and ${target.name} form an alliance. Trade is now permitted.`, 'diplo'); }
    else if (stance === 'war') { g.playerDiplomacy[key] = { status:'war', since:g.turn }; log(g, `${p.name} declares war on ${target.name}!`, 'combat'); }
    else if (stance === 'peace') { g.playerDiplomacy[key] = { status:'neutral', since:g.turn }; log(g, `${p.name} and ${target.name} return to an uneasy peace.`, 'diplo'); }
    else throw Error('Unknown diplomatic action.'); return;
  }
  if (type === 'shipUpgrade') {
    const target=g.fleets.find(x=>x.id===a.fleet&&x.owner==='terran'&&x.playerId===p.id&&x.hp>0&&['captain_ship','commander_ship'].includes(x.design));
    if(!target)throw Error('Select your Captain Ship or Commander Ship.');
    const kind=String(a.upgrade||'');const defs={engines:{cost:{credits:90,alloys:35},field:'engine',amount:1,label:'Engine array'},shields:{cost:{credits:85,alloys:30,crystals:15},field:'shield',amount:12,label:'Shield matrix'},hull:{cost:{credits:100,alloys:55},field:'hull',amount:18,label:'Reinforced hull'},hangar:{cost:{credits:110,alloys:45,crystals:12},field:'hangar',amount:1,label:'Expanded hangar'},sensors:{cost:{credits:80,alloys:25,crystals:18},field:'sensor',amount:1,label:'Survey sensors'}};const def=defs[kind];if(!def)throw Error('Unknown flagship upgrade.');target.shipUpgrades=target.shipUpgrades||{};const rank=target.shipUpgrades[kind]||0;if(rank>=(kind==='engines'?1:3))throw Error('This upgrade is already at maximum rank.');pay(g,{...def.cost,_disc:1});target.shipUpgrades[kind]=rank+1;if(kind==='hangar'){target.cargoCapacity=(target.cargoCapacity||0)+1;}else if(kind==='engines')target.perkMove=(target.perkMove||0)+1;else if(kind==='hull')target.bonusHull=(target.bonusHull||0)+18;else if(kind==='shields')target.bonusShield=(target.bonusShield||0)+12;else if(kind==='sensors')target.bonusVision=(target.bonusVision||0)+1;refreshFleet(g,target);target.hp=Math.min(target.maxHp,target.hp+(kind==='hull'?18:0));target.shield=Math.min(target.maxShield,target.shield+(kind==='shields'?12:0));log(g,`${target.name} installs ${def.label} · rank ${rank+1}.`,'sys');fx(g,'banner',{text:'FLAGSHIP UPGRADE',sub:`${target.name} · ${def.label} RANK ${rank+1}`,color:p.color,small:true});return;
  }
  if (type === 'commanderUpgrade') {
    p.ready = false;
    const target = g.fleets.find(x => x.id === a.fleet && x.owner === 'terran' && x.playerId === p.id && x.hp > 0);
    if (!target || !target.commander) throw Error('Select one of your command vessels first.');
    const skill = String(a.skill || ''), def = COMMANDER_SKILLS[skill]; if (!def) throw Error('Unknown commander ability.');
    if(def.reqLevel&&target.commander.level<def.reqLevel)throw Error(`Requires commander level ${def.reqLevel}.`);
    const level = target.commander.skills[skill] || 0; if (level >= def.max) throw Error('That commander ability is already fully trained.');
    if ((target.commander.points || 0) < 1) throw Error('This commander needs another experience level before training an ability.');
    target.commander.points--; target.commander.skills[skill] = level + 1; refreshFleet(g, target);
    log(g, `${target.name} trains ${def.name} to rank ${level + 1}.`, 'sys'); fx(g, 'banner', {text:'COMMANDER UPGRADE',sub:`${def.name} · RANK ${level+1}`,color:p.color,small:true}); return;
  }
  if (type === 'cityConstruct') {
    if (g.phase !== 'play' || g.paused || g.resolving || p.ready) throw Error('City construction is unavailable while paused, resolving, or after submitting your turn.');
    const c=g.colonies.find(x=>x.id===a.colony&&x.ownerPid===p.id); if(!c)throw Error('Select a city belonging to your civilization.');
    const id=String(a.building||''), b=BUILD[id]||WONDERS[id], wonder=!!b?.wonder; if(!b||(!wonder&&['researchOutpost','powerStation','agricultureDome','extractor','sensorOutpost','commsRelay'].includes(id)))throw Error('Choose a valid city district or wonder. Frontier installations use the Frontier Construction command.');
    c.buildings=c.buildings||[]; c.wonders=c.wonders||[]; c.buildingSites=c.buildingSites||[]; c.buildingLevels=c.buildingLevels||{};
    if(wonder){if(!hasTech(g,b.tech,p.id))throw Error(`Requires ${TECHS[b.tech]?.name||b.tech}.`);if(g.wonders.includes(id))throw Error('That wonder already stands somewhere in the Reach.');const racing=g.colonies.find(x=>x.queue&&x.queue.some(j=>j.wonderPlacement&&j.item===id));if(racing)throw Error(`${WONDERS[id].name} is already under construction in ${racing.name}.`);if((c.pop||1)<3)throw Error('Wonders need a city population of at least 3.');}else if(c.buildings.includes(id))throw Error('This city already has that building. Upgrade its existing building instead.');
    if(b.unique&&!(p.unlocks||[]).includes(id))throw Error('This unique blueprint must be recovered through an exploration expedition.');
    const tier=Math.max(1,Math.min(6,Number(c.tier)||1)), radius=Math.min(3,(c.capital?2:1)+Math.floor((tier-1)/2));
    const q=Number(a.q),r=Number(a.r),target=g.tiles[key(q,r)]; if(!target||target.t==='hole')throw Error('Choose a viable placement hex.');
    if(target.own!==`player:${p.id}`||dist(c,target)>radius)throw Error('Choose a hex inside this city’s own territorial radius.');
    if(g.colonies.some(x=>x.q===q&&x.r===r))throw Error('The city center is reserved. Place buildings on an open hex in the city territory.');
    if(target.structure||target.cityBuilding||target.mine||target.defense||target.infrastructure||g.colonies.some(x=>(x.queue||[]).some(j=>j.kind==='building'&&j.q===q&&j.r===r)))throw Error('That hex already contains infrastructure: a building, installation, or reserved construction site. Choose another open hex.');
    const rule=BUILDING_RULES[id]||{hex:'any'}; const worldKind=String(target.sys?.k||target.kind||target.biome||'').toLowerCase(); const edge=dist(c,target)>=radius;
    if(rule.hex==='resource'&&!target.res)throw Error(`${b.name} requires a mapped resource deposit on the selected hex.`);
    if(rule.hex==='edge'&&!edge)throw Error(`${b.name} must be placed on a perimeter hex of ${c.name}'s territory.`);
    if(rule.hex==='fertile'&&!/temperate|ocean|lush|garden|terran|fertile|jungle|forest/.test(worldKind))throw Error(`${b.name} requires a fertile, temperate or oceanic world hex.`);
    if(rule.hex==='orbital'&&!['system','asteroid','station'].includes(target.t))throw Error(`${b.name} requires an orbital-capable system or station hex.`);
    const slots=Math.min(16,(c.capital?7:6)+Math.floor((c.pop||1)/3)+(tier-1)*2); if(!wonder&&c.buildings.length>=slots)throw Error('This city has reached its district capacity. Upgrade the city or increase its population.');
    // 12.10.0: cities can hold up to three projects so production never idles between cycles.
    c.queue=c.queue||[]; if(c.queue.length>=3)throw Error(`${c.name}'s production queue is full (3 projects). Cancel one or wait for a project to finish.`);
    if(c.queue.some(j=>j.kind!=='unit'&&j.item===id))throw Error(`${b.name} is already queued in ${c.name}.`);
    const reserved=g.colonies.find(x=>(x.queue||[]).some(j=>j.kind==='building'&&j.q===q&&j.r===r)); if(reserved)throw Error('Another project in this region already reserved that hex. Choose a different hex.');
    if(!wonder&&c.buildings.length+c.queue.filter(j=>j.kind==='building'&&!j.wonderPlacement).length>=slots)throw Error('This city has reached its district capacity once queued projects are counted.');
    const paid=pay(g,{credits:b.credits||0,alloys:b.alloys||0,crystals:b.crystals||0,_disc:1});
    c.queue=c.queue||[];const required=Math.max(3,Math.ceil((b.alloys||25)/9)+Math.ceil((b.credits||20)/24)+(wonder?4:0));
    c.queue.push({id:nid(g,'q'),kind:'building',item:id,name:b.name,progress:0,required,q,r,wonderPlacement:wonder,paid});
    log(g,`${p.name} begins constructing ${b.name} in ${c.name} at hex ${q},${r}.`,'econ');computeTerritory(g);computeVisible(g);return {city:c.id,building:id,q,r,level:1,wonder,queued:true,required};
  }
  if (type === 'cityUpgradeBuilding') {
    if (g.phase !== 'play' || g.paused || g.resolving || p.ready) throw Error('City upgrades are unavailable while paused, resolving, or after submitting your turn.');
    const c=g.colonies.find(x=>x.id===a.colony&&x.ownerPid===p.id); if(!c)throw Error('Select one of your own cities.');
    const id=String(a.building||''), b=BUILD[id]; if(!b||!c.buildings?.includes(id))throw Error('That building is not part of this city.');
    c.buildingLevels=c.buildingLevels||{}; const level=Math.max(1,Number(c.buildingLevels[id])||1); if(level>=5)throw Error('This building has reached maximum level 5 (four upgrade stages, Stage IV complete).');
    const factor=.65*level, cost={credits:Math.ceil((b.credits||0)*factor),alloys:Math.ceil((b.alloys||0)*factor),crystals:Math.ceil((b.crystals||0)*factor)};
    pay(g,{...cost,_disc:1}); c.buildingLevels[id]=level+1;
    const site=(c.buildingSites||[]).find(x=>x.id===id); if(site){const oldTurretMax=site.maxHp||0;site.level=level+1;const rec=Combat.ensureTurret(site,level+1);if(rec&&site.hp>0)site.hp=Math.min(rec.maxHp,site.hp+Math.max(0,rec.maxHp-oldTurretMax));const t=g.tiles[key(site.q,site.r)];if(t?.cityBuilding)t.cityBuilding.level=level+1;}
    const oldMax=c.maxHp||0;c.maxHp=colonyMaxHp(g,c);c.hp=Math.min(c.maxHp,c.hp+Math.max(0,c.maxHp-oldMax)); computeVisible(g); log(g,`${p.name} upgrades ${b.name} in ${c.name} to level ${level+1}.`,'econ'); fx(g,'build',{q:site?.q??c.q,r:site?.r??c.r,name:`${b.name} · LEVEL ${level+1}`,color:p.color}); return {level:level+1};
  }
  if (type === 'cityUpgrade') {
    if (g.phase !== 'play' || g.paused || g.resolving || p.ready) throw Error('City upgrades are unavailable while paused, resolving, or after submitting your turn.');
    const c=g.colonies.find(x=>x.id===a.colony&&x.ownerPid===p.id); if(!c)throw Error('Select one of your own cities.');
    const tier=Math.max(1,Math.min(6,Number(c.tier)||1)); if(tier>=6)throw Error('This city has reached the highest development tier.');
    const next=tier+1, minPop=[0,1,3,5,7,9,10][next]; if((c.pop||1)<minPop)throw Error(`City upgrade requires population ${minPop}. Current population: ${c.pop||1}.`);
    const cost={credits:90*tier,alloys:45*tier,crystals:Math.max(0,12*(tier-1)),food:25*tier}; pay(g,{...cost,_disc:true});
    c.tier=next; c.maxHp=colonyMaxHp(g,c); c.hp=Math.min(c.maxHp,c.hp+15*tier); computeTerritory(g); computeVisible(g);
    const names=['','Outpost','Settlement','City','Metropolis','Megalopolis','Ecumenopolis'];
    log(g,`${c.name} advances to ${names[next]} tier ${next}. Its population capacity, territorial reach and production improve.`,'econ'); fx(g,'found',{q:c.q,r:c.r,name:`${names[next]} RISING`,color:p.color}); beat(g,'wonder',`${c.name} becomes a ${names[next]}, a new landmark of your civilization.`,6); return {tier:next,name:names[next]};
  }
  if (type === 'cityQueue') {
    p.ready = false;
    const c = g.colonies.find(x => x.id === a.colony && x.ownerPid === p.id); if (!c) throw Error('You can only manage your own cities.');
    const raw = String(a.item || ''), isUnit=raw.startsWith('unit:'), id=isUnit?raw.slice(5):raw, b=isUnit?UNIT_PRODUCTION[id]:BUILD[id]; if (!b || (!isUnit && b.wonder)) throw Error('Choose a valid district or production unit.');
    c.queue = c.queue || []; if (!isUnit && (c.buildings.includes(id) || c.queue.some(x => x.item === id && x.kind !== 'unit'))) throw Error('That district is already built or queued.');
    if(b.unique && !(p.unlocks||[]).includes(id)) throw Error('This unique design must be recovered through an exploration expedition.');
    if(isUnit && b.tech && !hasTech(g,b.tech,p.id)) throw Error(`Requires ${TECHS[b.tech]?.name || b.tech}. Research it before production.`);
    if(isUnit && id==='command_vessel' && !c.buildings.includes('academy')) throw Error('A Command Academy is required to train another Commander Ship.');
    const paid = pay(g, { ...(b.cost || {credits:b.credits||0,alloys:b.alloys||0,crystals:b.crystals||0,food:b.food||0}), _disc:1 });
    c.queue.push({ id:nid(g,'q'), kind:isUnit?'unit':'building', item:id, name:b.name, progress:0, required:isUnit?b.turns:Math.max(2, Math.ceil((b.alloys || 25) / 12) + Math.ceil((b.credits || 20) / 30)), paid });
    log(g, `${p.name} queues ${b.name} at ${c.name}.`, 'econ'); return;
  }
  if (type === 'acceptContract') { p.ready = false; const c=Galactic.accept(g,p,String(a.id||'')); log(g,`${p.name} accepts contract: ${c.title}.`,'diplo'); fx(g,'banner',{text:'CONTRACT ACCEPTED',sub:c.title,color:'#63eaff',small:true}); return; }
  if (type === 'abandonContract') { Galactic.abandon(p); log(g,`${p.name} abandons the active contract.`,'event'); return; }
  if (type === 'startExpedition') { if(f.hp<=0)throw Error('The selected unit is destroyed.'); p.ready = false; needExpeditionAction(); const t=g.tiles[key(f.q,f.r)]; const e=Galactic.expeditionStart(g,p,f,t); f.ap--; gainXp(g,p,8); log(g,`${p.name} begins a multi-stage expedition at ${t.sys?.n||'the derelict site'}.`,'event'); fx(g,'scan',{q:f.q,r:f.r,radius:2,color:p.color}); return; }
  if (type === 'launchConvoy') { if(f.hp<=0)throw Error('The selected ship is destroyed.'); p.ready = false; const origin=g.colonies.find(c=>c.q===f.q&&c.r===f.r&&c.ownerPid===p.id); if(!origin)throw Error('Launch supply convoys from one of your own colonies.'); const dest=g.colonies.find(c=>c.id===a.destination&&c.ownerPid===p.id&&c.id!==origin.id); if(!dest)throw Error('Choose another colony belonging to your civilization.'); if(f.ap<1)throw Error('No action points remaining.'); pay(g,{credits:85,alloys:40,_disc:1}); f.ap--; const convoy=makePlayerUnit(g,p,origin,'supply_convoy'); convoy.name=`Relief Convoy · ${origin.name}`; convoy.convoy=true; const gal=Galactic.ensure(g); gal.convoys.push({id:nid(g,'cv'),ownerPid:p.id,fleetId:convoy.id,origin:origin.id,destination:dest.id,status:'enroute',launchedTurn:g.turn}); log(g,`${p.name} launches a supply convoy for ${dest.name}. Assign a warship to escort it.`,'econ'); fx(g,'spawn',{q:convoy.q,r:convoy.r,owner:'terran',color:p.color}); return; }
  if (type === 'welcomeRefugees') { if(f.hp<=0)throw Error('The selected ship is destroyed.'); p.ready = false; if(f.ap<1)throw Error('No action points remaining.'); const gal=Galactic.ensure(g),r=gal.refugees.find(z=>!z.resolved&&z.q===f.q&&z.r===f.r&&z.expires>=g.turn); if(!r)throw Error('No refugee convoy is waiting at this location.'); const home=g.colonies.find(c=>c.ownerPid===p.id&&dist(c,r)<=2); if(!home)throw Error('Bring the refugees within two hexes of one of your colonies.'); if(p.civ.resources.food<30)throw Error('Need 30 food to resettle the refugees.'); p.civ.resources.food-=30; f.ap--; home.pop=Math.min(9,(home.pop||1)+1); r.resolved=true; if(r.fleetId)g.fleets=g.fleets.filter(x=>x.id!==r.fleetId); const rt=g.tiles[key(r.q,r.r)];if(rt)rt.refugee=false;p.galacticStats.rescues=(p.galacticStats.rescues||0)+1; gainXp(g,p,35); log(g,`${p.name} shelters refugees at ${home.name}. Population and influence grow.`,'diplo'); fx(g,'banner',{text:'REFUGEES RESCUED',sub:`${home.name} gains population`,color:'#6cf0bc'}); return; }
  function needExpeditionAction(){ if(f.ap<1)throw Error('No action points remaining.'); if(!['explorer','scout','rangers'].includes(f.unitDesign))throw Error('A Pathfinder Scout, Frontier Explorer or Ranger Team is required.'); }
  if (type === 'cityCancel') {
    p.ready = false;
    const c = g.colonies.find(x => x.id === a.colony && x.ownerPid === p.id); if (!c) throw Error('You can only manage your own cities.');
    const i = c.queue.findIndex(x => x.id === a.queue); if (i < 0) throw Error('Production order not found.');
    // 12.10.0: cancelling used to forfeit the whole cost. Refund everything if work has not begun, otherwise half.
    const job = c.queue[i], frac = (job.progress || 0) <= 0 ? 1 : .5, back = {}; if (job.paid) for (const k of Object.keys(job.paid)) { const n = Math.floor((Number(job.paid[k]) || 0) * frac); if (n > 0) { E[k] = (E[k] || 0) + n; back[k] = n; } }
    c.queue.splice(i,1); log(g, `${p.name} cancels ${job.name} at ${c.name}${Object.keys(back).length ? ' and recovers ' + Object.entries(back).map(([k,v]) => v + ' ' + k).join(', ') : ''}.`, 'econ'); return { refunded: back };
  }
  if (type === 'citySpecialize') {
    p.ready = false;
    const c = g.colonies.find(x => x.id === a.colony && x.ownerPid === p.id); if (!c) throw Error('You can only specialize your own cities.');
    const specialty = String(a.specialty || ''); if (!CITY_SPECIALTIES.includes(specialty)) throw Error('Unknown city specialization.');
    if (c.specialty === specialty) throw Error('This city already has that specialization.');
    if (c.specialtyChangedTurn === g.turn) throw Error('This city has already changed specialization this cycle.');
    if (p.civ.resources.influence < 8) throw Error('Need 8 influence to reorganize this city.');
    p.civ.resources.influence -= 8; c.specialty = specialty; c.specialtyChangedTurn = g.turn;
    log(g, `${c.name} is reorganized as a ${specialty} center.`, 'econ'); fx(g, 'build', { q: c.q, r: c.r, name: `${specialty} specialization`, color: p.color }); return;
  }
  if (type === 'vote') {
    const c = g.council; if (!c) throw Error('There is no council decision to vote on.');
    if (!c.options.some(o => o.id === a.option)) throw Error('Unknown option.');
    c.votes[p.id] = a.option; fx(g, 'vote', { pid: p.id }); return;
  }
  if (type === 'accuse') { return accuse(g, p, a.target); }
  if (type === 'unready') { p.ready = false; return; }
  if (f.hp <= 0) throw Error('Your fleet is destroyed. Use Emergency Recovery.');
  if (type === 'endTurn') { return; }
  p.ready = false;
  const needAp = n => { if (f.ap < n) throw Error('No action points remaining.'); };
  const tile = g.tiles[key(f.q, f.r)], colony = g.colonies.find(c => c.q === f.q && c.r === f.r);
  const vis = visSet(g);

  if (type === 'investigateTraitor') {
    needAp(1); if(!g.opts.traitor||!g.traitor||g.traitor.exposed)throw Error('There is no active traitor investigation.'); if((p.civ.diplomacyAP||0)<2)throw Error('Need 2 Diplomatic Action Points.'); p.civ.diplomacyAP-=2; f.ap--; const secure=g.colonies.some(c=>c.ownerPid===p.id&&c.buildings.includes('intelligence'))||Object.values(g.tiles).some(t=>t.structure?.ownerPid===p.id&&t.structure.id==='intelligence'); const evidence=Math.max(0,(g.traitor.evidence||0)+(secure?1:0)); g.traitor.evidence=Math.max(0,evidence-1); p.suspicions=p.suspicions||{}; p.suspicions[g.traitor.pid]=(p.suspicions[g.traitor.pid]||0)+evidence; log(g,`${p.name} completes a counter-intelligence sweep. ${evidence?'Evidence fragments recovered.':'No conclusive evidence found.'}`,'sys'); fx(g,'scan',{q:f.q,r:f.r,radius:3,color:p.color}); return {secret:`Counter-intelligence evidence: ${evidence} lead(s).`};
  }
  if (type === 'sabotage') {
    if (!g.traitor || g.traitor.pid !== p.id) throw Error('You are not the traitor.'); if (g.traitor.exposed) throw Error('You have been exposed.');
    needAp(1); if (p.sabTurn === g.turn) throw Error('You already sabotaged this cycle.');
    const kind = a.kind; if (!['frenzy', 'breach', 'embezzle','blackout','leak','misdirect'].includes(kind)) throw Error('Unknown sabotage.');
    f.ap--; p.sabTurn = g.turn; g.traitor.heat++; p.bonus += 40; let txt = '';
    if (kind === 'frenzy') { g.factions.choir.frenzy = 1; txt = 'The Choir is guided to your weak points. Its fleets will move faster.'; if(g.traitor.objective==='feed_choir')g.traitor.objectiveProgress++; }
    else if (kind === 'breach') { const c = pick(g.colonies); if (c) { c.hp = Math.max(1, c.hp - 20); txt = `A hidden charge cracks ${c.name}'s hull.`; } }
    else if(kind==='embezzle'){ E.credits = Math.max(0, E.credits - 80); p.bonus += 30; txt = 'You quietly skim 80 credits from the treasury.'; }
    else if(kind==='blackout'){const c=pick(g.colonies.filter(x=>x.ownerPid));if(c){const b=c.buildings.find(x=>['defense','battery','shieldDome','shieldGenerator','heavyTurret','flakBattery','antiCapital'].includes(x));if(b){c.disabledBuildings=c.disabledBuildings||{};c.disabledBuildings[b]=g.turn+2;txt=`A systems blackout disables ${b} at ${c.name} for two cycles.`;if(g.traitor.objective==='cripple_defenses')g.traitor.objectiveProgress++;}else txt='The blackout disrupts colony communications but no defense grid is found.';}}
    else if(kind==='leak'){E.influence=Math.max(0,E.influence-8);g.factions.choir.intel=(g.factions.choir.intel||0)+1;g.players.forEach(x=>{x.research=Math.max(0,x.research-15);});txt='Sensitive research schedules leak to the Choir. The Concord loses 8 influence and 15 research per captain.';if(g.traitor.objective==='delay_research')g.traitor.objectiveProgress++;}
    else if(kind==='misdirect'){const c=pick(g.colonies.filter(x=>x.ownerPid));if(c){fx(g,'falseContact',{q:c.q,r:c.r});txt=`A false sensor contact is generated near ${c.name}.`;}else txt='A false sensor contact is planted in deep space.';}
    log(g, 'Unexplained systems failure across the Concord. Someone aboard may be a spy.', 'sys'); beat(g, 'sabotage', 'Something sabotages the Concord from within. Someone among the crew is not what they seem.', 5); fx(g, 'sabotage', {});
    g.traitor.evidence=(g.traitor.evidence||0)+1; g.traitor.lastSabotage=g.turn;g.traitor.objectiveComplete=g.traitor.objectiveProgress>=g.traitor.objectiveGoal;
    if (g.traitor.heat >= 5) { g.traitor.exposed = true; log(g, `SABOTAGE TRACED: ${p.name} was the traitor!`, 'sys'); fx(g, 'banner', { text: 'THE TRAITOR IS EXPOSED', sub: p.name, color: '#ff647f' }); beat(g, 'traitor', `${p.name} is exposed as the traitor.`, 8); }
    return { secret: txt };
  }
  if (type === 'move') {
    // Always resolve the commanded unit explicitly. This prevents a stale activeFleetId
    // (common after switching between the flagship and opening Settler Convoy) from
    // silently applying a move to a different unit.
    const moving = a.unitId || a.id
      ? g.fleets.find(x => x.id === (a.unitId || a.id) && x.owner === 'terran' && x.playerId === p.id && x.hp > 0 && !x.embarkedOn)
      : f;
    if (!moving) throw Error('Select an operational unit you own before moving.');
    if (moving.convoy) throw Error('Supply convoys follow their assigned relief route automatically. Keep a warship nearby to escort them.');
    if (moving.mp <= 0) throw Error(`${moving.name} has no movement points remaining. End the cycle to restore movement.`);
    const goal = { q: +a.q, r: +a.r }; if (!SF.inMap(goal.q, goal.r)) throw Error('That is outside the map.');
    if (goal.q === moving.q && goal.r === moving.r) throw Error('You are already there.');
    const res = SF.dijkstra(moving, costFn(g, moving), moving.mp), path = SF.pathTo(res, moving, goal);
    if (!path) throw Error('Out of range or blocked. Check this unit’s movement points and the terrain.');
    const cost = res.cost.get(key(goal.q, goal.r)); moving.mp -= cost;
    if (moving.fort || moving.orders?.fortified) { moving.fort = 0; if (moving.orders) { moving.orders.fortified = false; moving.orders.fortifyProgress = 0; if (moving.orders.mode === 'fortify') moving.orders.mode = 'none'; } } /* 12.38.0 fortify holds only while you hold */
    p.activeFleetId = moving.id;
    const from = { q: moving.q, r: moving.r }; moving.q = goal.q; moving.r = goal.r; g.fleets.filter(x=>x.embarkedOn===moving.id).forEach(x=>{x.q=moving.q;x.r=moving.r;});
    path.forEach(s => explore(g, s.q, s.r, moving.vision, p.id));
    let teleported=false;
    for (const step of path) {
      const crossed = g.tiles[key(step.q,step.r)];
      if (crossed && crossed.special && !crossed.special.discovered && crossed.special.kind) { triggerSpecialTile(g,p,moving,crossed); if(moving._wormholeTransit){teleported=true;delete moving._wormholeTransit;moving.mp=0;break;} }
      const hazardTile = g.tiles[key(step.q, step.r)]; if (!hazardTile || !hazardTile.hazard || moving.hp <= 0) continue;
      const hazard = hazardTile.hazard, damage = { ion: 5, debris: 4, radiation: 6, shear: 7 }[hazard] || 4;
      applyDamage(moving, damage); const hazardName = { ion: 'ION STORM', debris: 'DEBRIS FIELD', radiation: 'RADIATION FRONT', shear: 'GRAVITY SHEAR' }[hazard] || 'TERRAIN HAZARD';
      log(g, `${moving.name} crosses ${hazardName}; ${damage} damage absorbed by shields and hull.`, 'combat'); fx(g, 'hazard', { q: step.q, r: step.r, hazard, damage, name: hazardName });
      if (moving.hp <= 0) { downFleet(g, moving); break; }
    }
    g.fleets.filter(x=>x.embarkedOn===moving.id).forEach(x=>{x.q=moving.q;x.r=moving.r;});
    fx(g, 'move', { id: moving.id, path: teleported?[from,{q:moving.q,r:moving.r}]:[from,...path], owner: 'terran', color: p.color, teleport:teleported });
    if (moving.commander) gainCommanderXp(g,moving,Math.max(1,path.length*2));
    computeVisible(g);
    NewWorld.onFleetMoved(g, NW_HELPERS(), p, moving, from); /* 12.35.0 crossing/landfall */
    const nt = g.tiles[key(moving.q, moving.r)];
    if (nt && nt.t === 'beacon') log(g, `${p.name} reaches the Shattered Signal. The wreck hums. Investigate it.`, 'event');
    return { story: null };
  }
  if (type === 'choosePromotion') {
    /* 12.38.0 unit XP hook: combat earns XP, the captain chooses. */
    const u = g.fleets.find(x => x.id === a.unitId && x.owner === 'terran' && x.playerId === p.id && x.hp > 0);
    if (!u) throw Error('Select one of your operational units.');
    if (!(u.pendingPromotion > 0)) throw Error(`${u.name} has no promotion ready. Earn XP in combat first.`);
    const opt = Combat.promotionOptions(u).find(o => o.id === a.promotion);
    if (!opt) throw Error('That promotion is not available to this unit class.');
    u.promotions = u.promotions || []; u.promotions.push(opt.id); u.pendingPromotion--;
    const oldMax = u.maxHp; refreshFleet(g, u);
    if (opt.id === 'bulwark') u.hp = Math.min(u.maxHp, u.hp + Math.max(0, u.maxHp - oldMax));
    log(g, `${u.name} is promoted: ${opt.name} — ${opt.desc}.`, 'sys');
    fx(g, 'levelup', { q: u.q, r: u.r, name: u.name, promotion: opt.id });
    return { promotion: opt.id, pendingPromotion: u.pendingPromotion };
  }
  if (type === 'setTurretTargeting') {
    const c = g.colonies.find(x => x.id === a.colony && x.ownerPid === p.id);
    if (!c) throw Error('Select one of your own cities.');
    if (!Combat.TARGETING_MODES.includes(a.mode)) throw Error('Choose weakest, strongest, nearest or capital targeting.');
    c.turretTargeting = a.mode;
    log(g, `${c.name}'s turrets now target: ${a.mode}.`, 'sys');
    return { colony: c.id, mode: a.mode };
  }
  if (type === 'attack') {
    const attacker = a.unitId ? g.fleets.find(x => x.id === a.unitId && x.owner === 'terran' && x.playerId === p.id && x.hp > 0 && !x.embarkedOn) : f;
    if (!attacker) throw Error('Select an operational ship before attacking.');
    if (attacker.unitDesign === 'settler') throw Error('Settler Convoys cannot attack. Escort them with combat units.');
    if (!(attacker.atk > 0)) throw Error('This unit has no weapons. Escort it with a combat unit.');
    if (attacker.ap < 1) throw Error('This ship has no action points remaining.');
    /* 12.38.0: a turret building is a unit-like target of its own —
       kind 'turret', id '<colonyId>:<buildingId>'. */
    let turretTarget = null, turretColony = null;
    if (a.kind === 'turret') {
      const [colonyId, buildingId] = String(a.id || '').split(':');
      turretColony = g.colonies.find(c => c.id === colonyId);
      if (turretColony) turretTarget = Combat.colonyTurrets(g, turretColony).find(t => t.id === buildingId) || null;
      if (!turretTarget) throw Error('That turret is unavailable.');
      if (turretTarget.hp <= 0) throw Error('That turret is already offline. It will repair if left alone.');
    }
    const tgt = turretTarget || (a.kind === 'stronghold' ? g.strongholds.find(s => s.id === a.id) : a.kind === 'colony' ? g.colonies.find(c => c.id === a.id) : g.fleets.find(x => x.id === a.id && x.hp > 0 && (x.owner !== 'terran' || x.playerId !== p.id)));
    if (!tgt) throw Error('Target unavailable.'); if (tgt.noncombatant) throw Error('Civilian refugee convoys are noncombatants. Escort or rescue them instead.');
    const enemyPlayer = tgt.owner === 'terran' && tgt.playerId && tgt.playerId !== p.id;
    const enemyColony = a.kind === 'colony' || a.kind === 'turret';
    const colonyOwnerPid = turretColony ? turretColony.ownerPid : tgt.ownerPid;
    const fid = tgt.owner || tgt.faction || tgt.ownerFaction || (turretColony && turretColony.ownerFaction);
    if (enemyColony && colonyOwnerPid === p.id) throw Error('That is your own city.');
    const newWorldTarget = NewWorld.NEW_FACTIONS.includes(fid); /* 12.35.0: first strike on a New World power is a declaration — and remembered */
    if (!newWorldTarget && (enemyPlayer ? playerRelation(g, p.id, tgt.playerId).status !== 'war' : enemyColony ? (colonyOwnerPid ? playerRelation(g, p.id, colonyOwnerPid).status !== 'war' : !isHostile(g, fid)) : !isHostile(g, fid))) throw Error(enemyPlayer || (enemyColony && colonyOwnerPid) ? 'You are not at war with that civilization.' : `That power is not at war with you.`);
    if (newWorldTarget) NewWorld.onHostileAct(g, NW_HELPERS(), p, turretColony || tgt);
    if (!vis.has(key(tgt.q, tgt.r))) throw Error('Target is hidden in the fog.');
    if (dist(attacker, tgt) > attacker.range) throw Error(`Target is out of range (${attacker.range} hex${attacker.range > 1 ? 'es' : ''}). ${Combat.unitClass(attacker) === 'melee' ? 'Move adjacent first.' : 'Close to firing range first.'}`);
    attacker.ap--;
    if (a.kind === 'turret') {
      const site = turretTarget.site;
      const hit = strike(g, attacker, { ...turretTarget, name: `${turretColony.name}'s ${turretTarget.label}`, shield: 0, maxShield: 0, ev: 0 }, { targetKind: 'turret' });
      if (hit.hit) { p.dmg += hit.dmg; p.t.dmg += hit.dmg; site.hp = Math.max(0, (site.hp ?? turretTarget.maxHp) - hit.dmg); }
      fx(g, 'attack', { from: { q: attacker.q, r: attacker.r }, to: { q: tgt.q, r: tgt.r }, dmg: hit.dmg, hit: hit.hit, crit: hit.crit, owner: 'terran', color: p.color, kind: 'cannon', target: a.id });
      log(g, `${attacker.name} ${hit.hit ? 'hits' : 'misses'} ${turretColony.name}'s ${turretTarget.label}${hit.hit ? ` for ${hit.dmg} (${site.hp}/${turretTarget.maxHp} HP)` : ''}.`, 'combat');
      if (site.hp <= 0) { Combat.gainCombatXp(attacker, 6); log(g, `${turretColony.name}'s ${turretTarget.label} is OFFLINE. It repairs if the city is left alone.`, 'combat'); fx(g, 'destroy', { q: tgt.q, r: tgt.r, what: 'turret', id: a.id }); }
      else if (hit.hit) { const back = counterAttack(g, turretTarget, attacker, { turret: { ...turretTarget, hp: site.hp } }); if (back && attacker.hp <= 0) downFleet(g, attacker); }
      return;
    }
    if (enemyColony) {
      const hit = strike(g, attacker, tgt, { targetKind: 'colony' });
      if (hit.hit) {
        p.dmg += hit.dmg; p.t.dmg += hit.dmg;
        /* Walls first: half the damage also chews the strongest
           operational turret, so besieging a city silences its guns. */
        const guns = Combat.colonyTurrets(g, tgt).filter(t => t.operational).sort((x, y) => y.atk - x.atk);
        if (guns.length && guns[0].site) {
          guns[0].site.hp = Math.max(0, (guns[0].site.hp ?? guns[0].maxHp) - Math.ceil(hit.dmg / 2));
          if (guns[0].site.hp <= 0) log(g, `${tgt.name}'s ${guns[0].label} is knocked OFFLINE by the bombardment.`, 'combat');
        }
      }
      fx(g, 'attack', { from: { q: attacker.q, r: attacker.r }, to: { q: tgt.q, r: tgt.r }, dmg: hit.dmg, hit: hit.hit, crit: hit.crit, owner: 'terran', color: p.color, kind: 'cannon', target: tgt.id });
      log(g, `${attacker.name} (${Combat.unitClass(attacker)} ${hit.preview?.attackStrength}) ${hit.hit ? 'strikes' : 'misses'} ${tgt.name} (city defense ${hit.preview?.defenseStrength})${hit.hit ? ' for ' + hit.dmg : ''}.`, 'combat');
      if (tgt.hp <= 0) { Combat.gainCombatXp(attacker, 6); colonyDestroyed(g, tgt); return; }
      /* City counter-strike: strongest operational turret in range. */
      const gun = Combat.colonyTurrets(g, tgt).filter(t => t.operational && dist(attacker, t) <= t.range).sort((x, y) => y.atk - x.atk)[0];
      if (gun) { const back = counterAttack(g, gun, attacker, { turret: gun }); if (back && attacker.hp <= 0) downFleet(g, attacker); }
      return;
    }
    if (enemyPlayer) {
      const hit = strike(g, attacker, tgt, {});
      if (hit.hit) { p.dmg += hit.dmg; p.t.dmg += hit.dmg; }
      fx(g, 'attack', { from: { q: attacker.q, r: attacker.r }, to: { q: tgt.q, r: tgt.r }, dmg: hit.dmg, hit: hit.hit, owner: 'terran', color: p.color, kind: 'laser', target: tgt.id });
      log(g, `${attacker.name} attacks ${tgt.name}${hit.hit ? ' for ' + hit.dmg : ' and misses'}.`, 'combat');
      if (tgt.hp <= 0) { Combat.gainCombatXp(attacker, 6); downFleet(g, tgt); return; }
      const back = counterAttack(g, tgt, attacker);
      if (back && attacker.hp <= 0) downFleet(g, attacker);
      return;
    }
    return doAttack(g, p, attacker, tgt, {});
  }
  if (type === 'plantBeacon') {
    needAp(1); if (!['beacon_tender','engineer'].includes(f.unitDesign)) throw Error('A Beacon Tender or Engineer Corps unit is required.');
    if (!tile || tile.t === 'hole' || tile.t === 'beacon') throw Error('Choose a viable tile for the communications beacon.');
    if (tile.own && tile.own !== `player:${p.id}`) throw Error('You cannot establish a beacon inside another civilization’s territory.');
    const adjacent = SF.ring(f.q,f.r,1).some(t=>g.tiles[key(t.q,t.r)]?.own===`player:${p.id}`) || (g.beacons||[]).some(b=>b.ownerPid===p.id&&dist(b,f)<=3);
    if (!adjacent) throw Error('A beacon must extend from your existing territorial network.');
    const nearbyHostiles = g.fleets.some(x=>x.hp>0&&dist(x,f)<=2&&(x.owner!=='terran'&&isHostile(g,x.owner)||(x.owner==='terran'&&x.playerId!==p.id&&playerRelation(g,p.id,x.playerId).status==='war'))) || g.strongholds.some(x=>isHostile(g,x.faction)&&dist(x,f)<=2);
    if (nearbyHostiles) throw Error('Clear all hostile forces and stations within two hexes before planting a beacon.');
    if ((g.beacons||[]).some(b=>b.q===f.q&&b.r===f.r)) throw Error('A communications beacon already occupies this tile.');
    pay(g,{credits:100,alloys:65,crystals:20,_disc:1}); f.ap--; g.beacons.push({id:nid(g,'b'),ownerPid:p.id,q:f.q,r:f.r,hp:70,maxHp:70,level:1,createdTurn:g.turn});
    computeTerritory(g); gainXp(g,p,18); gainCommanderXp(g,f,20); log(g,`${p.name} establishes a communications beacon. Territorial control and supply coverage expand.`, 'econ'); fx(g,'build',{q:f.q,r:f.r,name:'Communications Beacon',color:p.color}); return;
  }
  if (type === 'cloakFleet') {
    if(!hasTech(g,'cloak',p.id))throw Error('Research Phase Cloaking first.'); needAp(1); if(f.domain==='ground')throw Error('Phase cloaking is only available to starships.'); f.ap--; f.cloak=1; f.shield=Math.min(f.maxShield,f.shield+8); fx(g,'cloak',{q:f.q,r:f.r,color:p.color}); log(g,`${f.name} activates its phase-cloak drive. Advanced counter-stealth sensors may still detect it.`,'event'); return;
  }
  if (type === 'buildLine') {
    needAp(1); const target=g.tiles[key(Number(a.q??f.q),Number(a.r??f.r))]; if(!target||target.t==='hole')throw Error('Choose a viable hex.'); if(target.own!==`player:${p.id}`)throw Error('Supply lines can only cross your claimed territory.'); if(target.infrastructure?.ownerPid===p.id)throw Error('A supply line already crosses this hex.');
    const linked=SF.ring(target.q,target.r,1).some(n=>{const x=g.tiles[key(n.q,n.r)];return x&&((x.infrastructure?.ownerPid===p.id)||(x.structure?.ownerPid===p.id)||(g.colonies.some(c=>c.ownerPid===p.id&&c.q===n.q&&c.r===n.r)));}); if(!linked&&!g.colonies.some(c=>c.ownerPid===p.id&&dist(c,target)<=2))throw Error('Extend a supply line from a colony or existing connected structure.');
    pay(g,{credits:18,alloys:12,_disc:1}); f.ap--; target.infrastructure={ownerPid:p.id,createdTurn:g.turn}; log(g,`${p.name} lays a supply line through ${target.sys?.n||`hex ${target.q},${target.r}`}.`,'econ'); fx(g,'build',{q:target.q,r:target.r,name:'Supply Line',color:p.color}); return;
  }
  if (type === 'buildStructure') {
    needAp(1); const id=String(a.structure||''), def=BUILD[id]; if(!def)throw Error('Unknown frontier structure.');
    const target=g.tiles[key(Number(a.q ?? f.q),Number(a.r ?? f.r))]; if(!target||target.t==='hole')throw Error('Choose a viable hex.');
    if(target.own!==`player:${p.id}`)throw Error('Structures can only be built on hexes owned by your civilization.');
    if(target.structure||target.cityBuilding||target.mine||target.defense)throw Error('This hex already contains a building or installation. One building per hex.');
    if(id==='extractor'&&!target.res)throw Error('Automated extractors must be built directly on a strategic resource node.');
    if(id==='sensorOutpost'&&!hasTech(g,'sensors',p.id))throw Error('Requires Deep Space Sensor Networks.');
    if(id==='antiCloak'&&!hasTech(g,'countercloak',p.id))throw Error('Requires Counter-Stealth Arrays.');
    pay(g,{credits:def.credits||0,alloys:def.alloys||0,crystals:def.crystals||0,_disc:1}); f.ap--; target.structure={id,ownerPid:p.id,hp:(Combat.turretStats(id,1)||{}).maxHp||80,maxHp:(Combat.turretStats(id,1)||{}).maxHp||80,xp:0,kills:0,level:1,createdTurn:g.turn,...(id==='extractor'?{mineType:({titanium:'Titanium Mine',helium:'Helium Extractor',xenocrystal:'Xenocrystal Mine','rare-earth':'Rare-Earth Mine'})[target.res]||'Resource Mine'}:{})};
    log(g,`${p.name} completes ${def.name} at ${target.sys?.n||`hex ${target.q},${target.r}`}.`,'econ'); fx(g,'build',{q:target.q,r:target.r,name:def.name,color:p.color}); computeTerritory(g); return;
  }
  if (type === 'diplomaticAction') {
    const target=String(a.target||''), action=String(a.action||''), isPlayer=g.players.some(x=>x.id===target&&x.id!==p.id), faction=g.factions[target];
    const cost={contact:1,trade:2,research_exchange:3,non_aggression:3,alliance:5,mutual_defense:5,share_intel:2,withdraw:2,sanctions:3,ultimatum:4,peace:2,ceasefire:2,bribe:2,trade_faction:2,tech_exchange:4,assistance:3,communicate:2,disrupt:3}[action];
    if(!cost)throw Error('Unknown diplomatic action.'); if((p.civ.diplomacyAP||0)<cost)throw Error(`Need ${cost} Diplomatic Action Points.`);
    if(isPlayer){
      if(['bribe','trade_faction','tech_exchange','assistance','communicate','disrupt'].includes(action))throw Error('That action is only available with a galactic power.');
      const partner=g.players.find(x=>x.id===target),rel=playerRelation(g,p.id,target),k=relationKey(p.id,target);
      if(action==='contact'||action==='trade'||action==='research_exchange'||action==='share_intel'){g.playerDiplomacy[k]={...rel,status:action==='trade'?'trade':rel.status,trust:(rel.trust||0)+1,since:g.turn};}
      else if(action==='non_aggression'||action==='alliance'||action==='mutual_defense'){g.playerDiplomacy[k]={...rel,status:action==='alliance'||action==='mutual_defense'?'proposed':'non_aggression',treaty:action,since:g.turn};}
      else if(action==='peace'||action==='ceasefire'){g.playerDiplomacy[k]={status:'neutral',since:g.turn};}
      else if(action==='ultimatum'){g.playerDiplomacy[k]={...rel,status:'ultimatum',since:g.turn};}
      else if(action==='sanctions'){g.playerDiplomacy[k]={...rel,sanctions:true,since:g.turn};partner.civ.resources.credits=Math.max(0,partner.civ.resources.credits-25);}
      else if(action==='withdraw'){g.playerDiplomacy[k]={...rel,withdrawalDemand:g.turn};}
      if(action==='trade'){p.civ.resources.credits+=30;partner.civ.resources.credits+=30;}
      if(action==='research_exchange'){log(g,`Research exchange established between ${p.name} and ${partner.name}; technology knowledge may now be shared through tech exchange.`,'diplo');}
      if(action==='share_intel'){g.playerDiplomacy[k].intelUntil=g.turn+3;}
      if(action==='assistance'){if(p.civ.resources.credits<50)throw Error('Need 50 credits to provide assistance.');p.civ.resources.credits-=50;partner.civ.resources.credits+=50;}
      if(action==='tech_exchange'){const tech=(partner.techs||[]).find(id=>!p.techs.includes(id)&&techAvailable(g,id,p.id));if(!tech)throw Error('Your partner has no transferable technology you can research.');p.techs.push(tech);checkTech(g,p.id);}
    }
    else if(faction){
      if(['non_aggression','alliance','mutual_defense','peace','ceasefire','ultimatum','withdraw','sanctions','share_intel'].includes(action))throw Error('That treaty action requires another player civilization.');
      if(!faction.met&&action!=='communicate')throw Error('You must establish sensor contact before diplomacy.'); if(faction.locked&&!['communicate','disrupt'].includes(action))throw Error(`${faction.name} refuses diplomatic negotiations.`);
      const fd=g.factionDiplomacy[target]||(g.factionDiplomacy[target]={trust:0,history:[]}); fd.trust+=['bribe','assistance','trade_faction','tech_exchange'].includes(action)?2:1; fd.history.push({turn:g.turn,action,by:p.id});
      const civ=faction.aiCiv||(faction.aiCiv={credits:0,alloys:0,crystals:0,food:0,influence:0,research:0,techs:[]});
      if(action==='bribe'){if(p.civ.resources.credits<60)throw Error('Need 60 credits to bribe this power.');p.civ.resources.credits-=60;faction.stance=Math.min(4,faction.stance+1);}
      if(action==='trade_faction'){if(civ.credits<25)throw Error('This power has insufficient trade reserves.');civ.credits-=25;p.civ.resources.credits+=35;}
      if(action==='assistance'){if(p.civ.resources.credits<50)throw Error('Need 50 credits to provide assistance.');p.civ.resources.credits-=50;civ.credits=(civ.credits||0)+50;}
      if(action==='tech_exchange'){const tech=(civ.techs||[]).find(id=>!p.techs.includes(id)&&techAvailable(g,id,p.id));if(!tech)throw Error('This power has no transferable technology.');p.techs.push(tech);checkTech(g,p.id);}
      if(action==='disrupt'){faction.frenzy=0;faction.aiCiv.credits=Math.max(0,(civ.credits||0)-20);}
      if(action==='communicate')faction.met=true;
      if(fd.trust>=4&&faction.stance<4)faction.stance=Math.min(4,faction.stance+1);
    }
    else throw Error('Unknown diplomatic target.');
    p.civ.diplomacyAP-=cost; log(g,`${p.name} conducts diplomacy: ${action.replaceAll('_',' ')} with ${isPlayer?g.players.find(x=>x.id===target).name:faction.name}.`,'diplo'); fx(g,'diplo',{faction:target,action}); return;
  }
  if (type === 'buildMine') {
    throw Error('Mobile mining has been retired. Claim the hex and build an Automated Resource Extractor instead.');
  }
  if (type === 'buildDefense') {
    needAp(1); if (f.unitDesign!=='defense_engineer') throw Error('A Defense Engineer is required to construct a field defense.');
    if (!tile || tile.own!==`player:${p.id}`) throw Error('Defensive installations must be built inside your territory.');
    if (tile.defense) throw Error('A defensive installation already occupies this tile.');
    pay(g,{credits:70,alloys:65,crystals:12,_disc:1}); f.ap--; tile.defense={ownerPid:p.id,hp:65,maxHp:65,atk:9,range:2};
    gainXp(g,p,14); log(g,`${p.name} constructs a fortified automated defense platform.`, 'econ'); fx(g,'build',{q:f.q,r:f.r,name:'Defense Platform',color:p.color}); return;
  }
  if (type === 'survey') {
    needAp(1); if (!['explorer','scout','rangers'].includes(f.unitDesign)) throw Error('A dedicated exploration unit is required to conduct a frontier survey.');
    f.ap--; const rad=f.unitDesign==='explorer'?5:4, newly=explore(g,f.q,f.r,rad); let reward=0, finds=[];
    for(const t of SF.ring(f.q,f.r,rad)){const k=key(t.q,t.r),x=g.tiles[k];if(!x||!g.explored[k])continue;const claim=`${p.id}:${k}`;if(g.discoveryClaims[claim])continue;if(x.res||x.a||x.t==='system'||x.t==='beacon'){g.discoveryClaims[claim]=1;reward+=x.a?18:x.res?10:x.t==='system'?5:0;if(x.a)finds.push('anomaly');else if(x.res)finds.push(x.res);}}
    const rp=Math.max(3,Math.floor(newly/2))+reward; addResearch(g,rp,p.id); p.civ.resources.credits+=Math.min(80,reward*2); p.exploration=p.exploration||{surveys:0,discoveries:0};p.exploration.surveys++;p.exploration.discoveries+=finds.length;p.galacticStats=p.galacticStats||{};p.galacticStats.surveys=(p.galacticStats.surveys||0)+1;p.galacticStats.discoveries=(p.galacticStats.discoveries||0)+finds.length;
    gainXp(g,p,12+newly);gainCommanderXp(g,f,18+newly);fx(g,'scan',{q:f.q,r:f.r,radius:rad,color:p.color});computeVisible(g);
    log(g,`${p.name} completes a frontier survey: ${newly} new hexes charted, ${finds.length} discoveries logged. +${rp} research.`, 'event');return;
  }
  if (type === 'scan') {
    needAp(1); f.ap--;
    const rad = f.vision + 2, n = explore(g, f.q, f.r, rad, p.id);
    gainXp(g, p, 5 + n);
    fx(g, 'scan', { q: f.q, r: f.r, radius: rad, color: p.color }); computeVisible(g);
    log(g, `${p.name} sweeps the sector: ${n} new hexes charted. +${3 + Math.floor(n / 3)} research.`, 'event'); return;
  }
  if (type === 'extract') {
    throw Error('Manual unit mining has been retired. Build an Automated Resource Extractor and connect it to your supply network.');
  }
  if (type === 'colonize') {
    // Resolve the commanded settler explicitly. UI focus can lag behind socket state
    // when players switch between the flagship and convoy, so never trust the
    // generic active fleet for this irreversible action.
    const settler = g.fleets.find(x => x.id === (a.unitId || a.id || f.id) && x.owner === 'terran' && x.playerId === p.id && x.hp > 0 && !x.embarkedOn);
    if (!settler || settler.unitDesign !== 'settler') throw Error('Select your operational Settler Convoy before founding a city.');
    const site = g.tiles[key(settler.q, settler.r)];
    const occupiedColony = g.colonies.find(c => c.q === settler.q && c.r === settler.r);
    if (settler.ap < 1) throw Error('The Settler Convoy needs one action point to found a city.');
    if (!site || site.t !== 'system') throw Error('Move the Settler Convoy onto a star system before founding a city.');
    // Every unoccupied star system is settleable; planet type changes its native bonuses, not eligibility.
    if (site.buildable === false) log(g, `${site.sys?.n || 'This world'} is a harsh environment; its planetary conditions affect development, but do not prevent settlement.`, 'sys');
    if (occupiedColony || g.strongholds.some(s => s.q === settler.q && s.r === settler.r)) throw Error('This system is already occupied.');
    if (site.own && site.own !== 'terran' && site.own !== `player:${p.id}`) { const rivalPid=site.own.startsWith('player:')?site.own.slice(7):null; const atWar=rivalPid?playerRelation(g,p.id,rivalPid).status==='war':isHostile(g,site.own); if(!atWar)throw Error('This system lies in another power’s territory. Declare war to claim hostile territory.'); }
    // Colony founding is intentionally not limited by distance. Adjacent settlements are allowed; logistics never gate the founding action.
    const foundingCost = firstColonyCost(g, p);
    pay(g, foundingCost); settler.ap--;
    const firstCity = !g.colonies.some(x => x.ownerPid === p.id); const planetKind=site.sys?.k||'rocky'; const planetPerks={rocky:{label:'Balanced World',bonus:'standard industry and growth'},ocean:{label:'Oceanic World',bonus:'+food and population growth'},ice:{label:'Cryo World',bonus:'+crystals and food'},gas:{label:'Gas Giant Habitat',bonus:'+crystals and alloys'},ruins:{label:'Ancient World',bonus:'+credits and crystals'},forge:{label:'Forge World',bonus:'+alloy production'}}; const c = { id: nid(g, 'c'), name: site.sys?.n || `Colony ${settler.q},${settler.r}`, q: settler.q, r: settler.r, kind: planetKind, planetPerk:planetPerks[planetKind]||planetPerks.rocky, pop: firstCity ? 2 : 1, hp: firstCity ? 80 : 55, maxHp: firstCity ? 80 : 55, buildings: firstCity ? ['shipyard', 'defense'] : [] /* 12.20: first settlement can defend itself (grid turret + bombardment mitigation) */, wonders: [], growth: 0, capital: firstCity, founder: p.name, ownerPid: p.id, specialty: 'balanced', specialtyChangedTurn: 0, queue: [] };
    c.maxHp = colonyMaxHp(g, c); c.hp = c.maxHp; g.colonies.push(c); ensureBuildingSites(g, c); g.hasFoundedColony = true; g.stats.colonies++;
    computeTerritory(g); explore(g, settler.q, settler.r, 2, p.id); computeVisible(g); gainXp(g, p, 40);
    // Consume the convoy from authoritative state and return focus to the flagship
    // (or another surviving owned unit if the flagship was lost).
    g.fleets = g.fleets.filter(x => x.id !== settler.id);
    const nextUnit = g.fleets.find(x => x.id === p.fleetId && x.owner === 'terran' && x.playerId === p.id && x.hp > 0 && !x.embarkedOn)
      || g.fleets.find(x => x.owner === 'terran' && x.playerId === p.id && x.hp > 0 && !x.embarkedOn);
    p.activeFleetId = nextUnit?.id || null;
    p.founded++; p.t.found++; log(g, `${p.name} establishes the settlement of ${c.name}! The Settler Convoy has been expended.`, 'sys'); fx(g, 'found', { q: c.q, r: c.r, name: c.name, color: p.color });
    beat(g, 'found', `${p.name} plants a flag and founds ${c.name}, a new light in the dark of the Reach.`, 6); award(g, 'pioneer', p); if (g.colonies.filter(c=>c.ownerPid===p.id).length >= 5) award(g, 'frontier', p);
    return {};
  }
  if (type === 'build') {
    
    needAp(1); const b = BUILD[a.b] || WONDERS[a.b]; if (!b) throw Error('Unknown building.'); if (!colony) throw Error('Move your fleet onto a colony to build.'); if (colony.ownerPid !== p.id) throw Error('You can only develop cities belonging to your civilization.'); 
    if (b.wonder) {
      if (!hasTech(g, b.tech, p.id)) throw Error(`Requires ${TECHS[b.tech].name}.`); if (g.wonders.includes(a.b)) throw Error('That wonder already stands somewhere in the Reach.');
      if (colony.pop < 3) throw Error('Wonders need a colony of population 3 or more.');
      pay(g, { alloys: b.alloys, crystals: b.crystals, credits: b.credits, _disc: 1 }); f.ap--;
      colony.wonders.push(a.b); g.wonders.push(a.b); ensureBuildingSites(g, colony); g.colonies.forEach(c => { const old = c.maxHp; c.maxHp = colonyMaxHp(g, c); c.hp = Math.min(c.maxHp, c.hp + Math.max(0, c.maxHp - old)); }); refreshAll(g); gainXp(g, p, 80);
      log(g, `WONDER COMPLETED: ${b.name} at ${colony.name}!`, 'sys'); fx(g, 'wonder', { q: colony.q, r: colony.r, name: b.name, desc: b.desc, color: p.color });
      beat(g, 'wonder', `${p.name} completes the ${b.name} at ${colony.name}. Nothing like it has stood in the Reach in a thousand years.`, 8); award(g, 'wonder_maker', p); p.builds++; p.t.builds++; return {};
    }
    if (b.unique && !(p.unlocks||[]).includes(a.b)) throw Error('This unique structure blueprint must be recovered through an exploration expedition.');
    if (colony.buildings.includes(a.b)) throw Error('Already built here.');
    if (colony.buildings.length >= (colony.capital ? 7 : 6)) throw Error('No free district slots.');
    pay(g, { alloys: b.alloys, crystals: b.crystals, credits: b.credits, _disc: 1 }); f.ap--;
    colony.buildings.push(a.b); ensureBuildingSites(g, colony); colony.maxHp = colonyMaxHp(g, colony); if (a.b === 'defense') colony.hp += 40; gainXp(g, p, 12); p.builds++; p.t.builds++;
    log(g, `${p.name} builds a ${b.name} at ${colony.name}.`, 'econ'); fx(g, 'build', { q: colony.q, r: colony.r, name: b.name, color: p.color }); beat(g, 'build', `${b.name} rises above ${colony.name}, strengthening the settlement.`, 4); return;
  }
  if (type === 'tradeRoute') {
    
    needAp(1); const from = g.colonies.find(c => c.q === f.q && c.r === f.r), to = g.colonies.find(c => c.id === a.target);
    if (!from) throw Error('Start a route from a colony.');
    if (!to || to.id === from.id) throw Error('Choose a different allied colony.');
    if (to.ownerPid !== p.id) { const rel = to.ownerPid && playerRelation(g, p.id, to.ownerPid); const factionAlly = to.ownerFaction && g.factions[to.ownerFaction] && g.factions[to.ownerFaction].stance >= 4; if ((!rel || rel.status !== 'allied') && !factionAlly) throw Error('Trade is only permitted between your own cities or allied civilizations.'); }
    if (from.ownerPid !== p.id) throw Error('You must start a trade route from one of your own cities.');
    if (g.tradeRoutes.some(r => (r.a === from.id && r.b === to.id) || (r.a === to.id && r.b === from.id))) throw Error('Those colonies already have a trade route.');
    f.ap--; g.tradeRoutes.push({ id: nid(g, 'r'), a: from.id, b: to.id, ownerPid: p.id, merchant: p.name });
    gainXp(g, p, 20); log(g, `${p.name} opens a trade lane between ${from.name} and ${to.name}.`, 'econ');
    fx(g, 'tradeRoute', { from: { q: from.q, r: from.r }, to: { q: to.q, r: to.r }, color: p.color });
    beat(g, 'trade', `${from.name} and ${to.name} are joined by a new trade lane.`, 5); return {};
  }
  if (type === 'buildShip') {
    needAp(1); const design = SHIP_DESIGNS[a.design], home = g.colonies.find(c => c.q === f.q && c.r === f.r);
    if (!design) throw Error('Unknown ship design.'); if (!home || !home.buildings.includes('shipyard')) throw Error('Ships can only be commissioned at a Shipyard you control.');
    if (design.tech && !hasTech(g, design.tech, p.id)) throw Error(`Requires ${TECHS[design.tech].name}.`);
    pay(g, design.cost); const spawn=findOpenUnitHex(g, home, 3); const ship = { id: nid(g, 'f'), owner: 'terran', playerId: p.id, name: `${p.name} ${design.name}`, cls: p.class, design: a.design, type: design.name, cargoCapacity:design.cargoCapacity||0, cargo:[], q: spawn.q, r: spawn.r, hp: design.hp, maxHp: design.hp, shield: design.shield, maxShield: design.shield, atk: design.atk, move: design.move, vision: design.vision, range: design.range, mp: 0, ap: 0, fort: 0, cloak: 0, ev: 1 };
    refreshFleet(g, ship); ship.hp = ship.maxHp; ship.shield = ship.maxShield; g.fleets.push(ship); f.ap--; log(g, `${p.name} commissions a ${design.name} at ${home.name}.`, 'sys'); fx(g, 'spawn', { q: ship.q, r: ship.r, owner: 'terran', color: p.color, id: ship.id }); p.activeFleetId = ship.id; return;
  }
  if (type === 'recruitArmy') {
    needAp(1); const unit = GROUND_UNITS[a.unit], home = g.colonies.find(c => c.q === f.q && c.r === f.r);
    if (!unit || unit.hero) throw Error('Unknown ground unit.'); if (!home || !home.buildings.includes('barracks')) throw Error('Ground forces must be recruited at a Planetary Barracks.');
    if (unit.tech && !hasTech(g, unit.tech, p.id)) throw Error(`Requires ${TECHS[unit.tech].name}.`); if(unit.species && unit.species!==(p.civ?.profile?.species||'Human')) throw Error(`This unit is exclusive to ${unit.species} civilizations.`);
    pay(g, unit.cost); const spawn=findOpenUnitHex(g, home, 3); const force = { id: nid(g, 'f'), owner: 'terran', playerId: p.id, name: `${p.name} ${unit.name}`, cls: p.class, unitDesign: a.unit, domain: 'ground', type: unit.name, q: spawn.q, r: spawn.r, hp: unit.hp, maxHp: unit.hp, shield: unit.shield, maxShield: unit.shield, atk: unit.atk, move: unit.move, vision: unit.vision, range: unit.range, mp: 0, ap: 0, fort: 0, cloak: 0, ev: 1 };
    refreshFleet(g, force); force.hp = force.maxHp; force.shield = force.maxShield; g.fleets.push(force); f.ap--; log(g, `${p.name} recruits ${unit.name} at ${home.name}.`, 'sys'); fx(g, 'spawn', { q: force.q, r: force.r, owner: 'terran', color: p.color, id: force.id }); p.activeFleetId = force.id; return;
  }
  if (type === 'refit') {
    needAp(1); const m = REFIT[a.m]; if (!m) throw Error('Unknown module.'); if (!colony || !colony.buildings.includes('shipyard')) throw Error('Refits need a colony with a Shipyard.');
    const lvl = p.mods[a.m] || 0; if (lvl >= m.max) throw Error('That module is fully upgraded.'); const k = 1 + lvl * .5;
    pay(g, { alloys: Math.round(m.alloys * k), crystals: Math.round(m.crystals * k), credits: Math.round(m.credits * k) }); f.ap--;
    const ownedShips = g.fleets.filter(x => x.playerId === p.id), before = new Map(ownedShips.map(x => [x.id, { hp: x.maxHp, shield: x.maxShield }])); p.mods[a.m] = lvl + 1; ownedShips.forEach(x => { refreshFleet(g, x); const old = before.get(x.id); x.hp += x.maxHp - old.hp; x.shield += x.maxShield - old.shield; }); f.mp = Math.max(f.mp, f.mp);
    log(g, `${p.name} refits: ${m.name} level ${lvl + 1}.`, 'econ'); fx(g, 'refit', { q: f.q, r: f.r, color: p.color }); gainXp(g, p, 15); return {};
  }
  if (type === 'equipRelic') {
    needAp(1); if (!colony || colony.ownerPid !== p.id) throw Error('Install relics from one of your own colonies.');
    const itemIndex = (p.loot || []).findIndex(x => x.uid === String(a.uid || '')), item = p.loot[itemIndex], def = item && RELICS[item.id];
    const targetType = a.target === 'colony' ? 'colony' : 'ship';
    if (!def || def.slot !== targetType) throw Error('That relic does not fit this equipment slot.');
    const target = targetType === 'colony' ? colony : g.fleets.find(x => x.id === f.id && x.playerId === p.id && x.owner === 'terran');
    if (targetType === 'ship' && !colony.buildings.includes('shipyard')) throw Error('Ship relics require a Shipyard.');
    if (targetType === 'colony' && !colony.buildings.includes('lab')) throw Error('Settlement relics require a Research Lab.');
    const list = target.relics || []; if (list.length >= 2) throw Error('This target has no open relic slots.');
    const oldHp = target.maxHp, oldShield = target.maxShield; target.relics = list.concat(item.id); p.loot.splice(itemIndex, 1); f.ap--;
    if (targetType === 'ship') { refreshFleet(g, target); target.hp = Math.min(target.maxHp, target.hp + target.maxHp - oldHp); target.shield = Math.min(target.maxShield, target.shield + target.maxShield - oldShield); }
    else { target.maxHp = colonyMaxHp(g, target); target.hp = Math.min(target.maxHp, target.hp + target.maxHp - oldHp); }
    log(g, `${p.name} installs ${def.name} on ${target.name || targetType}.`, 'sys'); fx(g, 'banner', { text: 'RELIC INSTALLED', sub: `${def.name} · ${target.name || targetType}`, color: def.color, small: true }); return {};
  }
  if (type === 'craftRelic') {
    needAp(1); if (p.class !== 'Builder') throw Error('Only a Builder can forge relic equipment.');
    if (!colony || colony.ownerPid !== p.id || !colony.buildings.includes('lab')) throw Error('Forge relics at your own Research Lab.');
    if (!hasTech(g, 'sing', p.id)) throw Error('Requires Singularity Cannons research.');
    if (countRelic(p, 'singularity_shard') < 2) throw Error('Requires two Singularity Shards.');
    pay(g, { credits: 180, alloys: 140, crystals: 100 }); consumeRelic(p, 'singularity_shard', 2); f.ap--;
    giveRelic(g, p, 'blackhole_shield', f.q, f.r, true); return {};
  }
  if (type === 'createHero') {
    needAp(1); if (!colony || colony.ownerPid !== p.id || !colony.buildings.includes('barracks')) throw Error('Awaken a hero at your own Planetary Barracks.');
    if (!countRelic(p, 'void_echo')) throw Error('A Void Echo is needed to create a hero.');
    if (p.heroCreated || g.fleets.some(x => x.owner === 'terran' && x.playerId === p.id && x.unitDesign === 'hero')) throw Error('You have already created your Voidbound Hero.');
    pay(g, { credits: 100, alloys: 100, crystals: 40 }); consumeRelic(p, 'void_echo'); f.ap--;
    const unit = GROUND_UNITS.hero, heroName = String(a.name || '').trim().slice(0, 22) || `${p.name}'s Voidbound`;
    const hero = { id: nid(g, 'f'), owner: 'terran', playerId: p.id, name: heroName, cls: p.class, unitDesign: 'hero', domain: 'ground', type: unit.name, title: 'VOIDBOUND CHAMPION', q: colony.q, r: colony.r, hp: unit.hp, maxHp: unit.hp, shield: unit.shield || 0, maxShield: unit.shield || 0, atk: unit.atk, move: unit.move, vision: unit.vision, range: unit.range, mp: 0, ap: 0, fort: 0, cloak: 0, ev: 2, relics: [] };
    refreshFleet(g, hero); hero.hp = hero.maxHp; hero.shield = hero.maxShield; g.fleets.push(hero); p.heroCreated = true; explore(g, hero.q, hero.r, hero.vision, p.id); computeVisible(g);
    log(g, `${p.name} awakens ${heroName}, a Voidbound Champion!`, 'sys'); fx(g, 'spawn', { q: hero.q, r: hero.r, owner: 'terran', color: p.color, id: hero.id }); fx(g, 'banner', { text: 'A HERO AWAKENS', sub: `${heroName} · VOIDBOUND CHAMPION`, color: '#ff647f' }); beat(g, 'hero', `${heroName} rises from the Void Echo, bound to the Concord.`, 8); return {};
  }
  if (type === 'investigate') {
    needAp(1); if (!tile || (!tile.a && tile.t !== 'beacon' && !(tile.mystery&&!tile.mystery.completed))) throw Error('Nothing to investigate here.'); if(tile.mystery&&(tile.mystery.stage||0)>=1&&!hasTech(g,'archaeology',p.id))throw Error('Requires Precursor Archaeology to continue this mystery.');
    f.ap--; return investigate(g, p, f, tile);
  }
  if (type === 'repair') {
    needAp(1); f.ap--; const own = tile && tile.own === 'terran';
    const hp = own ? 14 : 5, sh = own ? 10 : 4; f.hp = Math.min(f.maxHp, f.hp + hp); f.shield = Math.min(f.maxShield, f.shield + sh); f.fort = 1;
    log(g, `${p.name} fortifies and repairs (+${hp} hull${own ? ', friendly space' : ''}).`, 'econ'); fx(g, 'heal', { q: f.q, r: f.r, amount: hp }); return;
  }
  if (type === 'ability') return useAbility(g, p, f, a);
  if (type === 'diplomacy') {
    needAp(1); const F = g.factions[a.faction], def = FACTIONS[a.faction];
    if (!F || def.hidden) throw Error('Unknown power.'); if (!F.met) throw Error('You have not made contact with them yet. Explore toward them.');
    if (def.locked) throw Error(`${F.name} does not negotiate. There is only the song.`);
    if (F.stance >= 4) throw Error('They are already your ally.');
    const cost = 10 + F.stance * 6; if((p.civ.diplomacyAP||0)<1)throw Error('Need 1 Diplomatic Action Point. Build an Embassy, Consulate or Diplomatic Quarter.'); if (E.influence < cost) throw Error(`Need ${cost} influence.`);
    f.ap--; p.civ.diplomacyAP--; const need = a.faction === 'syndicate' ? 11 : 9, r = rollN(20), tot = r + p.stats.cha + Math.min(4, g.colonies.length);
    E.influence -= cost;
    if (tot >= need) { F.stance++; log(g, `${p.name} negotiates with ${F.name} (rolled ${r}+${tot - r}): relations improve to ${STANCE[F.stance].toUpperCase()}.`, 'diplo'); fx(g, 'diplo', { faction: a.faction, up: true, stance: STANCE[F.stance] }); beat(g, 'diplo', `${p.name} wins a little trust: ${F.name} now regards the Concord as ${STANCE[F.stance]}.`, 4); if (F.stance >= 4) award(g, 'peacemaker', p); comms(g, a.faction, F.stance >= 3 ? 'Perhaps we have underestimated one another.' : 'Your terms are… acceptable. For now.'); gainXp(g, p, 30); p.diploUps++; }
    else { E.influence += 3; log(g, `${p.name}'s talks with ${F.name} stall (rolled ${r}+${tot - r}, needed ${need}).`, 'diplo'); fx(g, 'diplo', { faction: a.faction, up: false }); }
    return;
  }
  if (type === 'contribute') throw Error('Research is generated by research buildings and discoveries, not by unit actions.');
  throw Error('Unknown action.');
}

function doAttack(g, p, f, tgt, o) {
  const isStrong = !!tgt.faction, name = tgt.name;
  const r = strike(g, f, tgt, o); if (r.hit && p) { p.dmg += r.dmg; p.t.dmg += r.dmg; }
  fx(g, 'attack', { from: { q: f.q, r: f.r }, to: { q: tgt.q, r: tgt.r }, dmg: r.dmg, hit: r.hit, crit: r.crit, owner: 'terran', color: p.color, kind: o.kind || (f.domain === 'ground' ? 'cannon' : 'laser'), target: tgt.id, attackStrength: r.preview?.attackStrength, defenseStrength: r.preview?.defenseStrength });
  log(g, `${f.name} (${Combat.unitClass(f)} ${r.preview?.attackStrength}) ${r.hit ? (r.crit ? 'CRITS' : 'hits') : 'misses'} ${name} (defense ${r.preview?.defenseStrength})${r.hit ? ' for ' + r.dmg : ''}.`, 'combat');
  if (tgt.hp <= 0) { Combat.gainCombatXp(f, 6); if(f.commander){f.commander.commendations=f.commander.commendations||[];f.commander.commendations.push({turn:g.turn,title:isStrong?'Station Breaker':'Combat Victory'});f.commander.legend=(f.commander.legend||0)+5;if(tgt.name){f.commander.rivalries=f.commander.rivalries||[];if(!f.commander.rivalries.some(r=>r.name===tgt.name))f.commander.rivalries.push({name:tgt.name,turn:g.turn});f.commander.rivalries=f.commander.rivalries.slice(-4);}} if (isStrong) killStronghold(g, tgt, p); else killEnemy(g, tgt, p); return { story: `${p.name} destroys ${name}.` }; }
  if (!o.noCounter) {
    const back = counterAttack(g, tgt, f);
    if (back && f.hp <= 0) downFleet(g, f);
  }
}

function useAbility(g, p, f, a) {
  const ab = CLASSES[p.class].ability; if (f.ap < 1) throw Error('No action points remaining.'); if (p.energy < ab.cost) throw Error(`Need ${ab.cost} energy (have ${p.energy}).`);
  const vis = visSet(g);
  const findTarget = rng => {
    const t = a.kind === 'stronghold' ? g.strongholds.find(s => s.id === a.id) : g.fleets.find(x => x.id === a.id && x.owner !== 'terran' && x.hp > 0);
    if (!t) throw Error('Select a hostile target first.');
    if (!isHostile(g, t.owner || t.faction)) throw Error('That power is not at war with you.');
    if (!vis.has(key(t.q, t.r))) throw Error('Target is in the fog.');
    if (dist(f, t) > rng) throw Error(`Target must be within ${rng} hex${rng > 1 ? 'es' : ''}.`); return t;
  };
  let res;
  if (ab.id === 'broadside') { const t = findTarget(f.range); p.energy -= ab.cost; f.ap--; res = doAttack(g, p, f, t, { mult: 2, acc: 4, kind: 'cannon' }); }
  else if (ab.id === 'overload') { const t = findTarget(2); p.energy -= ab.cost; f.ap--; res = doAttack(g, p, f, t, { pierce: 1, flat: 6, kind: 'arc', noCounter: dist(f, t) > (t.range || 1) }); }
  else if (ab.id === 'rift') { const t = findTarget(3); p.energy -= ab.cost; f.ap--; t.stun = 1; applyDamage(t, 8, 1); fx(g, 'attack', { from: { q: f.q, r: f.r }, to: { q: t.q, r: t.r }, dmg: 8, hit: true, owner: 'terran', color: p.color, kind: 'psi', target: t.id }); log(g, `${p.name} tears ${t.name}'s mind: stunned, 8 damage.`, 'combat'); if (t.hp <= 0) { if (t.faction) killStronghold(g, t, p); else killEnemy(g, t, p); } }
  else if (ab.id === 'cloak') { p.energy -= ab.cost; f.ap--; f.cloak = 1; f.shield = Math.min(f.maxShield, f.shield + 6); fx(g, 'cloak', { q: f.q, r: f.r, color: p.color }); log(g, `${p.name} slips into phase cloak.`, 'combat'); }
  else if (ab.id === 'repair') { p.energy -= ab.cost; f.ap--; let n = 0; g.fleets.filter(x => x.owner === 'terran' && x.hp > 0 && dist(x, f) <= 2).forEach(x => { x.hp = Math.min(x.maxHp, x.hp + 14); n++; }); g.colonies.filter(c => dist(c, f) <= 2).forEach(c => { c.hp = Math.min(c.maxHp, c.hp + 15); }); fx(g, 'heal', { q: f.q, r: f.r, amount: 14, wave: true }); log(g, `${p.name}'s repair wave mends ${n} fleet(s).`, 'combat'); }
  else if (ab.id === 'deepscan') { p.energy -= ab.cost; f.ap--; const n = explore(g, f.q, f.r, 6, p.id); fx(g, 'scan', { q: f.q, r: f.r, radius: 6, color: p.color, big: true }); computeVisible(g); log(g, `${p.name}'s deep scan charts ${n} hexes. Research is awarded only when a discovery is recovered.`, 'event'); }
  return res;
}

function triggerSpecialTile(g,p,f,tile) {
  const s=tile.special; if(!s||s.discovered)return; s.discovered=true; if(g.galaxy?.endgame?.unlocked){g.galaxy.endgame.progress=g.galaxy.endgame.progress||{};g.galaxy.endgame.progress[p.id]=(g.galaxy.endgame.progress[p.id]||0)+1;} const R=p.civ.resources, name=tile.sys?.n||`${tile.q},${tile.r}`; let msg='';
  const rewards={unique_discovery:()=>{const id=s.uniqueId,entry=g.galaxy?.uniqueRegistry?.[id];if(!entry||entry.status!=='undiscovered'){msg='The unique discovery has already been claimed elsewhere';return;}entry.status='discovered';entry.owner=p.id;entry.discoveredTurn=g.turn;entry.history=(entry.history||[]).concat([{turn:g.turn,action:'recovered',owner:p.id}]);const def=(g.galaxy.discoveryCatalog||[]).find(x=>x.id===id)||entry;if(def.category==='unique_hero'){const hero=Object.assign({},f,{id:nid(g,'hero'),name:def.name,type:'Unique Hero Vessel',hp:Math.max(80,f.maxHp),maxHp:Math.max(80,f.maxHp),atk:(f.atk||8)+3,mp:0,ap:0,commander:{level:3,xp:0,points:1,skills:{},personality:'Independent',specialization:'Legendary Hero',scars:[],commendations:[{turn:g.turn,title:'Recovered from the Unknown'}],rivalries:[],legend:25,title:'Unique Hero'}});g.fleets.push(hero);msg=`Unique hero ${def.name} joins your civilization`; }else if(def.category==='unique_unit'){const unit={id:nid(g,'unique'),owner:'terran',playerId:p.id,name:def.name,type:def.name,domain:id==='last_sentinel'?'ground':'space',q:f.q,r:f.r,hp:150,maxHp:150,shield:45,maxShield:45,atk:22,move:3,vision:4,range:2,mp:0,ap:0,fort:0,cloak:0,ev:2,uniqueId:id};g.fleets.push(unit);msg=`Unique unit ${def.name} recovered; only one exists in this campaign`; }else{R.crystals+=45;R.credits+=100;addResearch(g,75,p.id);msg=`Unique ${def.category.replaceAll('_',' ')} ${def.name} recovered; +45 crystals, +100 credits, +75 research`;}} ,wormhole:()=>{const pair=Object.values(g.tiles).find(x=>x!==tile&&x.special?.kind==='wormhole');if(pair){const from={q:f.q,r:f.r};f.q=pair.q;f.r=pair.r;explore(g,f.q,f.r,f.vision+2);fx(g,'wormhole',{from,to:{q:f.q,r:f.r},color:p.color});f._wormholeTransit=true;pair.special.discovered=true;msg='A paired wormhole transports the fleet across the galaxy';}else msg='A dormant wormhole signature is recorded';},ancient_knowledge:()=>{addResearch(g,45,p.id);msg='+45 research';},quantum_spring:()=>{f.perkMove=(f.perkMove||0)+1;f.move+=1;msg='This unit gains +1 permanent movement';},exotic_matter:()=>{R.crystals+=18;R.alloys+=20;msg='+18 crystals and +20 alloys';},gravity_well:()=>{f.mp=Math.min(f.move+2,f.mp+2);msg='+2 movement points this cycle';},precursor_beacon:()=>{explore(g,f.q,f.r,5);addResearch(g,20,p.id);msg='Nearby space charted and +20 research';},temporal_rift:()=>{if(Math.random()<.5){addResearch(g,60,p.id);msg='+60 research';}else{applyDamage(f,10);msg='Temporal shear causes 10 damage';}},nanite_cloud:()=>{f.hp=Math.min(f.maxHp,f.hp+30);f.shield=Math.min(f.maxShield,f.shield+20);msg='Fleet repaired';},energy_nexus:()=>{R.credits+=45;R.influence+=5;msg='+45 credits and +5 influence';},forgotten_arsenal:()=>{p.unlocks=p.unlocks||[];if(!p.unlocks.includes('ancient_interceptor'))p.unlocks.push('ancient_interceptor');R.alloys+=25;msg='Precursor Interceptor blueprint recovered';},bio_sanctuary:()=>{R.food+=45;msg='+45 food';},lost_colony:()=>{p.civ.resources.influence+=12;addResearch(g,25,p.id);msg='Survivor archives grant +12 influence and +25 research';},dark_matter:()=>{R.crystals+=35;R.credits+=20;msg='+35 crystals and +20 credits';}};
  (rewards[s.kind]||rewards.ancient_knowledge)(); g.discoveries.push({turn:g.turn,pid:p.id,name,kind:s.kind,q:tile.q,r:tile.r,result:msg}); g.galacticHistory.unshift({turn:g.turn,text:`${p.name} discovers ${s.kind.replaceAll('_',' ')} at ${name}.`}); g.galacticHistory=g.galacticHistory.slice(0,40); log(g,`GALACTIC DISCOVERY: ${name} — ${s.kind.replaceAll('_',' ')}. ${msg}.`,'event'); fx(g,'discovery',{q:tile.q,r:tile.r,name:s.kind.replaceAll('_',' '),color:p.color}); beat(g,'discovery',`${p.name} crosses an unknown phenomenon: ${s.kind.replaceAll('_',' ')}. ${msg}.`,6);
  if(tile.mystery){const m=g.mysteries.find(x=>x.id===tile.mystery.id);if(m){m.discovered=true;m.stage=1;tile.mystery.stage=1;m.steps.push({turn:g.turn,text:'The first signal has been located.'});log(g,`MYSTERY OPENED: ${m.name}. A new expedition trail begins.`,'event');}}
}

const ANOM = {
  cache:   { win: 'Precursor cache: +25 crystals, +30 alloys', lose: 'Booby-trapped vault: ion discharge' },
  core:    { win: 'Ancient data core: +40 research', lose: 'Corrupted core lashes out' },
  wreck:   { win: 'Derelict fleet remnants: full repairs, +80 credits', lose: 'Wreck hides an ambush' },
  nursery: { win: 'Stellar nursery: +40 food, +6 influence', lose: 'Radiation bloom scorches your hull' },
  depot:   { win: 'Abandoned arms depot: +60 XP and +20 alloys', lose: 'Depot defenses wake up' }
};
function investigate(g, p, f, tile) {
  const E = p.civ ? p.civ.resources : g.empire, beacon = tile.t === 'beacon', firstAnomaly=!!tile.a, stat = beacon ? p.stats.int : p.stats.per;
  const n = rollN(20), tot = n + stat + (hasTech(g, 'carto', p.id) ? 1 : 0) + (hasTech(g,'archaeology',p.id)&&tile.mystery?2:0), dc = beacon ? 12 : 11;
  const crit = n === 20, fumble = n === 1, ok = crit || (!fumble && tot >= dc), m = crit ? 2 : 1;
  const head = `${p.name} rolls ${n}+${stat} vs DC ${dc}${crit ? ' — CRITICAL' : fumble ? ' — FUMBLE' : ''}.`;
  fx(g, 'investigate', { q: f.q, r: f.r, ok, roll: n, total: tot, dc, color: p.color });
  if (beacon) {
    g.beacon.studied++;
    if (ok) { const rp = (g.beacon.studied === 1 ? 60 : 25) * m; addResearch(g, rp, p.id); gainXp(g, p, 40 * m); log(g, `${head} The wreck yields its secrets: +${rp} research. Its signal is not a cry for help — it is a lure.`, 'event'); beat(g, 'beacon', 'Fragments of the derelict’s log resolve at last: it was never a cry for help. It was a cage, and the beacon is a countdown to something vast.', 7); return {}; }
    const dmg = 10; applyDamage(f, dmg); log(g, `${head} The wreck discharges: ${dmg} damage.`, 'event'); if (f.hp <= 0) downFleet(g, f); return;
  }
  const kind = tile.ak || 'cache';
  if(firstAnomaly){delete tile.a;delete tile.ak;}
  if(tile.mystery&&ok){
    const mystery=g.mysteries.find(x=>x.id===tile.mystery.id);
    if(mystery){mystery.stage=Math.min(4,(mystery.stage||0)+1);const story=[`A fragmented archive identifies ${mystery.name} as a vanished civilization.`,`A star chart points to a hidden precursor installation linked to ${mystery.name}.`,`The installation reveals that ${mystery.name} was fleeing something beyond the Reach.`,`The final record identifies the signal source and closes the ${mystery.name} mystery.`];mystery.steps.push({turn:g.turn,text:story[mystery.stage-1]||'A final fragment is recovered.'});
      if(mystery.stage>=4){mystery.completed=true;E.crystals+=35;addResearch(g,90,p.id);log(g,`MYSTERY SOLVED: ${mystery.name}. The ancient record changes the course of galactic history.`,'sys');fx(g,'discovery',{q:tile.q,r:tile.r,name:mystery.name+' SOLVED',color:p.color});beat(g,'discovery',`The ${mystery.name} mystery is solved. The galaxy's ancient history is no longer a mystery.`,8);}
      else {log(g,`The mystery deepens: ${mystery.name} · stage ${mystery.stage}/4. ${story[mystery.stage-1]}`,'event');fx(g,'discovery',{q:tile.q,r:tile.r,name:`${mystery.name} · CLUE ${mystery.stage}`,color:p.color});}
    }
  }
  if(!ok){
    if(firstAnomaly&&kind==='wreck'){const fid=g.factions.syndicate.stance===0?'syndicate':'choir',spot=SF.ring(f.q,f.r,1).find(t=>(t.q!==f.q||t.r!==f.r)&&!g.fleets.some(x=>x.hp>0&&x.q===t.q&&x.r===t.r)&&g.tiles[key(t.q,t.r)].t!=='hole'&&(!g.tiles[key(t.q,t.r)].own||!String(g.tiles[key(t.q,t.r)].own).startsWith('player:')));if(spot){const e=makeUnit(g,fid,fid==='choir'?'drone':'raider',spot.q,spot.r);g.fleets.push(e);fx(g,'spawn',{q:e.q,r:e.r,owner:fid});}}
    else {applyDamage(f,12);if(f.hp<=0)downFleet(g,f);}
    log(g,`${head} ${ANOM[kind].lose}.`,'event');beat(g,'anomaly',`${p.name} disturbs something that should have stayed buried: ${ANOM[kind].lose.toLowerCase()}.`,3);return {};
  }
  if(firstAnomaly){
    if(kind==='cache'){E.crystals+=25*m;E.alloys+=30*m;}else if(kind==='core')addResearch(g,40*m,p.id);else if(kind==='wreck'){f.hp=f.maxHp;f.shield=f.maxShield;E.credits+=80*m;}else if(kind==='nursery'){E.food+=40*m;E.influence+=6*m;}else{gainXp(g,p,60*m);E.alloys+=20*m;}
    gainXp(g,p,20);log(g,`${head} ${ANOM[kind].win}${crit?' (doubled!)':''}.`,'event');beat(g,'anomaly',`${p.name} unearths a secret in the dark: ${ANOM[kind].win.split(':')[0].toLowerCase()}.`,4);award(g,'explorer',p);p.anoms++;if(Math.random() < (crit ? .65 : .3))dropRelic(g,p,f.q,f.r,crit);
  }
  return {};
}

/* ───────────────────────────── PUBLIC STATE ───────────────────────────── */
function surgePublic(g) {
  const s = g.surge; if (!s) return null;
  return { id: s.id, kind: s.kind, variant: s.variant, title: s.title, desc: s.desc, startAt: s.startAt, endAt: s.endAt, need: s.need, progress: Math.min(s.need, Math.round(s.progress)), per: s.per, beats: s.beats, challenge:s.challenge?{prompt:s.challenge.prompt,choices:s.challenge.choices,step:s.challenge.step,length:s.challenge.length,next:s.challenge.next,errors:s.challenge.errors,last:s.challenge.last,complete:s.challenge.complete}:null, status: s.status, result: s.result || null, holders: s.holders ? s.holders.size : 0, holdNeed: s.holdNeed };
}
function councilPublic(g) {
  const c = g.council; if (!c) return null;
  const tally = {}; c.options.forEach(o => { tally[o.id] = []; }); for (const pid in c.votes) if (tally[c.votes[pid]]) tally[c.votes[pid]].push(pid);
  return { id: c.id, title: c.title, text: c.text, turn: c.turn, options: c.options.map(o => ({ id: o.id, label: o.label, desc: o.desc, voters: tally[o.id] })) };
}
function civilizationEra(g, pid) {
  const p = g.players.find(x => x.id === pid); if (!p) return { id: 'frontier', name: 'Frontier Age', index: 0, next: 'Industrial Age', progress: 0, requirements: CIV_AGES[1] };
  const cities = g.colonies.filter(c => c.ownerPid === pid), pop = cities.reduce((n, c) => n + (c.pop || 1), 0), territory = Object.values(g.tiles).filter(t => t.own === `player:${pid}`).length, techs = (p.techs || []).length;
  let index = 0; for (let i = 1; i < CIV_AGES.length; i++) { const r = CIV_AGES[i]; if (techs >= r.techs && cities.length >= r.cities && pop >= r.pop && territory >= r.territory) index = i; else break; }
  const current = CIV_AGES[index], next = CIV_AGES[index + 1] || null;
  const progress = next ? Math.round((Math.min(techs / next.techs, cities.length / next.cities, pop / next.pop, territory / next.territory)) * 100) : 100;
  return { id: current.id, name: current.name, index, next: next && next.name, progress, requirements: next };
}
function civilizationScore(g, pid) { const cities=g.colonies.filter(c=>c.ownerPid===pid), p=g.players.find(x=>x.id===pid), borders=Object.values(g.tiles).filter(t=>t.own===`player:${pid}`).length, pop=cities.reduce((n,c)=>n+(c.pop||1),0), districts=cities.reduce((n,c)=>n+(c.buildings||[]).length,0), era=civilizationEra(g,pid).index, resources=p&&p.civ&&p.civ.resources||{}; return cities.reduce((n,c)=>n+(c.pop||1)*12+(c.buildings||[]).length*18+(c.capital?65:0)+(c.specialty&&c.specialty!=='balanced'?12:0),0)+(p?.techs||[]).length*30+(g.fleets.filter(f=>f.owner==='terran'&&f.playerId===pid).length*12)+borders*3+pop*4+districts*5+era*100+Math.floor((resources.credits||0)/80)+Math.floor((resources.alloys||0)/50)+Math.floor((resources.crystals||0)/35); }

function publicState(g, extra = {}) {
  // 12.14.0: rank once per snapshot so pacing views for every captain share one scoring pass.
  const paceX = { techCount: Object.keys(TECHS).length, ranked: g.players.map(q => ({ id: q.id, name: q.name, color: q.color, score: Math.floor(civilizationScore(g, q.id)) })).sort((a, b) => b.score - a.score) };
  paceX.score = (gg, pid) => { const r = paceX.ranked.find(x => x.id === pid); return r ? r.score : 0; };
  const vis = visSet(g), tiles = {};
  for (const k in g.explored) {
    const t = g.tiles[k]; if (!t) continue;
    const o = { t: t.t }; if (t.gal != null) o.gal = t.gal; if (t.deepVoid) o.deepVoid = true; if (t.shoal != null) o.shoal = t.shoal; if (t.rim) o.rim = true; if(t.region)o.region=t.region; if (t.sys) o.s = t.sys; if (t.own) o.o = t.own; if (t.a) o.a = t.ak || 1; if (t.rich !== undefined) o.r = t.rich; if (t.res) { o.res = t.res; o.resStock = t.resStock ?? 36; } if(t.buildable===false)o.buildable=false; if(t.rushUntil>=g.turn)o.rush=true; if(t.refugee)o.refugee=true; if (t.hazard) o.h = t.hazard; if(t.mine)o.mine={...t.mine}; if(t.defense)o.defense={...t.defense}; if(t.structure)o.structure={...t.structure}; if(t.cityBuilding){o.cityBuilding={...t.cityBuilding};const _tc=g.colonies.find(c=>c.id===t.cityBuilding.cityId);const _ts=_tc&&( _tc.buildingSites||[]).find(x=>x.id===t.cityBuilding.buildingId);const _tr=_ts&&Combat.ensureTurret(_ts,_ts.level);if(_tr)o.cityBuilding.turret={..._tr,site:undefined,targeting:_tc.turretTargeting||'weakest'};} if(t.infrastructure)o.infrastructure={...t.infrastructure}; if(t.special&&(t.special.discovered||g.players.some(p=>hasTech(g,'gravmap',p.id)&&vis.has(k))))o.special={kind:t.special.kind,discovered:!!t.special.discovered,detected:!t.special.discovered}; if(t.mystery?.stage>0)o.mystery={...t.mystery}; if(t.bloomed)o.bloomed=true; if(t.slag)o.slag=true; if(t.mycelial)o.mycelial=true; if(t.newWorldMystery)o.newWorldMystery=t.newWorldMystery; tiles[k] = o;
  }
  /* 12.38.0 server-computed combat previews: the phone shows exactly
     the strength/odds the server will resolve with. */
  const combatPreviews = [];
  for (const att of g.fleets.filter(f => f.owner === 'terran' && f.hp > 0 && !f.embarkedOn && (f.atk || 0) > 0)) {
    const owner = g.players.find(x => x.id === att.playerId);
    const agi = owner ? owner.stats.agi : 0;
    const push = (tgt, kind) => { if (combatPreviews.length < 240 && dist(att, tgt) <= (att.range || 1) && vis.has(key(tgt.q, tgt.r))) combatPreviews.push(Combat.combatPreview(g, att, tgt, kind, { agi })); };
    for (const foe of g.fleets) {
      if (foe.hp <= 0 || foe.embarkedOn || foe.noncombatant) continue;
      const hostileFoe = foe.owner !== 'terran' ? isHostile(g, foe.owner) : (foe.playerId !== att.playerId && playerRelation(g, att.playerId, foe.playerId).status === 'war');
      if (hostileFoe) push(foe, 'fleet');
    }
    for (const sh of g.strongholds) if (isHostile(g, sh.faction)) push(sh, 'stronghold');
    for (const c of g.colonies) {
      const hostileCity = c.ownerPid ? (c.ownerPid !== att.playerId && playerRelation(g, att.playerId, c.ownerPid).status === 'war') : isHostile(g, c.ownerFaction);
      if (!hostileCity) continue;
      push(c, 'colony');
      for (const t of Combat.colonyTurrets(g, c)) if (t.hp > 0) push({ ...t, name: `${c.name}'s ${t.label}`, shield: 0 }, 'turret');
    }
  }
  const inc = g.empire.income || {};
  const totals = { ...g.empire }; if(g.players.length){ for(const k of ['credits','alloys','crystals','food','influence']) totals[k]=g.players.reduce((n,p)=>n+((p.civ&&p.civ.resources&&p.civ.resources[k])||0),0); totals.research=g.players.reduce((n,p)=>n+(p.research||0),0); }
  return {
    v: 2, W: SF.W, H: SF.H, name: g.name, turn: g.turn, phase: g.phase, victory: g.victory, paused: g.paused, resolving: g.resolving, rts: { enabled: false, elapsed: 0, speed: 1, mode: 'turn-based' }, diff: g.diff,
    scene: g.scene, story: g.story, objective: g.objective, headline: g.headline,
    doom: { turn: g.doom.turn, left: Math.max(0, g.doom.turn - g.turn), spawned: g.doom.spawned, defeated: g.doom.defeated },
    empire: { ...totals, income: inc }, techs: Object.fromEntries(Object.entries(TECHS).map(([id, t]) => [id, { ...t, cost: techCost(g, id), desc: t.final ? t.desc.replace('9', String(finalReq(g))) : t.desc, owned: hasTech(g,id) || g.players.some(p=>hasTech(g,id,p.id)), available: techAvailable(g,id) || g.players.some(p=>techAvailable(g,id,p.id)) }])),
    builds: BUILD, buildingRules: BUILDING_RULES, turretDefs: Combat.TURRETS, promotionDefs: Combat.PROMOTIONS, targetingModes: Combat.TARGETING_MODES, combatPreviews, unitRoster: Object.fromEntries(Object.entries(UNIT_PRODUCTION).filter(([id])=>id!=='miner')), commanderSkills: COMMANDER_SKILLS, beacons: (g.beacons||[]).map(b=>({...b,connected:g.colonies.some(c=>c.ownerPid===b.ownerPid&&dist(c,b)<=4)||(g.beacons||[]).some(x=>x!==b&&x.ownerPid===b.ownerPid&&dist(x,b)<=6)})), citySpecialties: CITY_SPECIALTIES, civEdicts: CIV_EDICTS, wonderDefs: WONDERS, refits: REFIT, shipDesigns: SHIP_DESIGNS, groundUnits: GROUND_UNITS, wonders: g.wonders, ach: g.ach, achDefs: ACH, kinds: Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v.name])),
    classes: Object.fromEntries(Object.entries(CLASSES).map(([k, v]) => [k, { role: v.role, ship: v.ship, ability: v.ability, hp: v.hp, shield: v.shield, atk: v.atk, move: v.move }])),
    factions: Object.values(g.factions).filter(f => !FACTIONS[f.id].hidden && (!FACTIONS[f.id].gal || f.met)).map(f => { /* 12.35.0: New World powers hidden until contact */
      const fl = g.fleets.filter(x => x.owner === f.id && x.hp > 0).length, bs = g.strongholds.filter(s => s.faction === f.id).length;
      return { id: f.id, name: f.name, color: f.color, stance: STANCE[f.stance], stanceIdx: f.stance, met: f.met, doctrine: f.met ? f.doctrine : '?', say: f.say, power: f.met ? fl * 2 + bs * 3 : null, locked: !!FACTIONS[f.id].locked, tag: FACTIONS[f.id].tag, glyph: FACTIONS[f.id].glyph, bases: f.met ? bs : null };
    }),
    relicDefs: RELICS,
    rivals: ['choir','syndicate','helix'].map(fid=>{const cities=g.colonies.filter(c=>c.ownerFaction===fid),ai=g.factions[fid].aiCiv||{techs:[]},tiles=Object.values(g.tiles).filter(t=>t.own===fid).length;return{id:fid,name:g.factions[fid].name,color:g.factions[fid].color,cities:cities.length,tiles,techs:(ai.techs||[]).length,score:cities.reduce((n,c)=>n+(c.pop||1)*10+(c.buildings||[]).length*15+(c.capital?50:0),0)+(ai.techs||[]).length*25+tiles*2+g.fleets.filter(f=>f.owner===fid&&f.hp>0).length*10,stance:STANCE[g.factions[fid].stance]};}),
    players: g.players.map(p => { const f = fleetOf(g, p), ownCities=g.colonies.filter(c=>c.ownerPid===p.id), settler=g.fleets.find(x=>x.owner==='terran'&&x.playerId===p.id&&x.unitDesign==='settler'&&x.hp>0), candidates=!ownCities.length&&settler?Object.values(g.tiles).filter(t=>t.t==='system'&&g.explored[key(t.q,t.r)]&&!g.colonies.some(c=>c.q===t.q&&c.r===t.r)&&(!t.own||t.own==='terran'||t.own===`player:${p.id}`)&&!g.strongholds.some(x=>x.q===t.q&&x.r===t.r)&&!g.fleets.some(x=>x!==settler&&x.hp>0&&x.q===t.q&&x.r===t.r)&&dist(settler,t)<=7):[], settlementHint=candidates.map(t=>{const nodes=Object.values(g.tiles).filter(x=>x.res&&['system','asteroid'].includes(x.t)&&dist(x,t)<=3);return{tile:t,nodes,score:nodes.length*10+new Set(nodes.map(x=>x.res)).size*7-dist(settler,t)};}).sort((a,b)=>b.score-a.score)[0], tree = Object.fromEntries(Object.entries(TECHS).map(([id, t]) => [id, { ...t, cost: techCost(g, id), desc: t.final ? t.desc.replace('9', String(finalReq(g))) : t.desc, owned: hasTech(g, id, p.id), available: techAvailable(g, id, p.id) }])); return { settlementHint:settlementHint?{name:settlementHint.tile.sys?.n||'Unknown System',q:settlementHint.tile.q,r:settlementHint.tile.r,nearbyNodes:settlementHint.nodes.length,resources:[...new Set(settlementHint.nodes.map(x=>x.res))]}:null, civ: { ...p.civ, resources: Object.fromEntries(Object.entries(p.civ.resources||{}).map(([k,v])=>[k,Math.round(Number(v)||0)])), fleetUpkeep: p.fleetUpkeep ? { ...p.fleetUpkeep } : { warships:0, allowance:0, excess:0, credits:0, alloys:0, crystals:0 }, stockpiles: { ...p.civ.stockpiles }, cities: g.colonies.filter(c => c.ownerPid === p.id).length, population: g.colonies.filter(c => c.ownerPid === p.id).reduce((n,c)=>n+(c.pop||1),0), territory:Object.values(g.tiles).filter(t=>t.own===`player:${p.id}`).length, score: civilizationScore(g,p.id), era: civilizationEra(g,p.id), edict: p.civ.edict && p.civ.edict.expires >= g.turn ? { ...p.civ.edict, name: CIV_EDICTS[p.civ.edict.id]?.name || p.civ.edict.id, desc: CIV_EDICTS[p.civ.edict.id]?.desc || '' } : null, nextEdictTurn: Math.max(g.turn, (p.civ.lastEdictTurn || 0) + 2) }, relations: g.players.filter(x => x.id !== p.id).map(x => ({ id:x.id, name:x.name, status:playerRelation(g,p.id,x.id).status, proposer:playerRelation(g,p.id,x.id).proposer || null })), captain: Progression.publicCaptain(p), loot: p.loot || [], heroCreated: !!p.heroCreated, techs: p.techs, researching: p.researching, research: p.research, researchIncome: p.researchIncome || 0, fleetUpkeep: p.fleetUpkeep ? { ...p.fleetUpkeep } : { warships:0, allowance:0, excess:0, credits:0, alloys:0, crystals:0 }, diplomacyAP:p.civ.diplomacyAP||0, diplomacyIncome:p.civ.diplomacyIncome||0, discoveries:(g.discoveries||[]).filter(d=>d.pid===p.id), mysteries:(g.mysteries||[]).filter(m=>m.discovered), techTree: tree, advisor: Advisor.recommend(g,p), settleSites: settlementSites(g,p), directives: Directives.view(g,p), crew: Crew.view(g,p), training: Training.view(g,p), pacing: Pacing.view(g,p,paceX), personality: Personality.view(g,p), readiness: Advisor.readiness(g,p), researchQueue: (p.researchQueue||[]).slice(), unitAvailability:Object.fromEntries(Object.keys(UNIT_PRODUCTION).map(id=>[id,unitAvailability(g,p,id)])), home: (g.colonies.find(c => c.ownerPid === p.id) || {}).id || null, mods: p.mods, founded: p.founded, dmg: p.dmg, score: p.kills * 10 + p.founded * 30 + Math.round(p.dmg / 5) + p.level * 20 + (p.bonus || 0), id: p.id, name: p.name, class: p.class, role: p.role, level: p.level, xp: p.xp, xpNext: p.level * 100, color: p.color, ready: p.ready, energy: p.energy, maxEnergy: p.maxEnergy, fleetId: f ? f.id : null, exploration: p.exploration || {surveys:0,discoveries:0}, galacticStats:p.galacticStats||{}, contract:p.contract?{...p.contract,optional:{...p.contract.optional}}:null, unlocks:p.unlocks||[], kills: p.kills, down: !f || f.hp <= 0, stats: p.stats, ability: CLASSES[p.class].ability }; }),
    fleets: g.fleets.filter(f => !f.embarkedOn).filter(f => f.hp > 0 || f.owner === 'terran').filter(f => f.owner === 'terran' || f.owner === 'leviathan' || (vis.has(key(f.q, f.r)) && (!f.cloak || g.players.some(p=>hasTech(g,'countercloak',p.id)&&dist(p,f)<=4)))).map(f => {const sensorTier=g.players.reduce((n,p)=>Math.max(n,hasTech(g,'countercloak',p.id)?4:hasTech(g,'gravmap',p.id)?3:hasTech(g,'sensors',p.id)?2:1),0),identified=f.owner==='terran'||f.owner==='leviathan'||sensorTier>=2,classified=f.owner==='terran'||f.owner==='leviathan'||sensorTier>=3;return ({ id: f.id, owner: identified?f.owner:'unknown', type: classified?f.type:'unknown', unitType: classified?(f.type && UNITS[f.type] ? f.type : null):null, contactLevel:identified?(classified?3:2):1, design: classified?(f.design || (!f.unitDesign && f.owner === 'terran' && f.id === `f${f.playerId}` ? `flagship_${String(f.cls || 'vanguard').toLowerCase()}` : null)):null, unitDesign: classified?(f.unitDesign||null):null, domain: classified?(f.domain||'space'):'unknown', name: identified?f.name:'Unidentified Contact', q: f.q, r: f.r, hp: identified?f.hp:null, maxHp: identified?f.maxHp:null, shield: identified?f.shield:null, maxShield: identified?f.maxShield:null, atk: classified?f.atk:null, move: classified?f.move:null, mp: f.owner==='terran'?f.mp:null, ap: f.owner==='terran'?f.ap:null, vision: null, range: classified?f.range:null, phase:f.phase||1, playerId: f.playerId, selected: !!(f.playerId && g.players.some(p => p.id === f.playerId && (p.activeFleetId || p.fleetId) === f.id)), cls: f.cls, cloak: f.cloak, stun: f.stun, fort: f.fort, noncombatant:!!f.noncombatant,cargoCapacity:f.cargoCapacity||0,shipUpgrades:f.shipUpgrades||{},cargo:(f.cargo||[]).slice(),cargoCount:(f.cargo||[]).length,cargoManifest:(f.cargo||[]).map(id=>g.fleets.find(u=>u.id===id)).filter(Boolean).map(u=>({id:u.id,name:u.name,unitDesign:u.unitDesign,hp:u.hp,maxHp:u.maxHp})), infected:!!f.infected, combatClass:Combat.unitClass(f), xp:Math.max(0,Number(f.xp)||0), combatRank:Combat.promotionRank(f.xp), xpNext:Combat.xpForNextRank(f.xp), pendingPromotion:f.pendingPromotion||0, promotions:(f.promotions||[]).slice(), promotionOptions:(f.pendingPromotion>0&&f.owner==='terran')?Combat.promotionOptions(f):[], gal:f.gal ?? (g.tiles[key(f.q,f.r)]?.gal ?? 0), dormant:!!f.dormant, monster:!!f.monster, orders:f.owner==='terran'&&f.playerId?{mode:f.orders?.mode||'none',target:f.orders?.target||null,engage:!!f.orders?.engage,targetId:f.orders?.targetId||null,fortifyProgress:f.orders?.fortifyProgress||0,fortified:!!f.orders?.fortified,route:(f.orders?.route||[]).map(t=>({q:t.q,r:t.r}))}:null, relics: f.relics || [], nem: f.nem ? { rank: f.nem.rank, grudge: f.nem.grudgeName } : null, title: f.title, commander: f.commander ? {...f.commander,skills:{...(f.commander.skills||{})},scars:(f.commander.scars||[]).slice(-4),commendations:(f.commander.commendations||[]).slice(-5),rivalries:(f.commander.rivalries||[]).slice(-4)} : null });}),
    colonies: g.colonies.map(c => { const growthRequired = 4 + Math.floor(Math.max(0, (c.pop || 1) - 1) / 3) * 2; const tier=Math.max(1,Math.min(6,Number(c.tier)||1)), territoryRadius=Math.min(3,(c.capital?2:1)+Math.floor((tier-1)/2)); const populationCap=5+(c.capital?2:0)+((c.buildings||[]).includes('housing')?3+Math.max(0,(c.buildingLevels?.housing||1)-1):0)+((c.buildings||[]).includes('biosphere')?2+Math.max(0,(c.buildingLevels?.biosphere||1)-1):0)+(tier-1)*2; return { id: c.id, name: c.name, q: c.q, r: c.r, kind: c.kind, planetPerk:c.planetPerk||null, pop: c.pop, tier, tierName:['','Orbital Space Station','Planetary Colony','Planetary City','Metropolis','Megalopolis','Planetopia'][tier], developmentStage:['','space_station','colony','city','metropolis','megalopolis','planetopia'][tier], stageDescription:['','Orbital infrastructure and a protected landing platform.','Permanent planetary settlement and habitat network.','A growing planetary city with civic districts.','A major metropolitan world with advanced infrastructure.','A planet-spanning megalopolis.','Planetopia: a fully integrated ecumenopolis world.'][tier], growth: c.growth || 0, growthRequired, populationCap, territoryRadius, districtSlots: Math.min(16,(c.capital?7:6)+Math.floor((c.pop||1)/3)+(tier-1)*2), nextTierPop: tier<6 ? [0,1,3,5,7,9,10][tier+1] : null, hp: c.hp, maxHp: c.maxHp, relics: c.relics || [], buildings: c.buildings, buildingLevels:c.buildingLevels||{}, buildingSites:(c.buildingSites||[]).map(site=>({...site,role:BUILDING_RULES[site.id]?.role||'civic',upgradeStage:Math.max(0,(site.level||1)-1)})), production:c.lastProduction||{credits:0,alloys:0,crystals:0,food:0,research:0,influence:0,deposits:{}}, wonders: c.wonders || [], capital: c.capital, founder: c.founder, ownerPid: c.ownerPid || null, ownerFaction: c.ownerFaction || null, specialty: c.specialty || 'balanced', specialtyChangedTurn: c.specialtyChangedTurn || 0, queue: c.queue || [], turretTargeting: c.turretTargeting || 'weakest', defenseStrength: Combat.cityDefenseStrength(g, c).strength, turrets: Combat.colonyTurrets(g, c).map(t => ({ id: t.id, label: t.label, q: t.q, r: t.r, range: t.range, atk: t.atk, hp: t.hp, maxHp: t.maxHp, level: t.level, rank: t.rank, xp: t.xp, kills: t.kills, operational: t.operational, disabled: t.disabled, vs: t.vs })) }; }),
    strongholds: g.strongholds.filter(s => g.explored[key(s.q, s.r)]).map(s => { const v = vis.has(key(s.q, s.r)); return { id: s.id, faction: s.faction, kind: s.kind, name: s.name, q: s.q, r: s.r, hp: v ? s.hp : null, maxHp: s.maxHp, seen: v, gal: s.gal ?? 0, dormant: !!s.dormant }; }),
    tiles, vis: [...vis], beacon: g.beaconPos, narr: g.narr.slice(0, 6), narrSeq: g.narrSeq, council: councilPublic(g), log: g.log.slice(0, 40), comms: g.comms.slice(0, 8), worldEvents: g.worldEvents.slice(0, 6), discoveries:(g.discoveries||[]).slice(0,30), mysteries:(g.mysteries||[]).filter(m=>m.discovered).map(m=>({...m,discovered:true})), galacticHistory:(g.galacticHistory||[]).slice(0,20),
    mode: g.mode, universeMap: GalaxyLayout.publicUniverse(g), newWorld: NewWorld.publicState(g), galaxy: g.galaxy ? {id:g.galaxy.id,name:g.galaxy.name,config:g.galaxy.config,systems:g.galaxy.systems,travel:g.galaxy.travel,victories:g.galaxy.victories,sandbox:g.galaxy.sandbox,events:g.galaxy.events,uniqueRegistry:g.galaxy.uniqueRegistry,discoveryCatalog:g.galaxy.discoveryCatalog,exchange:g.galaxy.exchange,aiEmpires:g.galaxy.aiEmpires,threats:Galaxy.threatPublic(g),endgame:g.galaxy.endgame,chronicle:(g.galaxy.chronicle||[]).slice(0,12)} : null, forceAttunements: Galaxy.FORCES, tradeRoutes: (g.tradeRoutes || []).map(r => { const a = g.colonies.find(c => c.id === r.a), b = g.colonies.find(c => c.id === r.b); const allied = a && b && (a.ownerPid === b.ownerPid || (a.ownerPid && b.ownerPid && playerRelation(g,a.ownerPid,b.ownerPid).status === 'allied') || (a.ownerFaction && g.factions[a.ownerFaction]?.stance >= 4) || (b.ownerFaction && g.factions[b.ownerFaction]?.stance >= 4)); return a && b ? { a: { q: a.q, r: a.r }, b: { q: b.q, r: b.r }, ownerPid: r.ownerPid, active:!!allied } : null; }).filter(Boolean), recap: g.recap, surge: surgePublic(g),
    traitorMode: { on: !!g.opts.traitor, assigned: !!g.traitor, exposed: !!(g.traitor && g.traitor.exposed), who: g.traitor && g.traitor.exposed ? (g.players.find(x => x.id === g.traitor.pid) || {}).name : null },
    accusations: Object.entries(g.accuse).map(([from, to]) => ({ from, to })),
    reveal: g.phase !== 'play' ? { traitor: g.traitor ? (g.players.find(x => x.id === g.traitor.pid) || {}).name : null, exposed: !!(g.traitor && g.traitor.exposed), missions: g.players.map(p => ({ name: p.name, title: MISSIONS[p.mission.id].title, done: p.mission.done, failed: p.mission.failed })) } : null,
    fx: g.fx.slice(-60), fxSeq: g.fxSeq, epoch: g.epoch || 0, stateSeq: ++g.stateSeq, timer: g.timer, serverTime: Date.now(), stats: g.stats, campaign: Campaign.publicCampaign(g), galactic:{board:(g.galactic?.board||[]).map(x=>({...x})),activeContracts:g.players.filter(p=>p.contract&&!p.contract.complete&&!p.contract.failed).map(p=>({owner:p.name,title:p.contract.title,type:p.contract.type,progress:p.contract.progress||0,target:p.contract.target})),expeditions:(g.galactic?.expeditions||[]).filter(x=>x.status==='active').map(x=>({...x})),convoys:(g.galactic?.convoys||[]).filter(x=>x.status==='enroute').map(x=>({...x})),refugees:(g.galactic?.refugees||[]).filter(x=>!x.resolved).map(x=>({...x})),director:{...(g.galactic?.director||{})}}, galacticByPlayer:Object.fromEntries(g.players.map(p=>[p.id,Galactic.publicState(g,p)])), battle: g.battle ? require('./battle').publicBattle(g.battle) : null, ...extra
  };
}

module.exports = { NewWorld, NW_HELPERS, COMMANDER_SKILLS, CIV_GOVERNMENTS, CIV_POLICIES, CITY_SPECIALTIES, CIV_EDICTS, CIV_AGES, civilizationEra, playerRelation, civilizationScore,  nemesisTaunt, MISSIONS, checkMissions, assignTraitor, makeNemesis, techCost, finalReq, surgePublic, beat, say, award, upgrade, WONDERS, REFIT, RELICS, GROUND_UNITS, UNIT_PRODUCTION, makePlayerUnit, SHIP_DESIGNS, ACH, SF, CLASSES, TECHS, BUILD, BUILDING_RULES, KINDS, FACTIONS, STANCE, UNITS, DIFF, rollN, pick, clamp, createGame, addPlayer, refreshFleet, refreshAll, explore, computeVisible, computeTerritory, costFn, applyDamage, strike, isHostile, gainXp, rewardAll, killEnemy, killStronghold, downFleet, colonyDestroyed, colonyMaxHp, colonyRelicBonus, techAvailable, checkTech, autoResearch, addResearch, act, triggerSpecialTile, publicState, fx, log, comms, makeUnit, makeStronghold, hasTech, unitAvailability, nid, fleetOf, occupied, ensureBuildingSites, firstColonyCost, Combat, counterAttack };
