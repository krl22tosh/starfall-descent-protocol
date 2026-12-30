/* STARFALL — phone captain's console: touch hex map, context actions, tech tree, diplomacy. */
(() => {
  const socket = io(), $ = id => document.getElementById(id), SFx = window.SF, S3 = SFx.S3;
  /* 12.29.0 Phase 1: shared art module (palette tables); full phone
     art parity is Phase 5. */
  const ART = window.SFArt;
  const PCOL = ART.PCOL_STD.slice();
  const PCOL_CB = ART.PCOL_CB; // Okabe-Ito colour-blind-safe set
  const PCOL_STD = ART.PCOL_STD;
  let sfPal = (() => { try { return localStorage.getItem('sfPalette') || 'std'; } catch (_) { return 'std'; } })();
  const applyPalette = () => (sfPal === 'cb' ? PCOL_CB : PCOL_STD).forEach((c, i) => { PCOL[i] = c; });
  applyPalette();
  const FC = { terran: '#63eaff', choir: '#d36bff', syndicate: '#ff9a3d', helix: '#6cf0bc', leviathan: '#ff3b5c', mycelial: '#5ee8a0', spore: '#9be15d', forge: '#ffb35c', claimjumpers: '#ff8a5c' }; /* 12.35.0 New World */
  const territoryColor = id => id && id.startsWith('player:') ? PCOL[(S.players.find(p=>p.id===id.slice(7))||{color:0}).color] : (FC[id] || '#fff');
  const KCOL = Object.fromEntries(Object.entries(ART.KCOL).map(([k, v]) => [k, v[0]])); // lit colour per planet kind
  const HNAME = { ion: 'ION STORM', debris: 'DEBRIS FIELD', radiation: 'RADIATION FRONT', shear: 'GRAVITY SHEAR' };
  const CICON = { Vanguard: '⬢', Technician: '⌬', Infiltrator: '◈', Medic: '✚', Psion: '✺', Scout: '➤', Builder: '⚒', Merchant: '⚖', Settler: '⌂' };
  const TNAME = { void: 'Open Space', nebula: 'Ion Nebula', asteroid: 'Asteroid Field', hole: 'Singularity', system: 'Star System', beacon: 'Derelict Beacon' };
  const EDGE = [[0, 1], [5, 0], [4, 5], [3, 4], [2, 3], [1, 2]];
  let S = null, me = null, fleet = null, myId = localStorage.getItem('starfallPlayer'), myToken = localStorage.getItem('starfallToken');
  let sel = null, menu = null, placementMode = null, reach = null, selClass = 'Vanguard', selMode = 'quick', lastHp = null, lastTab = 'map', busy = false, selectedCityId = null, selectedDiplomacyTarget = null, empireSubtab = 'research', lastActiveFleetId = null;
  // Navigation is delegated in capture phase so it remains reliable even if a panel or map control has its own listeners.
  document.addEventListener('click', event => {
    const button = event.target && event.target.closest ? event.target.closest('[data-tab]') : null;
    if (!button) return;
    event.preventDefault(); event.stopPropagation();
    activateMainTab(button.dataset.tab);
  }, true);
  const view = { size: 40, ox: 0, oy: 0, centered: false, sized: false };
  let patrolTargetMode=false;
  /* 12.37.0 declutter + multi-select state. */
  let selectedUnitIds=new Set(), multiSelectMode=false, advisorHidden=false;
  const openDrawer=(side,focusId)=>{window.__sfDrawers?.open(side);if(focusId)requestAnimationFrame(()=>$(focusId)?.scrollIntoView({block:'start',behavior:'smooth'}));};
  const ownUnits=()=>S&&me?(S.fleets||[]).filter(u=>u.owner==='terran'&&u.playerId===me.id&&u.hp>0&&!u.embarkedOn):[];
  const groupUnits=()=>ownUnits().filter(u=>selectedUnitIds.has(u.id));
  const pruneGroup=()=>{const ids=new Set(ownUnits().map(u=>u.id));selectedUnitIds=new Set([...selectedUnitIds].filter(id=>ids.has(id)));if(!selectedUnitIds.size&&fleet)selectedUnitIds.add(fleet.id);};
  async function groupOrder(mode,dest){
    const units=groupUnits();
    if(units.length<2)return toast('Select at least two units first: UNIT CMD → MULTI-SELECT, then tap your units.',true);
    if(!dest)return toast('Tap a destination hex on the map first.',true);
    const r=await send('groupMove',{ids:units.map(u=>u.id),q:dest.q,r:dest.r,mode});
    if(r?.ok){const n=r.group?.assignments?.length||units.length;toast(mode==='plot'?`🧭 Group course plotted: ${n} units to formation around ${dest.q},${dest.r}.`:`➤ Group moving: ${n} units toward ${dest.q},${dest.r} in formation.`);multiSelectMode=false;window.__sfDrawers?.close();render();}
    return r;
  }
  /* 12.38.0 Civ combat preview: server-computed strength/odds, shown
     before ATTACK so the captain commits with eyes open. */
  const previewFor=(attackerId,targetId,kind)=>(S?.combatPreviews||[]).find(x=>x.attackerId===attackerId&&x.targetId===targetId&&x.targetKind===kind)||null;
  const previewText=pr=>pr?`⚔ ${pr.attackerClass.toUpperCase()} ${pr.attackStrength} vs DEF ${pr.defenseStrength} · ${pr.hitChance}% hit · ~${pr.expectedDamage} dmg (${pr.damageRange[0]}–${pr.damageRange[1]})${pr.flankers?` · flank ×${pr.flankers}`:''}${pr.supporters?` · support ×${pr.supporters}`:''}${pr.counter?` · counter ~${pr.counter.expectedDamage}`:' · no counter'} · ${pr.verdict}`:'';
  const cv = $('map'), cx = cv.getContext('2d'); let CW = 300, CH = 300, dpr = 1;
  let mapFxEnabled = localStorage.getItem('sfMapFx') !== '0' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fxToggle = $('fxToggle');
  function paintFxToggle(){ if(!fxToggle)return; fxToggle.classList.toggle('fx-off',!mapFxEnabled); fxToggle.setAttribute('aria-pressed',String(mapFxEnabled)); const label=fxToggle.querySelector('span'); if(label)label.textContent=mapFxEnabled?'FX ON':'FX OFF'; fxToggle.title=mapFxEnabled?'Animated map effects are enabled':'Animated map effects are disabled'; }
  $('unitCommandBtn')?.addEventListener('click',()=>openDrawer('right','unitCommandDock'));
  /* 12.38.1 (Karl: Leviathan keeps refocusing my map during my turn):
     camera events NEVER steal the map/selection by default. FOLLOW is
     opt-in; the one exception is the Leviathan's first awakening. */
  let followCam=false; try{followCam=localStorage.getItem('sfFollowCam')==='1';}catch(_){}
  let doomSighted=false; const camToastAt={};
  const paintFollow=()=>{const b=$('followToggle');if(!b)return;b.setAttribute('aria-pressed',String(followCam));const l=b.querySelector('span');if(l)l.textContent=followCam?'FOLLOW ON':'FOLLOW OFF';};
  $('followToggle')?.addEventListener('click',()=>{followCam=!followCam;try{localStorage.setItem('sfFollowCam',followCam?'1':'0');}catch(_){}paintFollow();toast(followCam?'Follow camera ON — major events will pan the map.':'Follow camera OFF — events will never steal your map.');});
  paintFollow();
  $('hudToggle')?.addEventListener('click',()=>{const hidden=document.body.classList.toggle('hud-hidden');const b=$('hudToggle');b.setAttribute('aria-pressed',String(hidden));const lbl=b.querySelector('span');if(lbl)lbl.textContent=hidden?'SHOW HUD':'HIDE HUD';toast(hidden?'Menus hidden — map maximal. Tap SHOW HUD to bring them back.':'Menus shown.');});
  fxToggle?.addEventListener('click',()=>{mapFxEnabled=!mapFxEnabled;localStorage.setItem('sfMapFx',mapFxEnabled?'1':'0');paintFxToggle();}); paintFxToggle();
  // 12.28.1 (Karl): engaging showed on the shared TV but nothing happened in
  // the phone personal view. Server attack/destroy fx now render here too:
  // beam, hit flash, damage float with remaining HP, kill explosion.
  const combatFx = [];
  function pushCombatFx(f) {
    combatFx.push({ ...f, at: performance.now() });
    if (combatFx.length > 24) combatFx.splice(0, combatFx.length - 24);
  }
  function drawCombatFx(g, s) {
    const now = performance.now();
    for (let i = combatFx.length - 1; i >= 0; i--) {
      const f = combatFx[i], age = (now - f.at) / 1000, dur = f.type === 'destroy' ? 1.4 : 1.15;
      if (age > dur) { combatFx.splice(i, 1); continue; }
      const u = age / dur, fade = 1 - u;
      if (f.type === 'attack' && f.from && f.to) {
        const A = P(f.from.q, f.from.r), B = P(f.to.q, f.to.r);
        const col = typeof f.color === 'number' ? (PCOL[f.color] || '#63eaff') : (f.color || (f.owner === 'terran' ? '#63eaff' : '#ff647f'));
        const prog = mapFxEnabled ? Math.min(1, age / .22) : 1, tail = mapFxEnabled ? Math.max(0, Math.min(1, (age - .12) / .22)) : 0;
        g.save(); g.globalAlpha = Math.max(0, fade); g.lineCap = 'round';
        g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = mapFxEnabled ? 14 : 0; g.lineWidth = Math.max(2.5, s * .09);
        g.beginPath(); g.moveTo(A.x + (B.x - A.x) * tail, A.y + (B.y - A.y) * tail); g.lineTo(A.x + (B.x - A.x) * prog, A.y + (B.y - A.y) * prog); g.stroke();
        g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(1, s * .035);
        g.beginPath(); g.moveTo(A.x + (B.x - A.x) * tail, A.y + (B.y - A.y) * tail); g.lineTo(A.x + (B.x - A.x) * prog, A.y + (B.y - A.y) * prog); g.stroke();
        if (f.hit) { // hit flash + expanding ring on the target hex
          g.globalAlpha = Math.max(0, fade); g.fillStyle = '#fff3c4';
          g.beginPath(); g.arc(B.x, B.y, s * (.22 + (mapFxEnabled ? u * .5 : .2)), 0, 7); g.fill();
          g.strokeStyle = '#ffb36b'; g.lineWidth = 2.5;
          g.beginPath(); g.arc(B.x, B.y, s * (.3 + (mapFxEnabled ? u * .75 : .3)), 0, 7); g.stroke();
        }
        // damage / miss float, readable at phone size, with remaining HP
        const tgt = (S.fleets || []).find(x => x.id === f.target) || (S.strongholds || []).find(x => x.id === f.target) || (S.colonies || []).find(x => x.id === f.target);
        const hpTxt = tgt && tgt.maxHp ? ` · ${Math.max(0, Math.ceil(tgt.hp))}/${tgt.maxHp} HP` : '';
        const txt = f.hit ? `${f.crit ? 'CRIT ' : ''}−${f.dmg}${hpTxt}` : 'MISS';
        g.globalAlpha = Math.max(0, Math.min(1, fade * 1.6)); g.shadowBlur = 6; g.shadowColor = '#000';
        g.font = `900 ${Math.max(14, s * .42)}px sans-serif`; g.textAlign = 'center';
        g.fillStyle = f.hit ? (f.crit ? '#ffd166' : '#ff9b73') : '#9fb7c9';
        g.fillText(txt, B.x, B.y - s * (.85 + (mapFxEnabled ? u * .55 : 0)));
        g.restore();
      } else if (f.type === 'destroy' && f.q != null) {
        const B = P(f.q, f.r);
        g.save(); g.globalAlpha = Math.max(0, fade);
        g.fillStyle = '#ffb36b'; g.shadowColor = '#ff8a3c'; g.shadowBlur = mapFxEnabled ? 22 : 0;
        g.beginPath(); g.arc(B.x, B.y, s * (.3 + (mapFxEnabled ? u * .9 : .35)), 0, 7); g.fill();
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(B.x, B.y, s * .22, 0, 7); g.fill();
        if (mapFxEnabled) for (let n = 0; n < 14; n++) { const a = n * 2.4 + f.q, d = s * (.4 + u * 1.5) * (.6 + ((n * 37) % 10) / 14); g.fillStyle = n % 2 ? '#ffd166' : '#ff8a3c'; g.fillRect(B.x + Math.cos(a) * d - 2, B.y + Math.sin(a) * d - 2, 4, 4); }
        g.shadowBlur = 6; g.shadowColor = '#000'; g.font = `900 ${Math.max(14, s * .42)}px sans-serif`; g.textAlign = 'center'; g.fillStyle = '#ffd166';
        g.fillText('💥 DESTROYED', B.x, B.y - s * (1 + (mapFxEnabled ? u * .4 : 0)));
        g.restore();
      } else if ((f.type === 'heal' || f.type === 'hazard') && f.q != null) {
        const B = P(f.q, f.r);
        g.save(); g.globalAlpha = Math.max(0, Math.min(1, fade * 1.6)); g.shadowBlur = 6; g.shadowColor = '#000';
        g.font = `900 ${Math.max(14, s * .42)}px sans-serif`; g.textAlign = 'center';
        g.fillStyle = f.type === 'heal' ? '#6cf0bc' : '#ff9b73';
        g.fillText((f.type === 'heal' ? '+' : '−') + (f.amount ?? f.damage ?? ''), B.x, B.y - s * (.85 + (mapFxEnabled ? u * .55 : 0)));
        g.restore();
      }
    }
  }
  // 12.25: a new captain's first cycles (or until first contact) keep the
  // ignorable systems visibly ignorable instead of shouting for attention.
  const isEarlyGame = () => !!S && S.turn < 10 && !(S.factions || []).some(f => f.met);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const key = SFx.key, dist = SFx.dist;
  let toastT = null;
  function toast(t, bad) { const el = $('toast'); el.textContent = t; el.classList.toggle('bad', !!bad); el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2600); }
  const sfx = (n, o) => { try { if (window.SFX && SFX.ready) SFX.play(n, o); } catch (e) { } };
  const ABSND = { broadside: 'cannon', overload: 'arc', rift: 'psi', cloak: 'cloak', repair: 'heal', deepscan: 'scan' };
  const OKSND = { scan: 'scan', extract: 'extract', colonize: 'found', build: 'build', refit: 'build', investigate: 'investigate', repair: 'heal', attack: 'laser', move: 'move', contribute: 'extract', diplomacy: 'diplo', research: 'ok', vote: 'vote', respawn: 'spawn', accuse: 'vote', sabotage: 'cloak' };
  let muted = localStorage.getItem('sfMuted') === '1';
  const send = (type, extra = {}) => new Promise(res => socket.emit('action', { type, ...(type === 'move' && fleet?.id ? { unitId: fleet.id } : {}), ...extra }, r => {
    if (r && !r.ok) { toast(r.error, true); navigator.vibrate && navigator.vibrate(60); sfx('bad'); }
    else if (r && r.ok) { sfx(type === 'ability' ? (ABSND[me && me.ability && me.ability.id] || 'ok') : (OKSND[type] || 'ok')); if (r.secret) toast(r.secret); }
    res(r);
  }));
  const unlockAudio = () => { if (window.SFX) { SFX.unlock(); SFX.setFlags({ music: false, sfx: !muted }); SFX.setVolume(.7); } };
  addEventListener('pointerdown', unlockAudio, { passive: true });
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('button') && !e.target.closest('#actions')) sfx('tap'); }, true);
  $('narrClose')?.addEventListener('click',()=>{$('narr').classList.add('hidden');});
  const muteBtn = $('mute'); const paintMute = () => { muteBtn.textContent = muted ? '🔇' : '🔊'; };
  muteBtn.onclick = () => { muted = !muted; localStorage.setItem('sfMuted', muted ? '1' : '0'); if (window.SFX) SFX.setFlags({ sfx: !muted }); paintMute(); }; paintMute();

  /* ───────── join ───────── */
  const CIV_OPTIONS = {
    species:['Human','Reptilian','Insectoid','Aquatic','Avian','Synthetic','Amphibious','Silicon-based'],
    origin:['Homeworld Civilization','Generation Ship','Lost Colony','Ancient Remnant','Corporate Expedition','Military Expedition','Scientific Expedition','Refugees','Underground Civilization','Artificial Creation'],
    government:['Democracy','Technocracy','Military Junta','Corporate Directorate','Imperial Monarchy','Collective','AI Administration','Theocracy','Council Federation','Hive Collective'],
    doctrine:['Territorial Expansion','Peaceful Colonization','Frontier Development','Fleet Supremacy','Defensive Warfare','Free Markets','State-Controlled Industry','Galactic Cooperation','Cultural Influence','Artificial Intelligence','Biological Advancement','Cybernetic Integration'],
    homeworld:['Terran','Oceanic','Desert','Volcanic','Frozen','Jungle','Mountainous','Arid Steppe','Artificial World','Underground World'],
    trait:['Industrialists','Expansionists','Technologists','Militarists','Merchants','Explorers','Adaptable','Disciplined','Industrious','Long-Lived','Communal','Opportunistic','Efficient Administrators','Genetic Pioneers'],
    flaw:['Isolationist','Overpopulating','Militaristic Culture','Fragile Biology','Bureaucratic','Resource Hungry','Factionalized','Technological Conservatism','Corporate Greed','Aggressive'],
    perk:['None','Master Engineers','Galactic Pioneers','Ancient Bloodline','Industrial Revolution','Scientific Renaissance','Fleet Tradition','Merchant Heritage','Adaptive Evolution','Lost Knowledge','Natural Leaders']
  };
  const CIV_DESC = {
    species:'Defines your people’s biology and future adaptation options.', origin:'Determines your opening supplies and the story of your arrival.', government:'Sets the political identity of your civilization.', doctrine:'Your strategic priorities and the direction of your society.', homeworld:'Shapes the environmental identity of your founding world.', trait:'A defining cultural strength.', flaw:'A persistent weakness that gives your civilization character.', perk:'A rare founding advantage with an immediate starting bonus.'
  };
  const FORCE_OPTIONS=[['gravity','Gravity'],['electromagnetism','Electromagnetism'],['strong_nuclear','Strong Nuclear'],['weak_nuclear','Weak Nuclear'],['dark_energy','Dark Energy'],['higgs','Higgs Field'],['scalar','Scalar Fields'],['axion','Axion Fields'],['inflaton','Inflaton Field'],['quantum_vacuum','Quantum Vacuum'],['spacetime','Spacetime Curvature'],['entanglement','Quantum Entanglement'],['negative_energy','Negative Energy Density'],['topological','Topological Fields'],['magnetohydrodynamic','Magnetohydrodynamics'],['superconductivity','Superconductivity'],['superfluidity','Superfluidity'],['plasma','Plasma Dynamics'],['neutrino','Neutrino Interactions'],['cosmic_ray','Cosmic-Ray Flux'],['dark_matter','Dark Matter'],['vacuum_polarization','Vacuum Polarization'],['casimir','Casimir Effects'],['chiral','Chiral Fields'],['dilaton','Dilaton Fields'],['torsion','Spacetime Torsion'],['gravitomagnetic','Gravitomagnetism'],['phase_transition','Phase Transitions'],['phonon','Phonon Fields'],['magnon','Magnon Fields'],['polariton','Polariton Fields']];
  const civProfile = {forceAttunement:'gravity',species:'Human',origin:'Homeworld Civilization',government:'Democracy',doctrine:'Frontier Development',homeworld:'Terran',trait:'Adaptable',flaw:'Bureaucratic',perk:'None',name:'',attributes:{STR:4,PER:4,END:4,CHA:4,INT:4,AGI:4,LCK:4,WIL:4}};
  function civSelect(key,label) { return `<label>${label}<select data-civ="${key}">${CIV_OPTIONS[key].map(v=>`<option value="${v}" ${civProfile[key]===v?'selected':''}>${v}</option>`).join('')}</select></label>`; }
  function renderCreator() {
    const attrs=Object.entries(civProfile.attributes), spent=attrs.reduce((n,[,v])=>n+Math.max(0,v-4),0), remaining=8-spent;
    const card=(key,title,extra='')=>`<section class="civ-create-card"><h3>${title}</h3><p>${CIV_DESC[key]}</p>${civSelect(key,title)}${extra}</section>`;
    $('civCreator').innerHTML = `<section class="civ-create-card"><h3>00 · PHYSICAL FORCE ATTUNEMENT</h3><p>Choose the physical field your civilization has an innate sensitivity for. This shapes research and later engineering; speculative fields require evidence and advanced technology.</p><label>PRIMARY ATTUNEMENT<select data-civ="forceAttunement">${FORCE_OPTIONS.map(([id,n])=>`<option value="${id}" ${civProfile.forceAttunement===id?'selected':''}>${n}</option>`).join('')}</select></label><small>One primary attunement at founding. Additional attunements may be discovered later.</small></section>${card('species','01 · SPECIES')}${card('origin','02 · ORIGIN')}${card('government','03 · GOVERNMENT')}${card('doctrine','04 · DOCTRINE')}${card('homeworld','05 · HOMEWORLD')}${card('trait','06 · CULTURAL TRAIT')}${card('flaw','07 · FLAW')}${card('perk','08 · FOUNDING PERK')}<section class="civ-create-card"><h3>09 · SPECIAL ATTRIBUTES</h3><p>Fallout-inspired SPECIAL profile. Begin at 4 in each attribute; distribute 8 additional points. Minimum 1, maximum 10.</p><div class="civ-points" id="civPoints">${remaining} POINTS REMAINING</div>${attrs.map(([k,v])=>`<label class="civ-attr"><span>${k}</span><input type="range" min="1" max="10" step="1" data-attr="${k}" value="${v}"><b>${v}</b></label>`).join('')}</section><div class="civ-summary"><b>YOUR CIVILIZATION</b><div id="civPreview"></div></div>`;
    $('civCreator').querySelectorAll('[data-civ]').forEach(el=>el.addEventListener('change',()=>{civProfile[el.dataset.civ]=el.value;renderCreator();}));
    $('civCreator').querySelectorAll('[data-attr]').forEach(el=>el.addEventListener('input',()=>{const k=el.dataset.attr,old=civProfile.attributes[k],next=Number(el.value),current=Object.values(civProfile.attributes).reduce((n,v)=>n+Math.max(0,v-4),0);if(next>old&&current+(next-old)>8){el.value=old;return;}civProfile.attributes[k]=next;el.nextElementSibling.textContent=next;const left=8-Object.values(civProfile.attributes).reduce((n,v)=>n+Math.max(0,v-4),0);$('civPoints').textContent=`${left} POINTS REMAINING`;$('joinBtn').disabled=left!==0;$('joinBtn').textContent=left===0?'ESTABLISH CIVILIZATION':'ALLOCATE ALL ATTRIBUTE POINTS';}));
    $('civPreview').textContent=`${$('civName').value.trim()||'Your Civilization'} · ${civProfile.species} · ${civProfile.origin} · ${civProfile.government} · ${civProfile.doctrine} · ${civProfile.homeworld} | ${civProfile.trait} / ${civProfile.flaw} | ${civProfile.perk} · ${FORCE_OPTIONS.find(x=>x[0]===civProfile.forceAttunement)?.[1]||'Gravity'} attuned`;
    $('joinBtn').disabled=remaining!==0; $('joinBtn').textContent=remaining===0?'ESTABLISH CIVILIZATION':'ALLOCATE ALL ATTRIBUTE POINTS';
  }
  function renderClasses() {
    if (!S || $('classes').children.length) return;
    $('classes').innerHTML = Object.entries(S.classes).map(([k,c])=>`<div class="cls ${k===selClass?'on':''}" data-c="${k}"><div class="ic">${CICON[k]||'✦'}</div><div><b>${k.toUpperCase()}</b><span>${esc(c.role)} · ${esc(c.ship)}</span><em>${esc(c.ability.name)} — ${esc(c.ability.desc)}</em></div></div>`).join('');
    $('classes').querySelectorAll('.cls').forEach(el=>el.onclick=()=>{selClass=el.dataset.c;$('classes').querySelectorAll('.cls').forEach(e=>e.classList.toggle('on',e===el));});
  }
  renderCreator();
  $('civName').addEventListener('input',()=>{const preview=$('civPreview');if(preview)preview.textContent=`${$('civName').value.trim()||'Your Civilization'} · ${civProfile.species} · ${civProfile.origin} · ${civProfile.government} · ${civProfile.doctrine} · ${civProfile.homeworld} | ${civProfile.trait} / ${civProfile.flaw} | ${civProfile.perk} · ${FORCE_OPTIONS.find(x=>x[0]===civProfile.forceAttunement)?.[1]||'Gravity'} attuned`;});
  function paintLaterBadges() {
    const early = isEarlyGame();
    const diploBtn = document.querySelector('[data-empire-sub="diplomacy"]');
    if (diploBtn) { if (!diploBtn.dataset.label) diploBtn.dataset.label = diploBtn.textContent.trim(); diploBtn.textContent = early ? diploBtn.dataset.label + ' · LATER' : diploBtn.dataset.label; diploBtn.title = early ? 'Diplomacy matters after first contact — safe to ignore for now.' : ''; }
    const head = document.querySelector('#empireDiplomacyPanel .ph');
    if (head) { let badge = head.querySelector('.later-badge'); if (early && !badge) { badge = document.createElement('span'); badge.className = 'later-badge'; badge.textContent = "WHEN YOU'RE READY · safe to ignore until first contact"; head.appendChild(badge); } else if (!early && badge) badge.remove(); }
  }
  function paintModeChoice() {
    const underway = !!S && ((S.players || []).length > 0 || S.turn > 1);
    document.querySelectorAll('#modeChoice [data-mode]').forEach(b => { const on = b.dataset.mode === selMode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.disabled = underway; });
    const note = $('modeNote'); if (note) note.textContent = underway ? `A ${S.mode === 'quick' ? 'First Voyage (Quick Play)' : 'Standard'} campaign is already underway (cycle ${S.turn}) — you will join it as-is. Campaign mode is chosen when a new campaign starts.` : 'Your choice starts the new campaign in that mode. Captains who join later join the campaign you started.';
  }
  document.querySelectorAll('#modeChoice [data-mode]').forEach(b => b.onclick = () => { selMode = b.dataset.mode; paintModeChoice(); });
  paintModeChoice();
  $('joinBtn').onclick = () => socket.emit('join', { name: $('callsign').value || 'Crew', cls: selClass, mode: selMode, civ: { ...civProfile, name: $('civName').value.trim() } }, r => {
    if (r.ok) { myId=r.id;myToken=r.token;localStorage.setItem('starfallPlayer',myId);localStorage.setItem('starfallToken',myToken);toast(r.mode === 'quick' ? 'First Voyage begins. Civilization established.' : 'Civilization established.');render(); } else $('joinError').textContent=r.error;
  });
  const identify = () => { if (myId) socket.emit('identify', { id: myId, token: myToken }, r => { if (r && !r.ok) { myId = null; localStorage.removeItem('starfallPlayer'); localStorage.removeItem('starfallToken'); render(); } }); };
  socket.on('connect', identify);

  /* Optional flight school and SUB/WAVE local radio playback. */
  const tutorialSteps = [
    ['1 · Your goal', 'Build the strongest civilization in the galaxy. Explore star systems, found cities, gather resources, research technology, build an army, and complete contracts. Win through expansion, production, research, alliances, and battlefield control.'],
    ['2 · The three main screens', 'BRIDGE is where you move ships and units on the hex map. EMPIRE is where you manage research, cities, production, diplomacy, and your captain. INTEL contains missions, expeditions, convoys, achievements, and the ship’s log.'],
    ['3 · Select and move a unit', 'Tap one of your ships or ground units to select its hex. Tap a highlighted reachable hex, then choose MOVE. Drag with one finger to pan, pinch with two fingers to zoom, or use + / −. A mouse wheel zooms toward the pointer. Tap CENTER to find your active unit.'],
    ['4 · Found your first home', 'You begin with three units: a Captain Ship, a Commander Ship and a separate Settler Convoy. You do NOT start with a city, and there is no separate Envoy unit. Select Settler Convoy from the UNIT COMMAND dropdown, move it to a free star-system hex, then choose FOUND SETTLEMENT. Your first founded site becomes your capital. Keep the Captain Ship and Commander Ship nearby to protect it.'],
    ['5 · Build your civilization', 'Use your opening breathing room to establish your capital, grow its population, build a Shipyard and Foundry, research technologies, and train scouts and marines. Build defensive grids, bastions and orbital batteries before pushing toward unknown space. Resource deposits glow on the map and appear in the selected-hex inspector. Build Automated Resource Extractors on owned nodes, or open EMPIRE → FRONTIER to build a mining installation on a controlled deposit. Deposits have finite reserves. Use supply tenders to move cargo between colonies.'],
    ['6 · Build and improve a city', 'Tap one of your cities or open EMPIRE → CITIES, then choose CITY PLANNER. Select a building and tap a suitable highlighted hex inside that city’s territory to place it. Each hex holds one building or installation only; no doubling up. No dreadnought, fleet or movement points are required. Upgrade buildings to level 5 and cities from Outpost through Metropolis, Megalopolis and Ecumenopolis. EMPIRE → FRONTIER lets you establish industrial, science, agriculture, military and other specialized districts on open city hexes. A Barracks is required for some ground-force options; a Shipyard is required for ship refits.'],
    ['7 · Research and resources', 'Open EMPIRE → TECH and choose a technology you can afford. Research unlocks stronger units and improvements. Credits, alloys, crystals, food, and influence have different uses. If a unit is greyed out, read the reason beside it: you may need a technology, blueprint, building, or more resources.'],
    ['8 · Unit orders and transports', 'Select a unit in the UNIT COMMAND dock below the map. ALERT warns of nearby hostiles, PATROL sets a route by tapping a destination hex, AUTO EXPLORE sends scouts toward uncharted space; EMPIRE → FRONTIER lets you assign a survey vessel a priority for anomalies, resources, settlement sites or signals. The explorer records recommended colony locations. FORTIFY makes the unit dig in, and STOP clears its standing order. Your Captain Ship carries two ground units and your Commander Ship carries four; both can be upgraded. Build Fleet Carriers or Assault Transport Cruisers later for larger transport fleets. Move ground units adjacent to a transport to load them, then select an adjacent open hex to deploy cargo. Dedicated Frontier Explorers remain faster than either flagship.'],
    ['9 · Fight, negotiate, and complete missions', 'Select a unit and tap a hostile: the preview shows attack strength vs defense, hit chance, expected damage and counterattack before you commit. Melee must close adjacent; ranged fire from 2+ hexes takes no melee counter but is blunted by city walls — siege units crack cities. Asteroid/nebula cover, fortifying, flanking (allies beside the target) and support (allies beside you) all move the odds. Turret buildings (Defense Grid, batteries, flak, anti-capital) are immobile units with their own HP, range and targeting doctrine; they fire every cycle and can be attacked directly. Units earn XP and choose promotions in UNIT COMMAND. Repair damaged forces when needed. Use EMPIRE → DIPLO to contact rival players; trade routes require an alliance. In INTEL, accept a contract and follow its objectives for rewards. EMPIRE → ACADEMY contains the Quantum Run endless runner and science challenges; GALACTOPEDIA explains units, ships, buildings, technologies, terrain, resources and threats.'],
    ['10 · Take your time and end your turn', 'STARFALL is turn-based. You can inspect the map, move, explore, settle, research, build and recruit at your own pace. Enemies only act after every player has pressed END TURN. In co-op, the galaxy waits for the whole crew.']
  ]; let tutStep = 0;
  function showTutorial(i = 0) { tutStep = Math.max(0, Math.min(tutorialSteps.length - 1, i)); $('tutTitle').textContent = tutorialSteps[tutStep][0]; $('tutText').textContent = tutorialSteps[tutStep][1]; $('tutPrev').disabled = tutStep === 0; $('tutNext').textContent = tutStep === tutorialSteps.length - 1 ? 'GOT IT' : 'NEXT STEP'; $('tutorial').classList.remove('hidden'); }
  $('tutStart').onclick = () => showTutorial(); $('tutNext').onclick = () => tutStep < tutorialSteps.length - 1 ? showTutorial(tutStep + 1) : $('tutorial').classList.add('hidden'); $('tutPrev').onclick = () => showTutorial(tutStep - 1); $('tutClose').onclick = () => $('tutorial').classList.add('hidden');
  $('tutorialNav').onclick = () => showTutorial();
  const radio = $('radioAudio'), radioInput = $('radioUrl'); radioInput.value = localStorage.getItem('sfRadioUrl') || '';
  $('radioSave').onclick = () => { const u = radioInput.value.trim(); if (!/^https?:\/\//i.test(u)) return toast('Enter the station address, such as http://192.168.1.20:7700/stream.mp3', true); localStorage.setItem('sfRadioUrl', u); radio.src = u; radio.play().catch(() => toast('Tap play on the radio controls to start listening.', true)); };
  $('radioStop').onclick = () => { radio.pause(); radio.removeAttribute('src'); radio.load(); };
  radio.addEventListener('error', () => toast('Could not reach that station. Use its local network address.', true));

  /* ───────── tabs / sheet ───────── */
  function activateMainTab(tab) {
    if (!['map','empire','log'].includes(tab)) return;
    lastTab = tab;
    document.querySelectorAll('[data-tab]').forEach(b => {
      const active = b.dataset.tab === tab;
      b.classList.toggle('on', active);
      b.setAttribute('aria-current', active ? 'page' : 'false');
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    document.querySelectorAll('#tabs > .tab').forEach(panel => {
      const active = panel.id === 'tab-' + tab;
      panel.classList.toggle('on', active);
      panel.hidden = !active;
      panel.setAttribute('aria-hidden', active ? 'false' : 'true');
      if ('inert' in panel) panel.inert = !active;
    });
    const active = $('tab-' + tab);
    if (active) active.scrollTop = 0;
    if (tab === 'empire' && S && me) {
      try { renderResearchPanel(); } catch (err) { console.error('STARFALL research render failed:', err); }
      try { renderEmpire(); } catch (err) {
        console.error('STARFALL Empire render failed:', err);
        const panel = $('empireResearchPanel');
        if (panel && !$('techs').children.length) panel.innerHTML = '<div class="ph">RESEARCH</div><div class="panel-error">The Empire overview could not load. Research is shown separately where available. Return to BRIDGE and try again.</div>';
        toast('Empire overview failed; the research panel remains available.', true);
      }
    }
    if (tab === 'empire' && S && me) { try { renderExpansionPanels(); } catch(err) { console.error(err); } }
    if (tab === 'log' && S && me) {
      try { renderGalacticIntel(); } catch (err) {
        console.error('STARFALL Intel render failed:', err);
        $('galacticIntel').innerHTML = '<div class="panel-error"><b>INTELLIGENCE FEED ERROR</b><p>The rest of the game remains available. This panel will retry when you reopen Intel.</p></div>';
        toast('Intel could not fully load. The map remains available.', true);
      }
      try { renderLog(); } catch (err) { console.error('STARFALL log render failed:', err); }
    }
    if (tab === 'map') requestAnimationFrame(() => { resize(); if (fleet) centerOn(fleet.q, fleet.r); });
  }
  const empireTargets={civ:'civManagement',research:'empireResearchPanel',cities:'empireColoniesPanel',captain:'empireCaptainPanel',relics:'empireRelicsPanel',diplomacy:'empireDiplomacyPanel',frontier:'empireExpansionPanel',academy:'empireAcademyPanel',codex:'empireCodexPanel'};
  function navigateEmpireSection(key) {
    const target=$(empireTargets[key]), container=$('tab-empire'); if(!target||!container)return;
    empireSubtab=key; applyEmpireSubtab(); if(key==='frontier'||key==='academy'||key==='codex')renderExpansionPanels();
    requestAnimationFrame(()=>{const top=target.getBoundingClientRect().top-container.getBoundingClientRect().top+container.scrollTop-76;container.scrollTo({top:Math.max(0,top),behavior:'smooth'});});
  }
  document.querySelectorAll('[data-empire-sub]').forEach(b=>b.addEventListener('click',e=>{e.preventDefault();navigateEmpireSection(b.dataset.empireSub);}));
  let endArmedUntil=0; const renderEndButton=()=>{const end=$('endBtn');if(!end||!me)return;end.textContent=(me.readiness&&me.readiness.total>0)?`END TURN · ${me.readiness.total} IDLE →`:'END TURN →';};
  const readinessLines=r=>[r.idleCities?.length?`${r.idleCities.length} cit${r.idleCities.length===1?'y':'ies'} idle (${r.idleCities.slice(0,2).map(c=>c.name).join(', ')}${r.idleCities.length>2?'…':''})`:'',r.noResearch?'no research selected':'',r.idleUnits?.length?`${r.idleUnits.length} unit${r.idleUnits.length===1?'':'s'} unmoved`:''].filter(Boolean).join(' · ');
  $('endBtn').addEventListener('click',()=>{if(!me||!S||me.ready||S.phase!=='play')return;
    const rd=me.readiness; if(rd&&rd.total>0&&Date.now()>endArmedUntil){endArmedUntil=Date.now()+5000;$('endBtn').classList.add('armed');$('endBtn').textContent=`TAP AGAIN · ${rd.total} IDLE`;toast(`Before you end the turn: ${readinessLines(rd)}.`);setTimeout(()=>{if(Date.now()>=endArmedUntil&&me&&!me.ready){$('endBtn').classList.remove('armed');renderEndButton&&renderEndButton();}},5100);return;}
    endArmedUntil=0;$('endBtn').classList.remove('armed');socket.emit('endTurn',{},r=>{if(!r||!r.ok){toast(r?.error||'Could not submit turn.',true);return;}toast(r.waiting?.length?`Turn submitted. Waiting for ${r.waiting.join(', ')}.`:'Turn submitted. Resolving the galaxy…');});});
  $('sheetClose').onclick = () => $('sheet').classList.add('hidden');
  $('surgeHide').onclick = () => { if (S && S.surge) { sgHiddenId = S.surge.id; $('surge').classList.add('hidden'); toast('Emergency card hidden — it keeps running. New emergency will reopen it.'); } };
  document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!$('sheet').classList.contains('hidden')) $('sheet').classList.add('hidden'); else if (!$('tutorial').classList.contains('hidden')) $('tutorial').classList.add('hidden'); else if (menu) { menu = null; renderRadial(); } });
  const openSheet = (title, html) => { $('sheetTitle').textContent = title; $('sheetBody').innerHTML = html; $('sheet').classList.remove('hidden'); $('sheetClose')?.focus?.(); }; /* 12.39.0 X top-right, visible */
  $('sheet').addEventListener('click', e => { if (e.target === $('sheet')) $('sheet').classList.add('hidden'); });

  /* ───────── helpers over state ───────── */
  const tileAt = (q, r) => S.tiles[key(q, r)];
  const hostileId = (fid, playerId) => fid === 'refugees' ? false : fid === 'terran' ? !!(playerId && playerId !== me.id && (me.relations || []).find(r => r.id === playerId)?.status === 'war') : fid === 'choir' || fid === 'leviathan' || (S.factions.find(f => f.id === fid) || { stance: 'hostile' }).stance === 'hostile';
  const foesAt = (q, r) => { const out = []; S.fleets.forEach(f => { if ((f.hp == null || f.hp > 0) && !f.noncombatant && f.q === q && f.r === r && (f.owner !== 'terran' || (f.playerId !== me.id && hostileId('terran',f.playerId)))) out.push({ kind: 'fleet', e: f, id: f.id, fid: f.owner, playerId:f.playerId }); }); S.strongholds.forEach(s => { if (s.q === q && s.r === r && s.seen) out.push({ kind: 'stronghold', e: s, id: s.id, fid: s.faction }); }); return out; };
  const colonyAt = (q, r) => S.colonies.find(c => c.q === q && c.r === r);
  const validBuildingHex = (city, mode, pos, tile) => {
    if(!city||!tile||tile.t==='hole'||tile.o!=='player:'+me.id||dist(city,pos)>(city.territoryRadius||1)||colonyAt(pos.q,pos.r)||tile.structure||tile.cityBuilding||tile.mine||tile.defense||tile.infrastructure)return false;
    const rule=S.buildingRules?.[mode?.buildingId]||{hex:'any'},kind=String(tile.sys?.k||tile.kind||tile.biome||'').toLowerCase(),edge=dist(city,pos)>=(city.territoryRadius||1);
    if(rule.hex==='resource'&&!tile.res)return false;
    if(rule.hex==='edge'&&!edge)return false;
    if(rule.hex==='fertile'&&!/temperate|ocean|lush|garden|terran|fertile|jungle|forest/.test(kind))return false;
    if(rule.hex==='orbital'&&!['system','asteroid','station'].includes(tile.t))return false;
    return true;
  };
  function computeReach() {
    if (!fleet || fleet.hp <= 0) { reach = null; return; }
    const occ = new Set(); S.fleets.forEach(f => { if (f.owner !== 'terran' && f.hp > 0) occ.add(key(f.q, f.r)); }); S.strongholds.forEach(s => occ.add(key(s.q, s.r)));
    const warp = me.techTree.warp && me.techTree.warp.owned;
    const cf = (q, r) => { const k = key(q, r), t = S.tiles[k]; if (!t) return 1; if (t.t === 'hole' || occ.has(k)) return Infinity; let c = SFx.COST[t.t]; if (warp && (t.t === 'nebula' || t.t === 'asteroid')) c = 1; return c; };
    reach = SFx.dijkstra(fleet, cf, fleet.mp);
  }
  const actionDiscount = disc => disc ? (me.techTree.fab.owned ? .8 : 1) * (['Builder', 'Settler'].includes(me.class) ? .85 : 1) : 1;
  const wallet = () => (me && me.civ && me.civ.resources) || S.empire;
  /* 12.36.0: one true price — engine firstColonyCost: first settlement
     120cr/25al/5food (what the advisor quotes), later colonies
     200/40/10. The phone gate used to charge the later price always. */
  const colonizeCost = () => (S && me && (S.colonies || []).some(c => c.ownerPid === me.id)) ? { credits: 200, alloys: 40, food: 10 } : { credits: 120, alloys: 25, food: 5 };
  const canPay = (c, disc) => ['credits', 'alloys', 'crystals', 'food'].every(k => !c[k] || wallet()[k] >= Math.ceil(c[k] * actionDiscount(disc)));
  const costTxt = (c, disc) => ['credits', 'alloys', 'crystals', 'food'].filter(k => c[k]).map(k => `${Math.ceil(c[k] * actionDiscount(disc))} ${k.slice(0, 3)}`).join(' · ');

  /* ───────── map canvas ───────── */
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2); const r = cv.getBoundingClientRect(); if (!r.width) return;
    CW = r.width; CH = r.height; cv.width = Math.round(CW * dpr); cv.height = Math.round(CH * dpr); if (S && fleet && !view.sized) { view.sized = true; view.size = ART.phoneDefaultHexSize(CW, CH); centerOn(fleet.q, fleet.r); } /* 12.36.1: sized once even if centerOn ran first (old !centered guard stuck hex at 40) */
  }
  const P = (q, r) => ({ x: view.ox + S3 * view.size * (q + r / 2), y: view.oy + 1.5 * view.size * r });
  function centerOn(q, r) { const p = SFx.toPixel(q, r, view.size); view.ox = CW / 2 - p.x; view.oy = CH / 2 - p.y; view.centered = true; }
  /* ── 12.34.0 Phase 6 phone minimap + universe view ──
     Bottom-right above END TURN: baked continent silhouettes (shared
     art.js), territory wash, viewport rect. Tap = camera jump,
     long-press = universe view; pinch/wheel out past galaxy zoom also
     reaches universe altitude, where the map draws the baked
     silhouettes full-bleed instead of 8,640 hexes (plan §6 LOD). */
  let mmBake = null, mmSig = '', mmViewKey = '';
  const universeFitSize = () => Math.max(1.6, Math.min(CW / (S3 * (SFx.W + 1)), CH / (1.5 * SFx.H + 1)));
  const inUniverseView = () => view.size < 8;
  function phoneMinimapBake() {
    if (!S) return null;
    const sig = ART.minimapSig(S);
    if (!mmBake || sig !== mmSig) {
      mmSig = sig;
      mmBake = ART.bakeMinimap(S, (w, h) => {
        if (!mmBake || !mmBake.canvas) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
        return mmBake.canvas;
      }, territoryColor);
    }
    return mmBake;
  }
  function drawPhoneMinimap(force) {
    const cv2 = $('phoneMinimap'); if (!cv2 || !S || !cv2.getContext) return;
    const bake = phoneMinimapBake(); if (!bake) return;
    const c = SFx.fromPixel(CW / 2 - view.ox, CH / 2 - view.oy, view.size);
    const ctr = ART.minimapPoint(c.q, c.r);
    const vp = ART.minimapViewport(ctr.x, ctr.y,
      (CW / 2) / (S3 * view.size * SFx.W), (CH / 2) / (1.5 * view.size * SFx.H));
    const key = [vp.x, vp.y, vp.w, vp.h].map(v => v.toFixed(3)).join(',') + '|' + mmSig;
    if (!force && key === mmViewKey) return; /* state/camera only */
    mmViewKey = key;
    ART.drawMinimap(cv2.getContext('2d'), cv2.width || 480, cv2.height || 288, bake, {
      viewport: vp,
      capitalColor: cap => cap.ownerPid ? PCOL[(S.players.find(x => x.id === cap.ownerPid) || { color: 0 }).color] : (FC[cap.ownerFaction] || '#ffd166'),
      pipColor: pip => pip.playerId ? PCOL[(S.players.find(x => x.id === pip.playerId) || { color: 0 }).color] : '#63eaff'
    });
    const lbl = $('phoneMinimapLbl');
    if (lbl) { const t = inUniverseView() ? 'UNIVERSE VIEW' : 'UNIVERSE · TAP'; /* 12.38.2: fits the shrunk 104px phone minimap; full hint stays in aria-label */
      if (lbl.textContent !== t) lbl.textContent = t; }
  }
  function universeView() {
    view.size = universeFitSize();
    centerOn(SFx.W / 2 - SFx.H / 4, SFx.H / 2);
    if (menu) { menu = null; renderRadial(); }
    drawPhoneMinimap(true);
  }
  function minimapJumpPhone(nx, ny) {
    const hex = ART.minimapHexAt(nx, ny);
    if (inUniverseView()) view.size = ART.phoneDefaultHexSize(CW, CH); /* jump lands at phone galaxy zoom */
    centerOn(hex.q, hex.r);
    sel = hex; renderInspector();
    drawPhoneMinimap(true);
  }
  function hexPath(g, x, y, s) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 30); g[i ? 'lineTo' : 'moveTo'](x + s * Math.cos(a), y + s * Math.sin(a)); } g.closePath(); }
  const tileHash = (a, b) => { let n = (a * 374761393 + b * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const terrainColor = { void: ['#244969', '#071523'], nebula: ['#a46bea', '#20153d'], asteroid: ['#9baab6', '#263343'], hole: ['#372b72', '#03030a'], system: ['#3974a2', '#10233c'], beacon: ['#ff8497', '#40121d'] };
  function drawPlanet(g, x, y, r, kind, seed) {
    const C = ({ rocky: ['#e7bd86','#71503b'], ocean: ['#8cdbff','#16518a'], ice: ['#f2ffff','#4b8eaf'], gas: ['#ffe0a1','#8d4b26'], ruins: ['#dec0ff','#4b3471'], forge: ['#ffc07e','#8e2410'] })[kind] || ['#e7bd86','#71503b'];
    const grad = g.createRadialGradient(x-r*.38,y-r*.45,r*.05,x,y,r); grad.addColorStop(0,C[0]); grad.addColorStop(1,C[1]); g.fillStyle=grad; g.beginPath(); g.arc(x,y,r,0,7); g.fill();
    g.save(); g.beginPath(); g.arc(x,y,r*.96,0,7); g.clip();
    if(kind==='gas'){g.globalAlpha=.5;for(let i=0;i<4;i++){g.fillStyle=i%2?C[0]:C[1];g.fillRect(x-r,y-r*.65+i*r*.4,r*2,r*.12)}g.globalAlpha=1;g.strokeStyle='#ffe8bd';g.lineWidth=Math.max(1,r*.1);g.beginPath();g.ellipse(x,y,r*1.45,r*.42,-.25,0,7);g.stroke()}
    else for(let i=0;i<4;i++){const a=seed+i*2.4,d=r*(.25+tileHash(i,seed)*.45);g.fillStyle=kind==='ocean'?'#6fbd6b99':kind==='ice'?'#f2ffff99':kind==='forge'?'#ffdf7655':kind==='ruins'?'#edd8ff99':'#2a202077';g.beginPath();g.ellipse(x+Math.cos(a)*d,y+Math.sin(a)*d,r*.2,r*.1,a,0,7);g.fill()}
    g.restore(); g.strokeStyle=C[0]+'cc';g.lineWidth=Math.max(1,r*.1);g.beginPath();g.arc(x,y,r*.94,-2.25,.9);g.stroke();
  }
  function drawHazard(g,x,y,s,type) {
    const color={ion:'#73eaff',debris:'#ffc66d',radiation:'#9df27b',shear:'#ce9bff'}[type]||'#ff9b73', mark={ion:'ϟ',debris:'!',radiation:'☢',shear:'↯'}[type]||'!';
    g.save();g.translate(x+s*.55,y+s*.52);g.shadowColor=color;g.shadowBlur=s*.25;g.fillStyle='#08111de8';g.strokeStyle=color;g.lineWidth=Math.max(1,s*.055);g.beginPath();g.moveTo(0,-s*.25);g.lineTo(s*.22,s*.18);g.lineTo(-s*.22,s*.18);g.closePath();g.fill();g.stroke();g.shadowBlur=0;g.fillStyle=color;g.font=`900 ${Math.max(7,s*.22)}px sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(mark,0,s*.02);g.restore();
  }
  /* 12.33.0 Phase 5 phone parity: exact TV silhouettes from shared
     art.js (scout needle / settler ark / warship / dreadnought /
     jagged raider / organic monster + faction grammar), baked into
     the same sprite-atlas system; per-frame = drawImage + banner.
     Atlas clears on palette change (colour-blind set rebakes) and
     when map FX toggles (glow bake). Minimum model size ~14px,
     shape-coded LOD pips below 8px hexes, same as TV. */
  let unitAtlas = null, unitAtlasKey = '';
  function getUnitAtlas() {
    const key = sfPal + '|' + (mapFxEnabled ? 'fx' : 'lean');
    if (!unitAtlas || key !== unitAtlasKey) {
      unitAtlasKey = key;
      unitAtlas = ART.createUnitAtlas((w, h) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
      }, { cell: mapFxEnabled ? 128 : 96, glow: mapFxEnabled });
    }
    return unitAtlas;
  }
  function drawShipModel(g,x,y,s,color,design,faction,ground=false) {
    const art = ART.unitArt({ design: ground ? null : design,
      unitDesign: ground ? design : null, type: design, owner: faction,
      domain: ground ? 'ground' : 'space' });
    return ART.drawUnit(g, x, y, ART.phoneUnitRadius(s), art, color, {
      atlas: getUnitAtlas(), angle: -Math.PI / 2, effPx: s, deviceScale: 1,
      detail: s >= 20, flame: mapFxEnabled && !ground, time: T,
      reduced: !mapFxEnabled });
  }
  function drawSettlement(g, x, y, s, color, capital, buildings = [], tier = 1, colony = null) {
    /* 12.32.0 Phase 4 phone parity: same shared drawCityCore as TV
       drawColony (tier 1 station ring -> Planetopia jewel), so the phone
       map and city planner preview match the shared TV art exactly. */
    const c = colony || { q: 0, r: 0, tier, buildings, pop: 3, territoryRadius: 2 };
    ART.drawCityCore(g, x, y, s, c, { color, capital: !!capital, time: T,
      reduced: !mapFxEnabled, fancy: mapFxEnabled });
    g.save(); g.strokeStyle = color; g.lineWidth = Math.max(1.2, s * .045);
    g.beginPath(); g.arc(x, y, s * .78, 0, 7); g.stroke(); g.restore();
  }
  /* Planner preview: sprawl footprint (real sites + seeded filler + core
     + banner) drawn with the exact TV/phone art, relative hex layout. */
  function drawCityPlannerPreview(canvas, col) {
    if (!canvas || !col) return;
    const g = canvas.getContext('2d'); if (!g) return;
    const W = canvas.width || 640, H = canvas.height || 280;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#04101e'; g.fillRect(0, 0, W, H);
    const owner = (S.players.find(x => x.id === col.ownerPid) || {}).color;
    const color = col.ownerPid ? PCOL[owner || 0] : (FC[col.ownerFaction] || '#63eaff');
    const s = 34, cx = W / 2, cy = H / 2 + 6;
    const rel = (q, r) => ({ x: cx + S3 * s * ((q - col.q) + (r - col.r) / 2),
      y: cy + 1.5 * s * (r - col.r) });
    const sp = ART.sprawlCells(col);
    for (const cell of sp.cells) {
      const pp = rel(cell.q, cell.r);
      hexPath(g, pp.x, pp.y, s * .94);
      g.fillStyle = cell.real ? 'rgba(99,234,255,.10)' : 'rgba(99,234,255,.05)'; g.fill();
      g.strokeStyle = 'rgba(140,210,255,.35)'; g.lineWidth = 1; g.stroke();
      ART.drawDistrict(g, pp.x, pp.y, s * (cell.real ? 1 : .82), cell.id,
        { level: cell.level || 1, alpha: cell.real ? 1 : cell.alpha, seedQ: cell.q, seedR: cell.r });
    }
    hexPath(g, cx, cy, s * .94); g.strokeStyle = color; g.lineWidth = 2; g.stroke();
    drawSettlement(g, cx, cy, s * 1.05, color, !!col.capital, col.buildings || [], col.tier || 1, col);
    for (const lt of ART.cityLights(col, 26)) {
      g.globalAlpha = lt.alpha; g.fillStyle = lt.warm ? '#ffe2b0' : '#dff4ff';
      g.fillRect(cx + lt.dx * s, cy + lt.dy * s, 2, 2);
    }
    g.globalAlpha = 1;
    const banner = ART.cityBanner(col);
    g.font = '900 15px sans-serif'; g.textAlign = 'center';
    const tw = g.measureText(banner.text).width + 22;
    g.fillStyle = 'rgba(2,9,20,.88)'; g.fillRect(cx - tw / 2, 10, tw, 26);
    g.strokeStyle = color; g.lineWidth = 1; g.strokeRect(cx - tw / 2, 10, tw, 26);
    g.fillStyle = '#e9fbff'; g.fillText(banner.text, cx, 28);
    g.font = '700 11px sans-serif'; g.fillStyle = '#91b6ca';
    g.fillText(`${ART.TIER_NAMES[col.tier || 1].toUpperCase()} · ${sp.sites.length} DISTRICTS · SPRAWL ${sp.filler.length} HEXES`, cx, H - 12);
  }
  let T = 0;
  function draw(now) {
    requestAnimationFrame(draw); if (!S || lastTab !== 'map' || !CW) return; T = now / 1000;
    const g = cx, s = view.size; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#02050d'; g.fillRect(0, 0, CW, CH);
    // Deep-space starfield: deterministic points keep the map stable between frames and devices.
    for(let i=0;i<150;i++){const a=tileHash(i,17),b=tileHash(i,83),z=.35+tileHash(i,191)*1.05;g.globalAlpha=mapFxEnabled?(.24+.28*Math.sin(T*1.15+i)):.42;g.fillStyle=i%13===0?'#9deaff':'#dcecff';g.fillRect(a*CW,b*CH,z,z);}
    g.globalAlpha=1;
    if (inUniverseView()) {
      /* Universe altitude: baked silhouettes + labels + pips only. */
      const bake = phoneMinimapBake();
      if (bake) {
        const tl = { x: view.ox, y: view.oy }, br = { x: view.ox + S3 * s * SFx.W, y: view.oy + 1.5 * s * SFx.H };
        g.save(); g.translate(tl.x, tl.y);
        ART.drawMinimap(g, br.x - tl.x, br.y - tl.y, bake, { labels: true,
          capitalColor: cap => cap.ownerPid ? PCOL[(S.players.find(x => x.id === cap.ownerPid) || { color: 0 }).color] : (FC[cap.ownerFaction] || '#ffd166'),
          pipColor: pip => pip.playerId ? PCOL[(S.players.find(x => x.id === pip.playerId) || { color: 0 }).color] : '#63eaff' });
        g.restore();
      }
      const m3 = $('map3d'); if (m3) m3.style.display = 'none'; /* no stale 3D over silhouettes */
      drawPhoneMinimap();
      return;
    }
    { const m3 = $('map3d'); if (m3 && m3.style.display === 'none' && window.STARFALL_3D && window.STARFALL_3D.effective) m3.style.display = 'block'; }
    const vis = new Set(S.vis);
    for (const tl of SFx.allTiles()) {
      const p = P(tl.q, tl.r); if (p.x < -s * 2 || p.y < -s * 2 || p.x > CW + s * 2 || p.y > CH + s * 2) continue;
      const k = key(tl.q, tl.r), t = S.tiles[k]; hexPath(g, p.x, p.y, s * .97);
      /* 12.37.0 fog (Karl): black space with stars — no grey/green wash,
         no terrain, galaxy tint or territory showing through. Explored
         but not currently visible reads exactly like unexplored. */
      if (!t || !vis.has(k)) { g.fillStyle = '#000308'; g.fill();
        for (let i = 0; i < 3; i++) { const a = tileHash(tl.q + i * 7, tl.r - i * 3) * 6.28, d = s * .62 * tileHash(tl.r + i, tl.q - i);
          g.globalAlpha = .35 + .6 * tileHash(tl.q - i, tl.r + i * 5); g.fillStyle = i ? '#dcecff' : '#9deaff';
          const z = Math.max(.8, s * .035); g.fillRect(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, z, z); }
        g.globalAlpha = 1; continue; }
      /* 12.30.0 Phase 2: deep void is ocean (near-black, no board feel),
       * rim shoals read as shallows, galaxy hue tints its continent. */
      if (t.deepVoid) { g.fillStyle = t.shoal != null ? '#0a1a2e' : '#010309'; g.fill(); if (t.t !== 'nebula' && t.t !== 'asteroid') continue; }
      const palette=terrainColor[t.t]||terrainColor.void,shade=g.createLinearGradient(p.x-s*.8,p.y-s,p.x+s*.75,p.y+s);shade.addColorStop(0,palette[0]);shade.addColorStop(1,palette[1]);g.fillStyle=shade;g.fill();
      const galTint = t.gal != null && t.gal >= 0 && S.universeMap ? (S.universeMap.galaxies || []).find(x => x.id === t.gal) : null;
      if (galTint) { g.fillStyle = `hsla(${galTint.hue},80%,55%,.08)`; g.fill(); }
      if (t.o) { g.fillStyle = territoryColor(t.o) + '26'; g.fill(); }
      hexPath(g,p.x,p.y,s*.9);g.strokeStyle='rgba(190,230,255,.26)';g.lineWidth=1;g.stroke();g.beginPath();g.moveTo(p.x-s*.68,p.y-s*.48);g.lineTo(p.x+s*.48,p.y-s*.48);g.strokeStyle='rgba(255,255,255,.09)';g.stroke();
      if(t.t==='nebula'){g.save();hexPath(g,p.x,p.y,s*.86);g.clip();for(let i=0;i<3;i++){const a=tileHash(tl.q+i,tl.r)*6.28,dx=Math.cos(a)*s*.25,dy=Math.sin(a)*s*.22;g.strokeStyle=i%2?'#8ceaff44':'#dda2ff44';g.lineWidth=s*.12;g.beginPath();g.ellipse(p.x+dx,p.y+dy,s*.56,s*.2,a,0,4.8);g.stroke()}g.restore()}
      if (t.t === 'asteroid') { g.save();hexPath(g,p.x,p.y,s*.84);g.clip();for(let i=0;i<5;i++){const a=tileHash(tl.q+i,tl.r)*6.28,d=s*(.15+tileHash(tl.r+i,tl.q)*.48),rr=s*(.07+tileHash(i+9,tl.q+tl.r)*.09),rx=p.x+Math.cos(a)*d,ry=p.y+Math.sin(a)*d;g.fillStyle='#101b29';g.beginPath();g.ellipse(rx+rr*.16,ry+rr*.3,rr,rr*.72,a,0,7);g.fill();g.fillStyle=i%2?'#a8b6c0':'#687a8b';g.beginPath();g.moveTo(rx-rr,ry+rr*.25);g.lineTo(rx-rr*.55,ry-rr*.72);g.lineTo(rx+rr*.48,ry-rr);g.lineTo(rx+rr,ry+rr*.25);g.closePath();g.fill();g.strokeStyle='#e5f4ff55';g.lineWidth=1;g.stroke()}g.restore()}
      if(t.t==='void'){for(let i=0;i<3;i++){const a=tileHash(tl.q+i,tl.r)*6.28,d=s*.55*tileHash(tl.r,tl.q+i);g.fillStyle='#c5e8ff88';g.beginPath();g.arc(p.x+Math.cos(a)*d,p.y+Math.sin(a)*d,Math.max(.8,s*.025),0,7);g.fill()}}
      if (t.t === 'hole') {const gr=g.createRadialGradient(p.x,p.y,1,p.x,p.y,s*.8);gr.addColorStop(0,'#000');gr.addColorStop(.55,'#160d31');gr.addColorStop(1,'#5a45a655');g.fillStyle=gr;g.beginPath();g.arc(p.x,p.y,s*.72,0,7);g.fill();g.save();g.translate(p.x,p.y);g.rotate(T*.5+tl.q);g.strokeStyle='#b99aff';g.lineWidth=1.6;g.beginPath();g.ellipse(0,0,s*.68,s*.23,0,0,5.7);g.stroke();g.strokeStyle='#65dbff99';g.beginPath();g.ellipse(0,0,s*.52,s*.17,.25,2.6,6.1);g.stroke();g.restore();g.fillStyle='#000';g.beginPath();g.arc(p.x,p.y,s*.23,0,7);g.fill();}
      if (t.t === 'beacon') { g.strokeStyle = '#ff647f'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, s * (.4 + (T % 1) * .5), 0, 7); g.stroke(); g.fillStyle = '#ff8a9b'; g.beginPath();g.moveTo(p.x,p.y-s*.46);g.lineTo(p.x+s*.38,p.y);g.lineTo(p.x,p.y+s*.38);g.lineTo(p.x-s*.38,p.y);g.closePath();g.fill(); }
      if (t.t === 'system' && t.s && !colonyAt(tl.q, tl.r) && !S.strongholds.some(z => z.q === tl.q && z.r === tl.r)) { drawPlanet(g,p.x,p.y-s*.08,s*.36,t.s.k,tileHash(tl.q,tl.r)*6);g.fillStyle='#d7f1ff';g.beginPath();g.ellipse(p.x,p.y-s*.08,s*.57,s*.15,-.3,0,7);g.strokeStyle='#8bdcff77';g.lineWidth=1;g.stroke(); if (s >= 42) { g.fillStyle = '#bfe3f5'; g.font = `${Math.max(8, s * .27)}px sans-serif`; g.textAlign = 'center'; g.fillText(t.s.n, p.x, p.y + s * .72); } }
      if(t.refugee){g.fillStyle='#ffd166';g.font=`900 ${Math.max(8,s*.52)}px sans-serif`;g.textAlign='center';g.fillText('⚑',p.x,p.y-s*.45)}if(t.rush){g.strokeStyle='#ffd166';g.lineWidth=Math.max(1,s*.06);g.beginPath();g.arc(p.x,p.y,s*.34,0,Math.PI*2);g.stroke()}if(t.res){const rc={titanium:'#9ee7ff',helium:'#ffe08a',xenocrystal:'#d5a2ff','rare-earth':'#8fffd1'}[t.res]||'#fff';g.save();g.translate(p.x-s*.57,p.y+s*.48);g.shadowColor=rc;g.shadowBlur=s*.28;g.fillStyle='#020711';g.strokeStyle=rc;g.lineWidth=Math.max(1.5,s*.07);g.beginPath();g.arc(0,0,s*.23,0,7);g.fill();g.stroke();g.fillStyle=rc;g.beginPath();g.moveTo(0,-s*.16);g.lineTo(s*.12,0);g.lineTo(0,s*.16);g.lineTo(-s*.12,0);g.closePath();g.fill();g.restore();if(s>=42){g.fillStyle=rc;g.font=`900 ${Math.max(6,s*.17)}px sans-serif`;g.textAlign='center';g.fillText(({titanium:'TI',helium:'HE',xenocrystal:'XE','rare-earth':'RE'})[t.res]||'ORE',p.x-s*.52,p.y+s*.68);}}
      if(t.h)drawHazard(g,p.x,p.y,s,t.h);
      if (t.a) { g.fillStyle = '#ffd166'; g.font = `${s * .6}px sans-serif`; g.textAlign = 'center'; g.fillText('✦', p.x, p.y + s * .2); }
      if(t.special){const col={ancient_knowledge:'#d7b7ff',quantum_spring:'#63eaff',exotic_matter:'#ffd166',gravity_well:'#a78bfa',precursor_beacon:'#9bf6ff',temporal_rift:'#ff8fb1',nanite_cloud:'#8df5b7',energy_nexus:'#ffe08a',forgotten_arsenal:'#ff9b73',bio_sanctuary:'#91e6a2',lost_colony:'#f6d6a8',dark_matter:'#c6a7ff',wormhole:'#7beaff'}[t.special.kind]||'#fff';g.fillStyle=col;g.shadowColor=col;g.shadowBlur=s*.3;g.font=`900 ${s*.42}px sans-serif`;g.textAlign='center';g.fillText('✦',p.x-s*.48,p.y-s*.45);g.shadowBlur=0;}
      if(t.region){const rg={nebula:['☁','#a78bfa'],deadzone:['◉','#ff8fb1'],graveyard:['✧','#ffd166'],ancient:['⌘','#d7b7ff'],stellar_nursery:['✹','#ff9b73'],living:['♧','#91e6a2'],industrial:['⚙','#8df5b7']}[t.region];if(rg){g.fillStyle=rg[1];g.font=`900 ${s*.25}px sans-serif`;g.textAlign='center';g.fillText(rg[0],p.x+s*.48,p.y+s*.42);}}
      if(t.structure){g.fillStyle='#8df5b7';g.font=`900 ${s*.34}px sans-serif`;g.textAlign='center';g.fillText(t.structure.id==='extractor'?'⛏':'⬡',p.x+s*.48,p.y-s*.4);}if(t.infrastructure){g.strokeStyle='#ffd166';g.lineWidth=Math.max(1.5,s*.07);g.beginPath();g.moveTo(p.x-s*.45,p.y+s*.42);g.lineTo(p.x+s*.45,p.y+s*.42);g.stroke();}
      if(t.mine){g.fillStyle='#ffd166';g.font=`900 ${Math.max(8,s*.48)}px sans-serif`;g.textAlign='center';g.fillText('⛏',p.x+s*.28,p.y-s*.28)}if(t.defense){g.fillStyle='#8df5b7';g.font=`900 ${Math.max(8,s*.5)}px sans-serif`;g.textAlign='center';g.fillText('▦',p.x-s*.28,p.y-s*.28)}
    }
    for (const k in S.tiles) { const t = S.tiles[k]; if (!t.o || !vis.has(k)) continue; const { q, r } = SFx.parse(k), p = P(q, r); if (p.x < -s * 2 || p.x > CW + s * 2 || p.y < -s * 2 || p.y > CH + s * 2) continue; g.strokeStyle = territoryColor(t.o); g.lineWidth = 2; for (let i = 0; i < 6; i++) { const d = SFx.DIRS[i], nt = S.tiles[key(q + d[0], r + d[1])]; if (nt && nt.o === t.o) continue; const [a, b] = EDGE[i], A = Math.PI / 180 * (60 * a - 30), B = Math.PI / 180 * (60 * b - 30); g.beginPath(); g.moveTo(p.x + s * .97 * Math.cos(A), p.y + s * .97 * Math.sin(A)); g.lineTo(p.x + s * .97 * Math.cos(B), p.y + s * .97 * Math.sin(B)); g.stroke(); } }
    if (reach) { for (const [k, c] of reach.cost) { if (!c) continue; const { q, r } = SFx.parse(k), p = P(q, r); hexPath(g, p.x, p.y, s * .9); g.fillStyle = 'rgba(99,234,255,.12)'; g.fill(); g.strokeStyle = 'rgba(99,234,255,.55)'; g.lineWidth = 1; g.stroke(); if (s >= 42) { g.fillStyle = 'rgba(190,240,255,.7)'; g.font = `${s * .3}px sans-serif`; g.textAlign = 'center'; g.fillText(c, p.x, p.y + s * .1); } } }
    if (sel && reach && reach.cost.has(key(sel.q, sel.r)) && fleet) { const path = SFx.pathTo(reach, fleet, sel); if (path) { g.strokeStyle = '#ffd166'; g.lineWidth = 3; g.setLineDash([6, 5]); g.beginPath(); const a = P(fleet.q, fleet.r); g.moveTo(a.x, a.y); path.forEach(st => { const p = P(st.q, st.r); g.lineTo(p.x, p.y); }); g.stroke(); g.setLineDash([]); } }
    (S.fleets||[]).filter(u=>u.owner==='terran'&&u.orders?.mode==='patrol'&&(u.orders.route||[]).length>=2).forEach(u=>{const route=u.orders.route;g.save();g.strokeStyle='#65eaffaa';g.lineWidth=Math.max(2,s*.045);g.setLineDash([s*.18,s*.12]);g.beginPath();route.forEach((pt,i)=>{const p=P(pt.q,pt.r);if(i)g.lineTo(p.x,p.y);else g.moveTo(p.x,p.y);});g.stroke();g.setLineDash([]);g.fillStyle='#a8f4ff';route.forEach(pt=>{const p=P(pt.q,pt.r);g.beginPath();g.arc(p.x,p.y,s*.09,0,Math.PI*2);g.fill();});g.restore();});
    ART.drawCrossingArcs(g, (S.newWorld || {}).crossings, (q, r) => P(q, r), s, T, !mapFxEnabled); /* 12.35.0 Phase 7 expedition arcs (phone) */
    // Trade routes are visible strategic infrastructure, not just a number in the empire panel.
    (S.tradeRoutes||[]).forEach(route=>{
      if(!route||!route.a||!route.b||!vis.has(key(route.a.q,route.a.r))||!vis.has(key(route.b.q,route.b.r)))return;
      const a=P(route.a.q,route.a.r),b=P(route.b.q,route.b.r),col=PCOL[(S.players.find(x=>x.id===route.ownerPid)||{color:0}).color]||'#63eaff';
      g.save();g.lineCap='round';g.strokeStyle=route.active?col+'aa':'#8296ad55';g.lineWidth=route.active?Math.max(1.5,s*.075):Math.max(1,s*.035);g.setLineDash(route.active?[]:[s*.16,s*.14]);g.shadowColor=route.active?col:'transparent';g.shadowBlur=route.active&&mapFxEnabled?s*.32:0;g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();g.setLineDash([]);g.shadowBlur=0;
      if(route.active&&mapFxEnabled){const phase=(T*.18)%1,dx=b.x-a.x,dy=b.y-a.y;for(let n=0;n<3;n++){const u=(phase+n/3)%1;g.globalAlpha=.8;g.fillStyle=col;g.beginPath();g.arc(a.x+dx*u,a.y+dy*u,Math.max(1.4,s*.075),0,Math.PI*2);g.fill();}}
      g.restore();
    });
    S.strongholds.filter(sh=>sh.seen&&vis.has(key(sh.q,sh.r))).forEach(sh=>{const p=P(sh.q,sh.r),col=FC[sh.faction]||'#ff647f';g.save();g.globalAlpha=1;g.translate(p.x,p.y);g.shadowColor=col;g.shadowBlur=10;g.fillStyle='#101621';g.strokeStyle=col;g.lineWidth=1.5;g.beginPath();g.moveTo(-s*.52,-s*.28);g.lineTo(-s*.38,-s*.52);g.lineTo(-s*.18,-s*.36);g.lineTo(0,-s*.56);g.lineTo(s*.18,-s*.36);g.lineTo(s*.4,-s*.52);g.lineTo(s*.52,-s*.28);g.lineTo(s*.45,s*.38);g.lineTo(-s*.45,s*.38);g.closePath();g.fill();g.stroke();g.shadowBlur=0;g.fillStyle=col;g.fillRect(-s*.42,-s*.27,s*.84,s*.1);g.fillRect(-s*.1,-s*.15,s*.2,s*.53);g.fillStyle='#eaf8ff';g.fillRect(-s*.045,-s*.31,s*.09,s*.1);g.restore();if(s>=42){g.fillStyle=col;g.font=`700 ${Math.max(8,s*.27)}px sans-serif`;g.textAlign='center';g.fillText(sh.name,p.x,p.y+s*1.05)}});
    if(me?.settlementHint){const h=me.settlementHint,p=P(h.q,h.r);g.save();g.strokeStyle='#ffd166';g.fillStyle='#ffd166';g.shadowColor='#ffd166';g.shadowBlur=14;g.lineWidth=3;g.setLineDash([s*.22,s*.12]);g.beginPath();g.arc(p.x,p.y,s*(.88+.08*Math.sin(T*3)),0,Math.PI*2);g.stroke();g.setLineDash([]);g.font=`900 ${Math.max(8,s*.28)}px sans-serif`;g.textAlign='center';g.fillText('SETTLE',p.x,p.y-s*1.02);g.restore();}
    if(fleet?.unitDesign==='settler'&&fleet.hp>0){const sites=(me.settleSites&&me.settleSites[fleet.id])||[];const pulse=.5+.5*Math.sin(performance.now()/380);
      sites.forEach((st,i)=>{const pt=P(st.q,st.r),near=i===0;g.save();
        if(near){const from=P(fleet.q,fleet.r);g.setLineDash([s*.22,s*.22]);g.strokeStyle='rgba(88,245,160,.75)';g.lineWidth=Math.max(1.5,s*.07);g.beginPath();g.moveTo(from.x,from.y);g.lineTo(pt.x,pt.y);g.stroke();g.setLineDash([]);}
        g.fillStyle=`rgba(88,245,160,${near?.26+.12*pulse:.14})`;g.strokeStyle=near?'#b9ffd9':'#58f5a0';g.lineWidth=Math.max(1.6,s*(near?.1:.06));hexPath(g,pt.x,pt.y,s*(near?.94:.86));g.fill();g.stroke();
        g.fillStyle='#03150d';g.beginPath();g.arc(pt.x+s*.5,pt.y-s*.5,s*.3,0,7);g.fill();g.fillStyle='#b9ffd9';g.font=`900 ${Math.max(9,s*.34)}px sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(String(i+1),pt.x+s*.5,pt.y-s*.49);
        g.restore();});}
    /* 12.32.0: district silhouettes per building type, same art as TV bake */
    Object.entries(S.tiles).forEach(([tk, t]) => { if (!t.cityBuilding || !vis.has(tk)) return; const pos = SFx.parse(tk), p = P(pos.q, pos.r), id = t.cityBuilding.buildingId;
      if (p.x < -s * 2 || p.y < -s * 2 || p.x > CW + s * 2 || p.y > CH + s * 2) return;
      const d = ART.districtArt(id);
      g.save(); hexPath(g, p.x, p.y, s * .94); g.fillStyle = d.color + '30'; g.fill();
      g.strokeStyle = d.color; g.lineWidth = Math.max(1.4, s * .045); g.stroke(); g.restore();
      ART.drawDistrict(g, p.x, p.y, s, id, { level: t.cityBuilding.level || 1, seedQ: pos.q, seedR: pos.r, glow: mapFxEnabled });
      if (s >= 42) { g.fillStyle = '#eafff7'; g.font = `900 ${Math.max(8, s * .2)}px sans-serif`; g.textAlign = 'center'; g.fillText(d.glyph + ' L' + (t.cityBuilding.level || 1), p.x, p.y + s * .78); }
      const tur = t.cityBuilding.turret;
      if (tur) { /* 12.38.0 turret HP bar + tracking line, phone parity with TV */
        if (tur.hp < tur.maxHp) { const w = s * .9; g.fillStyle = 'rgba(2,7,17,.85)'; g.fillRect(p.x - w / 2, p.y - s * .72, w, Math.max(3, s * .09)); g.fillStyle = tur.operational ? '#8df5b7' : '#ff647f'; g.fillRect(p.x - w / 2, p.y - s * .72, w * Math.max(0, tur.hp / tur.maxHp), Math.max(3, s * .09)); }
        if (tur.operational && s >= 14) { const hostile = (S.fleets || []).find(f => f.owner !== 'terran' && f.hp > 0 && dist(pos, f) <= tur.range); if (hostile) { const hp2 = P(hostile.q, hostile.r); g.strokeStyle = '#ff637e'; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x, p.y - s * .3); g.lineTo(hp2.x, hp2.y); g.stroke(); } }
      }
    });

    /* 12.32.0 cities sprawl (phone parity): seeded filler districts +
       light field on neighbouring hexes, tier core, banner name+pips+prod */
    S.colonies.filter(c => vis.has(key(c.q, c.r)) || c.ownerPid === me?.id).forEach(c => { const p = P(c.q, c.r), owner = (S.players.find(x => x.id === c.ownerPid) || {}).color, col = c.ownerPid ? PCOL[owner || 0] : (FC[c.ownerFaction] || '#63eaff');
      if (p.x < -s * 5 || p.y < -s * 5 || p.x > CW + s * 5 || p.y > CH + s * 5) return;
      const sp = ART.sprawlCells(c);
      for (const cell of sp.filler) { const fp = P(cell.q, cell.r);
        if (fp.x < -s * 2 || fp.y < -s * 2 || fp.x > CW + s * 2 || fp.y > CH + s * 2) continue;
        ART.drawDistrict(g, fp.x, fp.y, s * .82, cell.id, { alpha: cell.alpha, seedQ: cell.q, seedR: cell.r }); }
      for (const lt of ART.cityLights(c, mapFxEnabled ? 18 : 8)) {
        g.globalAlpha = lt.alpha * (mapFxEnabled ? .65 + .35 * Math.sin(T * 2.4 + lt.phase) : .8);
        g.fillStyle = lt.warm ? '#ffe2b0' : '#dff4ff';
        g.fillRect(p.x + lt.dx * s, p.y + lt.dy * s, Math.max(1, lt.rad * s * 2), Math.max(1, lt.rad * s * 2)); }
      g.globalAlpha = 1;
      if (mapFxEnabled) for (const tp of ART.trafficSpecks(c, 3, T, false)) {
        g.fillStyle = tp.warm ? '#ffd9a0' : '#cfeaff';
        g.beginPath(); g.arc(p.x + tp.dx * s, p.y + tp.dy * s, Math.max(1, tp.rad * s), 0, 7); g.fill(); }
      drawSettlement(g, p.x, p.y, s * 1.12, col, !!c.capital, c.buildings || [], c.tier || 1, c);
      if (s >= 14 && (s >= 42 || c.capital || (c.tier || 1) >= 4)) {
        const banner = ART.cityBanner(c);
        g.font = `900 ${Math.max(9, s * (s < 42 ? .25 : .3))}px sans-serif`; g.textAlign = 'center';
        const tw = Math.max(s * 2.3, g.measureText(banner.text).width + 14);
        g.fillStyle = 'rgba(2,7,17,.9)'; g.fillRect(p.x - tw / 2, p.y + s * .72, tw, s * .38);
        g.strokeStyle = col; g.lineWidth = 1; g.strokeRect(p.x - tw / 2, p.y + s * .72, tw, s * .38);
        g.fillStyle = '#e9fbff'; g.shadowColor = '#000'; g.shadowBlur = 5;
        g.fillText(banner.text, p.x, p.y + s * 1.02); g.shadowBlur = 0; }
    });
    (S.beacons||[]).filter(b=>vis.has(key(b.q,b.r))||b.ownerPid===me?.id).forEach(b=>{const p=P(b.q,b.r),owner=S.players.find(x=>x.id===b.ownerPid),col=owner?PCOL[owner.color]:'#63eaff';g.save();g.strokeStyle=col;g.shadowColor=col;g.shadowBlur=8;g.lineWidth=2;g.beginPath();g.arc(p.x,p.y,s*.48,0,7);g.stroke();g.fillStyle=col;g.beginPath();g.moveTo(p.x,p.y-s*.45);g.lineTo(p.x+s*.22,p.y);g.lineTo(p.x,p.y+s*.2);g.lineTo(p.x-s*.22,p.y);g.closePath();g.fill();g.restore()});
    // threat rings
    // Owned colonies receive a restrained orbital halo so industrial and trade hubs read at a glance.
    S.colonies.filter(c=>c.ownerPid===me?.id).forEach(c=>{const p=P(c.q,c.r);if(p.x < -s*2||p.y < -s*2||p.x>CW+s*2||p.y>CH+s*2)return;g.save();g.strokeStyle='#63eaff66';g.lineWidth=Math.max(1,s*.035);g.setLineDash([s*.12,s*.1]);g.beginPath();g.arc(p.x,p.y,s*(.78+(mapFxEnabled ? .035*Math.sin(T*2+c.q) : 0)),0,Math.PI*2);g.stroke();g.restore();});
    if (fleet && fleet.hp > 0) S.fleets.concat(S.strongholds.filter(z => z.seen).map(z => ({ ...z, owner: z.faction, hp: z.hp || 1 }))).forEach(f => { if (f.owner === 'terran' || f.noncombatant || (f.hp != null && f.hp <= 0) || !hostileId(f.owner)) return; if (dist(fleet, f) <= fleet.range) { const p = P(f.q, f.r); g.strokeStyle = '#ff647f'; g.lineWidth = 2.5; g.globalAlpha = mapFxEnabled ? .6 + .4 * Math.sin(T * 6) : .8; hexPath(g, p.x, p.y, s * .95); g.stroke(); g.globalAlpha = 1; } });
    const fleetLabels = []; /* 12.39.0 deferred fleet labels: stagger/hide instead of overlap */
    S.fleets.slice().sort((a, b) => (a.owner === 'terran') - (b.owner === 'terran')).forEach(f => {
      const p = P(f.q, f.r), mine = f.id === (me && me.fleetId), col = f.owner === 'terran' ? PCOL[(S.players.find(x => x.id === f.playerId) || { color: 0 }).color] : (FC[f.owner] || '#ff647f'), r = s * (f.type === 'leviathan' ? 1.1 : .62);
      if (f.hp != null && Number.isFinite(Number(f.hp)) && f.hp <= 0) { g.save(); g.strokeStyle = '#9aabba'; g.fillStyle = '#182838'; g.lineWidth = Math.max(2,s*.07); g.beginPath(); g.arc(p.x,p.y,s*.38,0,Math.PI*2); g.fill(); g.stroke(); g.beginPath(); g.moveTo(p.x-s*.24,p.y-s*.24); g.lineTo(p.x+s*.24,p.y+s*.24); g.moveTo(p.x+s*.24,p.y-s*.24); g.lineTo(p.x-s*.24,p.y+s*.24); g.stroke(); g.restore(); return; }
      /* 12.33.0: shared silhouette (leviathan included) + banner with
         HP/shield/status, identical language to the TV. */
      const lod = drawShipModel(g,p.x,p.y,s,col,f.unitDesign||f.design||f.type,f.owner,f.owner==='terran'&&(f.domain==='ground'||!!f.unitDesign));
      if (f.infected) { g.save(); g.strokeStyle = '#5ee8a0'; g.lineWidth = Math.max(2, s * .06); g.setLineDash([4, 3]); g.beginPath(); g.arc(p.x, p.y, s * .82, T * 1.5, T * 1.5 + 5.2); g.stroke(); g.setLineDash([]); g.font = `${Math.max(10, s * .5)}px sans-serif`; g.textAlign = 'center'; g.fillStyle = '#9be15d'; g.fillText('✿', p.x + s * .62, p.y - s * .55); g.restore(); }
      if(f.fort>=3){g.save();g.strokeStyle='#8df5b7';g.lineWidth=Math.max(2,s*.06);g.setLineDash([s*.12,s*.08]);g.beginPath();g.arc(p.x,p.y,s*.9,0,Math.PI*2);g.stroke();g.restore();}
      if (mine) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.globalAlpha = mapFxEnabled ? .5 + .5 * Math.sin(T * 5) : .8; g.beginPath(); g.arc(p.x, p.y, s * .85, 0, 7); g.stroke(); g.globalAlpha = 1; }
      const bannerArt = ART.unitArt(f);
      ART.drawUnitBanner(g, p.x, p.y, lod.r, ART.unitBanner(f, bannerArt), col,
        { effPx: s, deviceScale: 1, alpha: f.cloak ? .5 : 1 });
      if ((f.type === 'leviathan' || f.owner === 'leviathan') && s >= 20) {
        const hp = f.maxHp ? ` · ${Math.max(0, Math.ceil(f.hp))}/${f.maxHp} HP` : '';
        g.font = `900 ${Math.max(11, s * .3)}px sans-serif`; g.textAlign = 'center';
        const label = `✹ VOID LEVIATHAN${hp}`, tw = g.measureText(label).width + 16;
        g.fillStyle = 'rgba(20,2,8,.92)'; g.fillRect(p.x - tw / 2, p.y + s * .78, tw, s * .42);
        g.strokeStyle = '#ff3b5c'; g.lineWidth = 1.5; g.strokeRect(p.x - tw / 2, p.y + s * .78, tw, s * .42);
        g.fillStyle = '#ffd7de'; g.fillText(label, p.x, p.y + s * 1.08); }
      if (f.owner === 'terran' && s >= 42) fleetLabels.push({ text: CW < 520 ? String(f.name).slice(0, 14) : f.name, x: p.x, y: p.y + s * .69, w: s * 1.9, h: s * .34, col, pri: mine ? 3 : f.id === me?.fleetId ? 2 : 1 });
    });
    { const placed = [], cap = CW < 520 ? 8 : 16;
      for (const lb of fleetLabels.sort((a, b) => b.pri - a.pri)) {
        if (placed.length >= cap && lb.pri < 3) break;
        let box = null;
        for (const dy of [0, lb.h + 3, -(lb.h + 3), 2 * (lb.h + 3)]) {
          const r2 = { l: lb.x - lb.w / 2, r: lb.x + lb.w / 2, t: lb.y + dy, b: lb.y + dy + lb.h };
          if (!placed.some(p2 => r2.l < p2.r && r2.r > p2.l && r2.t < p2.b && r2.b > p2.t)) { box = r2; break; }
        }
        if (!box) continue; placed.push(box);
        g.fillStyle = 'rgba(2,7,17,.92)'; g.fillRect(box.l, box.t, lb.w, lb.h);
        g.fillStyle = lb.col; g.font = `900 ${Math.max(9, s * .29)}px sans-serif`; g.textAlign = 'center';
        g.fillText(lb.text, lb.x, box.t + lb.h * .82);
      } }
    if (placementMode) { const city = S.colonies.find(c => c.id === placementMode.cityId);
      if (city) Object.entries(S.tiles).forEach(([tk, t]) => { const pos = SFx.parse(tk);
        if (validBuildingHex(city, placementMode, pos, t)) { const pp = P(pos.q, pos.r);
          /* planner placement preview: ghost of the exact district
             silhouette that will stand there, matching TV art */
          ART.drawDistrict(g, pp.x, pp.y, s, placementMode.buildingId,
            { ghost: true, alpha: .82, seedQ: pos.q, seedR: pos.r, glow: mapFxEnabled }); } }); }
    drawCombatFx(g, s);
    /* Universe chip: which continent you're on + unresolved signals east. */
    if (S.universeMap && S.universeMap.multi) {
      const gals = S.universeMap.galaxies || [], home = gals.find(x => x.role === 'home');
      const signals = gals.filter(x => !x.discovered).length;
      const label = `${(home && home.name || 'HOME GALAXY').toUpperCase()}${signals ? ` · ${signals} UNRESOLVED SIGNAL${signals > 1 ? 'S' : ''} ACROSS THE VOID` : ''}`;
      g.save(); g.font = '800 10px sans-serif'; const w = g.measureText(label).width + 18;
      g.fillStyle = 'rgba(3,13,27,.82)'; g.strokeStyle = 'rgba(111,218,255,.45)'; g.lineWidth = 1;
      g.beginPath(); g.roundRect(8, CH - 34, w, 24, 7); g.fill(); g.stroke();
      g.fillStyle = '#cfeaff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(label, 17, CH - 21); g.restore();
    }
    drawPhoneMinimap();
    { const grp = groupUnits(); if (grp.length > 1) { g.save();
      if (sel) { g.strokeStyle = 'rgba(255,209,102,.55)'; g.lineWidth = 2; g.setLineDash([5, 6]);
        grp.forEach(u => { const a = P(u.q, u.r), b = P(sel.q, sel.r); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }); g.setLineDash([]); }
      grp.forEach(u => { const p = P(u.q, u.r); g.strokeStyle = '#ffd166'; g.lineWidth = Math.max(2, s * .06); g.shadowColor = '#ffd166'; g.shadowBlur = 8;
        g.beginPath(); g.arc(p.x, p.y, s * .92, 0, 7); g.stroke(); });
      g.restore(); } }
    if (sel) { const p = P(sel.q, sel.r); g.strokeStyle = '#ffd166'; g.lineWidth = 3; g.shadowColor = '#ffd166'; g.shadowBlur = 10; hexPath(g, p.x, p.y, s * .98); g.stroke(); g.shadowBlur = 0; }
    if (window.STARFALL_3D) { if (!window.STARFALL_3D.available) window.STARFALL_3D.init('map3d','map','mapwrap'); if (window.STARFALL_3D.available) window.STARFALL_3D.render(S,(q,r)=>P(q,r),{time:T,tileSize:s}); }
  }
  // pointer handling (pan / pinch / tap)
  const pts = new Map(); let drag = null, pinch = null;
  const localPoint = e => { const r=cv.getBoundingClientRect(); return {x:e.clientX-r.left,y:e.clientY-r.top}; };
  cv.addEventListener('pointerdown', e => { e.preventDefault(); cv.setPointerCapture(e.pointerId); const pt=localPoint(e); pts.set(e.pointerId, pt); if (pts.size === 1) drag = { sx: pt.x, sy: pt.y, ox: view.ox, oy: view.oy, moved: false }; else if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), size: view.size }; drag = null; } });
  cv.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; const pt=localPoint(e); pts.set(e.pointerId, pt);
    if (pinch && pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), ns = Math.max(universeFitSize(), Math.min(ART.PHONE_MAX_HEX, pinch.size * d / pinch.d)), cxp = (a.x + b.x) / 2, cyp = (a.y + b.y) / 2, k = ns / view.size; view.ox = cxp - (cxp - view.ox) * k; view.oy = cyp - (cyp - view.oy) * k; view.size = ns; }
    else if (drag) { const dx = pt.x - drag.sx, dy = pt.y - drag.sy; if (Math.hypot(dx, dy) > 7) drag.moved = true; if (drag.moved) { view.ox = drag.ox + dx; view.oy = drag.oy + dy; if (menu) { menu = null; renderRadial(); } } }
  });
  const up = e => { const wasDrag = drag, pt=localPoint(e); pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (wasDrag && !wasDrag.moved && pts.size === 0) tap(pt.x, pt.y, e.shiftKey); if (pts.size === 0) drag = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { pts.delete(e.pointerId); drag = null; pinch = null; });
  // Trackpad/mouse-wheel zoom is anchored to the cursor; touch devices continue to use pinch.
  cv.addEventListener('wheel', e => {
    e.preventDefault(); const pt=localPoint(e), factor=Math.exp(-Math.max(-240,Math.min(240,e.deltaY))*.0015);
    const ns=Math.max(universeFitSize(),Math.min(ART.PHONE_MAX_HEX,view.size*factor)), k=ns/view.size;
    view.ox=pt.x-(pt.x-view.ox)*k; view.oy=pt.y-(pt.y-view.oy)*k; view.size=ns;
  }, {passive:false});
  function tap(x, y, shiftKey) {
    if (!S) return; const h = SFx.fromPixel(x - view.ox, y - view.oy, view.size); if (!SFx.inMap(h.q, h.r)) return;
    if(patrolTargetMode){patrolTargetMode=false;const unit=fleet;if(!unit){toast('Select a unit first.',true);return;}if(h.q===unit.q&&h.r===unit.r){toast('Choose a different hex for the patrol destination.',true);return;}send('unitOrder',{id:unit.id,order:'patrol',route:[{q:unit.q,r:unit.r},{q:h.q,r:h.r}]}).then(r=>{if(r&&r.ok)toast(`PATROL ROUTE SET · ${unit.q},${unit.r} ↔ ${h.q},${h.r}`);renderUnitCommandDock();});return;}
    if(placementMode){const mode=placementMode,city=S.colonies.find(c=>c.id===mode.cityId),tile=tileAt(h.q,h.r);if(!city){placementMode=null;toast('Selected city is no longer available.',true);resize();return;}if(!validBuildingHex(city,mode,h,tile)){toast('Choose a green highlighted hex that meets this building’s placement requirements.',true);return;}send('cityConstruct',{colony:city.id,building:mode.buildingId,q:h.q,r:h.r}).then(r=>{if(r&&r.ok){placementMode=null;$('cancelPlacement')?.classList.add('hidden');toast(`${(S.builds[mode.buildingId]||S.wonderDefs?.[mode.buildingId]||{name:mode.buildingId}).name} constructed in ${city.name}.`);resize();renderInspector();}});return;}
    // A direct tap on an owned unit selects that exact unit, rather than only
    // selecting its hex. Re-rendering the command dock synchronizes its dropdown.
    const unitOnHex = (S.fleets || []).find(u => u.owner === 'terran' && u.playerId === me?.id && u.hp > 0 && !u.embarkedOn && u.q === h.q && u.r === h.r && u.id !== fleet?.id)
      || (S.fleets || []).find(u => u.owner === 'terran' && u.playerId === me?.id && u.hp > 0 && !u.embarkedOn && u.q === h.q && u.r === h.r);
    if (unitOnHex) {
      /* 12.37.0: multi-select mode (or shift-click) toggles group
         membership; a plain tap selects one unit. Either way the
         selected-unit slide-in opens with its orders. */
      const grouping = multiSelectMode || shiftKey;
      if (grouping) {
        if (selectedUnitIds.has(unitOnHex.id) && selectedUnitIds.size > 1) selectedUnitIds.delete(unitOnHex.id);
        else selectedUnitIds.add(unitOnHex.id);
      } else { selectedUnitIds = new Set([unitOnHex.id]); multiSelectMode = false; }
      send('selectFleet', { id: unitOnHex.id }).then(r => {
        if (!r || !r.ok) return;
        const selectedUnit = (S.fleets || []).find(u => u.id === unitOnHex.id) || unitOnHex;
        fleet = selectedUnit;
        lastActiveFleetId = selectedUnit.id;
        sel = { q: selectedUnit.q, r: selectedUnit.r };
        menu = { q: selectedUnit.q, r: selectedUnit.r };
        render();
        openDrawer('right', 'unitCommandDock');
        navigator.vibrate && navigator.vibrate(12);
      });
      return;
    }
    const same = menu && menu.q === h.q && menu.r === h.r; sel = h; renderInspector(); socket.emit('cursor', { q: h.q, r: h.r }); navigator.vibrate && navigator.vibrate(8);
    menu = same ? null : { q: h.q, r: h.r }; renderRadial(); renderActions(); renderUnitCommandDock();
    const tappedCity = colonyAt(h.q, h.r); if (tappedCity && tappedCity.ownerPid === me?.id) openCityDrawer(tappedCity.id);
  }
  addEventListener('keydown',e=>{if(e.key==='Escape'&&placementMode){placementMode=null;$('cancelPlacement')?.classList.add('hidden');resize();toast('Building placement cancelled.');}});
  const zoom = k => { if (menu) { menu = null; renderRadial(); } const ns = Math.max(universeFitSize(), Math.min(ART.PHONE_MAX_HEX, view.size * k)), c = { x: CW / 2, y: CH / 2 }, kk = ns / view.size; view.ox = c.x - (c.x - view.ox) * kk; view.oy = c.y - (c.y - view.oy) * kk; view.size = ns; };
  $('zin').onclick = () => zoom(1.25); $('zout').onclick = () => zoom(.8); $('center').onclick = () => { if (fleet) { centerOn(fleet.q, fleet.r); sel = { q: fleet.q, r: fleet.r }; menu = { q: fleet.q, r: fleet.r }; renderInspector(); renderRadial(); } };
  $('cancelPlacement')?.addEventListener('click',()=>{placementMode=null;$('cancelPlacement').classList.add('hidden');resize();toast('Building placement cancelled.');});
  { const mmBtn = $('phoneMinimapBtn'); let holdT = 0, held = false;
    if (mmBtn && mmBtn.addEventListener) {
      mmBtn.addEventListener('pointerdown', e => { held = false; clearTimeout(holdT);
        holdT = setTimeout(() => { held = true; universeView(); toast('Universe view — tap the minimap or pinch in to return to your galaxy.'); }, 520); });
      const endHold = () => clearTimeout(holdT);
      mmBtn.addEventListener('pointerup', endHold);
      mmBtn.addEventListener('pointercancel', endHold);
      mmBtn.addEventListener('pointerleave', endHold);
      mmBtn.addEventListener('contextmenu', e => e.preventDefault());
      mmBtn.addEventListener('click', e => {
        if (held) { held = false; return; } /* long-press already fired */
        const r = mmBtn.getBoundingClientRect();
        if (r.width && e.clientX != null) minimapJumpPhone((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      });
    } }
  $('tileGuide').onclick = () => openSheet('GALAXY MAP · HEX & ICON GUIDE', `<div class="tile-guide"><h3>SPACE & TERRAIN</h3><div><b>✦ Star System</b><span>Contains a star and a planetary system. Survey, colonize, investigate or exploit it when available.</span></div><div><b>◌ Open Space</b><span>Normal travel space. Usually the lowest movement cost.</span></div><div><b>☁ Nebula</b><span>Clouds of gas and dust. May increase movement cost and interfere with sensors.</span></div><div><b>▧ Asteroid Field</b><span>Rocky debris. Usually costs extra movement and may conceal resources or hazards.</span></div><div><b>◉ Singularity / Black Hole</b><span>Impassable on ordinary routes. Advanced discoveries or special technology may alter access.</span></div><div><b>⌁ Beacon / Derelict</b><span>A signal or abandoned structure. Investigate to reveal its story, reward or danger.</span></div><h3>MAP OVERLAYS & MARKERS</h3><div><b>Blue outline / number</b><span>Reachable movement hex and movement cost for the selected unit.</span></div><div><b>Gold outline</b><span>Your currently selected hex.</span></div><div><b>Red outline</b><span>Hostile contact or attackable threat.</span></div><div><b>Colored border</b><span>Territory ownership. The color identifies the controlling civilization.</span></div><div><b>Green square / building marker</b><span>A placed city district or wonder. Select the hex to inspect its building and level.</span></div><div><b>Green placement outlines</b><span>Open hexes where the selected city can place a new district. Only that city’s territorial radius is valid.</span></div><div><b>⚠ Hazard</b><span>Environmental danger such as ion storms, debris, radiation or gravity shear.</span></div><div><b>✧ Special tile</b><span>Rare hidden perk, anomaly, precursor site or other one-time discovery. Entering it can trigger its effect.</span></div><h3>UNIT & COMMAND ICONS</h3><div><b>➤ Move</b><span>Move to a reachable hex using the unit’s remaining movement points.</span></div><div><b>🧭 Plot Long Course</b><span>Path to a distant hex: travel automatically and pause only for an enemy or special discovery.</span></div><div><b>⚔ Attack</b><span>Attack a hostile target within weapon range; consumes an action point.</span></div><div><b>⌖ Scan / Survey</b><span>Reveal nearby space or conduct a specialist frontier survey.</span></div><div><b>✚ Repair</b><span>Restore hull or shields when the unit and current rules permit.</span></div><div><b>▦ Fortify</b><span>Standing order: spend two turns building a fortified camp, then hold position for extra defense when attacked.</span><div><b>🧭 Auto Explore</b><span>Standing order: explore automatically until a special discovery or hostile contact is found, then pause for your command.</span></div><div><b>↔ Patrol</b><span>Standing order: patrol between the unit’s current hex and a destination you tap on the map.</span></div><div><b>⚠ Alert</b><span>Standing order: hold this hex; only request your attention when an enemy enters detection range.</span></div><div><b>ⓘ Info</b><span>Open the selected hex’s detailed inspector.</span></div><div><b>📍 Ping</b><span>Mark a location for the shared TV map and other players.</span></div><p class="guide-note">Fog is black space with stars: hexes you cannot currently see show nothing. Multi-select: UNIT CMD (under GUIDE) → MULTI-SELECT, tap your units, then tap a destination and MOVE GROUP / PLOT GROUP — the group forms around that hex. One unit occupies one hex: units cannot stack, and embarked cargo travels inside its carrier without occupying a separate map hex. One building or installation occupies one hex; no duplicate structures can be placed on the same hex. Tap any hex anywhere on the galaxy map to inspect it, even when it is outside current movement range. Drag to pan, pinch or use the zoom buttons to change scale. Larger hexes reveal more labels and details.</p></div>`);
  new ResizeObserver(resize).observe(cv); addEventListener('resize', resize);

  /* ───────── inspector + actions ───────── */
  function advance(target) {
    if (!reach) return; let best = null, bd = 99;
    for (const [k, c] of reach.cost) { if (!c) continue; const p = SFx.parse(k), d = dist(p, target); if (d < bd || (d === bd && best && c < reach.cost.get(key(best.q, best.r)))) { bd = d; best = p; } }
    if (best && bd < dist(fleet, target)) send('move', best); else toast('No clear route closer to that target.', true);
  }
  function plotLongCourse(goal) {
    if (!fleet || !me || me.ready || fleet.mp < 1) return toast('No movement points available for this course.', true);
    const occupied = new Set();
    S.fleets.forEach(x => { if (x.id !== fleet.id && x.hp > 0 && x.owner !== 'terran') occupied.add(key(x.q,x.r)); });
    S.strongholds.forEach(x => occupied.add(key(x.q,x.r)));
    const warp = !!(me.techTree?.warp?.owned);
    const costFn = (q,r) => { const tile=S.tiles[key(q,r)]; if(!tile)return 1; if(tile.t==='hole'||occupied.has(key(q,r)))return Infinity; return warp&&['nebula','asteroid'].includes(tile.t)?1:(SFx.COST[tile.t]||1); };
    const route = SFx.dijkstra(fleet,costFn,9999), path = SFx.pathTo(route,fleet,goal);
    if(!path) return toast('No navigable route to that destination. A singularity or blocked hex may be in the way.',true);
    let spent=0, endpoint=null;
    for(const step of path){const c=costFn(step.q,step.r);if(spent+c>fleet.mp)break;spent+=c;endpoint=step;}
    if(!endpoint) return toast('The first leg is blocked or costs more movement than remains.',true);
    openSheet('LONG-RANGE COURSE',`<div class="course-summary"><b>DESTINATION · ${goal.q}, ${goal.r}</b><p>${path.length} hexes · ${route.cost.get(key(goal.q,goal.r))} total movement cost. This leg covers ${spent} movement and ends at <b>${endpoint.q}, ${endpoint.r}</b>.</p><p>Long courses are completed in legs. Reopen the destination after each cycle to continue; this prevents the fleet from blindly crossing newly revealed hazards.</p><button id="courseLeg" class="primary">MOVE FIRST LEG · ${spent} MP</button></div>`);
    $('courseLeg').onclick=async()=>{const result=await send('move',{q:endpoint.q,r:endpoint.r,unitId:fleet.id});if(result?.ok)$('sheet').classList.add('hidden');};
  }
  /* ───────── tap-a-hex radial menu ───────── */
  const ABICON = { broadside: '✹', overload: '⚡', rift: '✺', cloak: '◐', repair: '❇', deepscan: '◎' };
  function tileActions(h) {
    const out = []; if (!fleet || !me || !S) return out;
    const k = key(h.q, h.r), t = tileAt(h.q, h.r) || null, col = colonyAt(h.q, h.r), ap = fleet.ap, ab = me.ability;
    const locked = me.ready || fleet.hp <= 0 || S.resolving || S.phase !== 'play', here = fleet.q === h.q && fleet.r === h.r;
    if (!locked) {
      if (groupUnits().length > 1 && !here) {
        out.push({ icon: '➤', label: 'MOVE GROUP HERE', primary: true, run: () => groupOrder('move', h) });
        out.push({ icon: '🧭', label: 'PLOT GROUP HERE', primary: true, run: () => groupOrder('plot', h) });
      }
      if(S.fleets.some(x=>x.hp>0&&x.owner!=='terran'&&dist(x,fleet)<=2)) out.push({icon:'⚔',label:'TACTICAL ENGAGEMENT',primary:true,danger:true,run:()=>socket.emit('battle:request',{fleetId:fleet.id},r=>{if(!r||!r.ok)toast(r&&r.error||'Tactical engagement unavailable.',true);else toast('Tactical encounter deployed to the TV command display.');})});
      S.fleets.filter(x => x.owner === 'terran' && x.playerId === me.id && x.hp > 0 && x.id !== fleet.id && x.q === h.q && x.r === h.r).forEach(x => out.push({ icon: '◈', label: 'SELECT ' + x.type.toUpperCase(), primary: true, run: () => send('selectFleet', { id: x.id }) }));
      if (reach && reach.cost.has(k) && reach.cost.get(k) > 0) out.push({ icon: '➤', label: 'MOVE ' + reach.cost.get(k), primary: true, run: () => send('move', { q: h.q, r: h.r, unitId: fleet.id }) });
      if (!here && !reach?.cost.has(k) && t && fleet.mp > 0) out.push({ icon: '🧭', label: 'PLOT LONG COURSE', primary: true, run: () => plotLongCourse(h) });
      if (col && col.ownerPid === me.id) out.push({ icon: '🏙', label: 'CITY · OPEN', primary: true, run: () => openCityDrawer(col.id) });
      (fleet.unitDesign === 'settler' ? [] : foesAt(h.q, h.r).filter(f => hostileId(f.fid))).forEach(f => {
        const d = dist(fleet, f.e);
        if (d <= fleet.range) { const pr = previewFor(fleet.id, f.id, f.kind); out.push({ icon: '⚔', label: pr ? `ATTACK · ${pr.attackStrength}v${pr.defenseStrength} ${pr.verdict.split(' ')[0]}` : 'ATTACK', danger: true, primary: true, disabled: ap < 1, run: () => send('attack', { kind: f.kind, id: f.id, unitId: fleet.id }) }); }
        else out.push({ icon: '⇢', label: 'ADVANCE', run: () => advance(f.e) });
        const rng = { broadside: fleet.range, overload: 2, rift: 3 }[ab.id];
        if (rng && d <= rng) out.push({ icon: ABICON[ab.id], label: ab.name.toUpperCase().slice(0, 9), danger: true, disabled: ap < 1 || me.energy < ab.cost, run: () => send('ability', { kind: f.kind, id: f.id }) });
      });
      if (here) {
        const claimPid=t&&t.o&&t.o.startsWith('player:')?t.o.slice(7):null, hostileClaim=claimPid?(me.relations||[]).some(r=>r.id===claimPid&&r.status==='war'):hostileId(t&&t.o); const canColonize = fleet.unitDesign === 'settler' && t && t.t === 'system' && !col && !S.strongholds.some(z => z.q === h.q && z.r === h.r) && (!t.o || t.o==='terran' || t.o==='player:'+me.id || hostileClaim) ;
        out.push({ icon: '⌖', label: 'SCAN', disabled: ap < 1, run: () => send('scan') });
        if (fleet.unitDesign === 'explorer' || fleet.unitDesign === 'scout' || fleet.unitDesign === 'rangers') out.push({ icon:'⌖', label:'FRONTIER SURVEY', primary:true, disabled:ap<1, run:()=>send('survey') });
        if (fleet.unitDesign === 'defense_engineer' && t && t.o === 'player:'+me.id && !t.defense) out.push({icon:'▦',label:'BUILD DEFENSE PLATFORM',primary:true,disabled:ap<1,run:()=>send('buildDefense')});
        if (['beacon_tender','engineer'].includes(fleet.unitDesign) && t && (!t.o || t.o === 'player:'+me.id) && !S.beacons?.some(b=>b.q===h.q&&b.r===h.r)) out.push({icon:'⌁',label:'PLANT COMMUNICATIONS BEACON',primary:true,disabled:ap<1,run:()=>send('plantBeacon')});
        if (canColonize) out.push({ icon: '⌂', label: 'FOUND SETTLEMENT', primary: true, disabled: ap < 1 || !canPay(colonizeCost(), true), run: () => send('colonize', { unitId: fleet.id }) });
        if (col && me.class === 'Merchant' && col.ownerPid === me.id) out.push({ icon: '⇄', label: 'TRADE LANE', primary: true, disabled: ap < 1, run: () => openTradeRoute() });
        if (t && (t.a || t.t === 'beacon')) out.push({ icon: '✦', label: 'INVESTIG.', primary: true, disabled: ap < 1, run: () => send('investigate') });
        out.push({ icon: '✚', label: 'REPAIR', disabled: ap < 1, run: () => send('repair') });
        if (!['broadside', 'overload', 'rift'].includes(ab.id)) out.push({ icon: ABICON[ab.id], label: ab.name.toUpperCase().slice(0, 9), disabled: ap < 1 || me.energy < ab.cost, run: () => send('ability') });
        out.push({ icon: '⌬', label: 'RESEARCH', disabled: ap < 1 || wallet().alloys < 8 || wallet().crystals < 3, run: () => send('contribute') });
      }
    }
    out.push({ icon: 'ⓘ', label: 'INFO', run: () => openInfo(h) });
    out.push({ icon: '📍', label: 'PING', run: () => { socket.emit('ping', { q: h.q, r: h.r }); sfx('ping'); toast('Pinged on the big screen.'); } });
    return out;
  }
  function openInfo(h) {
    const keep = sel; sel = h; renderInspector(); const box = document.createElement('div'); box.innerHTML = $('inspector').innerHTML; box.querySelectorAll('button').forEach(b => b.remove());
    sel = keep; openSheet('HEX ' + h.q + ',' + h.r, box.innerHTML); renderInspector();
  }
  function renderRadial() {
    const el = $('radial'), wrap = document.querySelector('.mapwrap'); if (!menu || !S || !fleet || !me) { el.innerHTML = ''; el.classList.add('hidden'); wrap?.classList.remove('has-location-menu'); return; }
    const acts = tileActions(menu);
    acts.sort((a, b) => (b.primary ? 1 : 0) - (a.primary ? 1 : 0));
    el.innerHTML = `<section class="map-action-menu" role="group" aria-label="Actions for selected map location"><div class="map-action-heading"><div><b>LOCATION ACTIONS</b><span>Choose what to do here</span></div><button type="button" class="map-action-close" aria-label="Close location actions">✕</button></div><div class="map-action-grid">` + acts.map((a, i) => `<button class="map-action ${a.primary ? 'primary' : ''} ${a.danger ? 'danger' : ''}" data-i="${i}" ${a.disabled ? 'disabled' : ''}><b>${a.icon}</b><span>${a.label}</span></button>`).join('') + `</div></section>`;
    el.classList.remove('hidden'); wrap?.classList.add('has-location-menu');
    el.querySelector('.map-action-close').onclick = e => { e.stopPropagation(); menu = null; renderRadial(); };
    el.querySelectorAll('.map-action').forEach(b => b.onclick = e => { e.stopPropagation(); const a = acts[+b.dataset.i]; menu = null; renderRadial(); a.run(); });
  }
  /* full-screen map */
  const wrap = document.querySelector('.mapwrap');
  function setFull(on) { wrap.classList.toggle('full', on); document.body.style.overflow = on ? 'hidden' : ''; menu = null; renderRadial(); setTimeout(() => { resize(); if (fleet) centerOn(fleet.q, fleet.r); }, 60); }
  $('full').onclick = () => setFull(!wrap.classList.contains('full')); $('mhClose').onclick = () => setFull(false);
  function updateMapHud() {
    if (!fleet || !me) return; const pips = (n, on, cls) => `<span class="mhp ${cls || ''}">${Array.from({ length: n }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</span>`;
    $('mhStat').innerHTML = `<span>❤ <b>${fleet.hp}</b>/${fleet.maxHp}</span><span>🛡 <b>${fleet.shield}</b></span><span>⚡ <b>${me.energy}</b></span><span>MOVE ${pips(fleet.move, fleet.mp)}</span><span>ACT ${pips(2, fleet.ap, 'ap')}</span>`;
  }

  function renderUnitCommandDock(){
    const el=$('unitCommandDock');if(!el||!S||!me)return;
    const units=(S.fleets||[]).filter(u=>u.owner==='terran'&&u.playerId===me.id&&u.hp>0&&!u.embarkedOn);
    if(!units.length){el.innerHTML='';return;}
    const current=units.find(u=>u.id===fleet?.id)||units[0],order=current.orders?.mode||'none';
    const transports=units.filter(u=>(u.cargoCapacity||0)>0&&dist(u,current)<=1&&u.cargoCount<(u.cargoCapacity||0));
    const cargo=current.cargoManifest||[];
    const adjacent=sel&&dist(current,sel)===1&&S.tiles[key(sel.q,sel.r)]?.t!=='hole'&&!units.some(u=>u.id!==current.id&&u.q===sel.q&&u.r===sel.r);
    const roleOf=u=>u.unitDesign==='settler'?'\u2302 SETTLER':u.id===me.fleetId?'★ CAPTAIN':/commander/i.test(u.name||'')?'\u25c6 COMMANDER':String(u.unitDesign||u.name||'UNIT').replace(/_/g,' ').toUpperCase().slice(0,18);
    pruneGroup();
    const grp=groupUnits();
    const groupBlock=units.length>1?`<div class="ucd-group"><b>GROUP · ${grp.length} SELECTED</b><span>${multiSelectMode?'Tap your units on the map (or chips below) to add/remove them, then tap a destination hex.':'Gold rings mark the group. Units form around the destination hex — one unit per hex, no stacking.'}${sel?` Destination: ${sel.q},${sel.r}.`:''}</span><div class="ucd-group-btns"><button type="button" id="ucdMulti" class="${multiSelectMode?'active':''}" aria-pressed="${multiSelectMode}">${multiSelectMode?'✓ MULTI-SELECT ON':'＋ MULTI-SELECT'}</button><button type="button" id="ucdGroupMove" ${grp.length<2||!sel?'disabled':''}>➤ MOVE GROUP TO ${sel?sel.q+','+sel.r:'HEX'}</button><button type="button" id="ucdGroupPlot" ${grp.length<2||!sel?'disabled':''}>🧭 PLOT GROUP TO ${sel?sel.q+','+sel.r:'HEX'}</button><button type="button" id="ucdGroupClear" ${grp.length<2?'disabled':''}>✕ CLEAR GROUP</button></div></div>`:'';
    const chipBar=units.length>1?`<div class="ucd-chips" role="tablist" aria-label="Your units">${units.map(u=>`<button type="button" role="tab" class="ucd-chip ${u.id===current.id?'on':''} ${selectedUnitIds.has(u.id)?'in-group':''}" data-unit-chip="${esc(u.id)}" aria-selected="${u.id===current.id}"><b>${selectedUnitIds.has(u.id)?'✓ ':''}${roleOf(u)}</b><i>${u.mp||0}/${u.move||0}</i></button>`).join('')}</div>`:'';
    const nearSites=current.unitDesign==='settler'?((me.settleSites&&me.settleSites[current.id])||[]):[];
    const siteBlock=current.unitDesign==='settler'?`<div class="ucd-sites"><small>${nearSites.length?'NEAREST PLACES TO FOUND A SETTLEMENT':'NO CHARTED SETTLEMENT SITE IN REACH \u00b7 EXPLORE FURTHER'}</small>${nearSites.slice(0,3).map((st,i)=>`<button type="button" data-site="${st.q},${st.r}" class="${i===0?'near':''}"><b>${i+1}</b><span>${esc(st.name)}</span><em>${st.here?'YOU ARE HERE':st.turns+(st.turns===1?' cycle':' cycles')}</em></button>`).join('')}</div>`:'';
    const promoBlock=(current.pendingPromotion>0)?`<div class="ucd-group"><b>★ PROMOTION READY · ${esc(current.name)}</b><span>Combat XP ${current.xp||0} · rank ${current.combatRank||0}. Choose one — permanent.</span><div class="ucd-group-btns">${(current.promotionOptions||[]).map(o=>`<button type="button" data-promotion="${esc(o.id)}" title="${esc(o.desc)}">★ ${esc(o.name.toUpperCase())}</button>`).join('')}</div></div>`:((current.xp||0)>0?`<div class="ucd-hint">⚔ ${esc(current.combatClass||'melee').toUpperCase()} · COMBAT XP ${current.xp} · RANK ${current.combatRank||0}${current.xpNext?` · NEXT PROMOTION AT ${current.xpNext} XP`:''}${(current.promotions||[]).length?` · ${(current.promotions||[]).join(', ')}`:''}</div>`:'');
    el.innerHTML=`<div class="ucd-head"><b>UNIT COMMAND</b><span>${esc(current.unitDesign==='settler'?'SETTLER CONVOY · FOUND YOUR HOME':current.name)} · ${current.mp||0}/${current.move||0} MOVE · ${esc(order.replace('_',' ').toUpperCase())}</span><select id="ucdUnit" aria-label="Select a unit to command">${units.map(u=>`<option value="${esc(u.id)}" ${u.id===current.id?'selected':''}>${esc(u.unitDesign==='settler'?'SETTLER CONVOY':u.name)} · ${u.q},${u.r}</option>`).join('')}</select>${!me.civ?.cities&&units.some(u=>u.unitDesign==='settler')?'<button id="selectSettler" type="button" class="ucd-settler">⌂ SELECT SETTLER TO FOUND HOME</button>':''}</div>${groupBlock}${promoBlock}${chipBar}${siteBlock}<div class="ucd-actions"><button data-ucd-order="alert" class="${order==='alert'?'active':''}">⚠ ALERT</button><button data-ucd-order="patrol" class="${order==='patrol'?'active':''}">↔ PATROL</button><button data-ucd-order="auto_explore" class="${order==='auto_explore'?'active':''}">🧭 AUTO EXPLORE</button><button data-ucd-order="fortify" class="${order==='fortify'?'active':''}" title="Two turns to establish a defensive camp">▦ FORTIFY · 2 TURNS</button><button data-ucd-order="engage" class="${order==='engage'?'active':''}" title="Close with the hostile on the selected hex and attack; never pauses for contact">⚔ ENGAGE SELECTED HEX</button><button data-ucd-order="path" class="${order==='path'?'active':''}" title="Travel to selected hex; pause for enemies or discoveries">➤ PATH TO SELECTED HEX</button><button data-ucd-order="none">■ STOP</button></div>${current.domain==='ground'&&transports.length?`<div class="ucd-transport"><select id="ucdTransport">${transports.map(t=>`<option value="${esc(t.id)}">${esc(t.name)} · ${t.cargoCount||0}/${t.cargoCapacity}</option>`).join('')}</select><button id="ucdLoad">LOAD ABOARD</button></div>`:''}${current.cargoCapacity?`<div class="ucd-transport"><span>CARGO ${(current.cargoCount||0)}/${current.cargoCapacity}</span>${cargo.length?`<select id="ucdCargo">${cargo.map(u=>`<option value="${esc(u.id)}">${esc(u.name)}</option>`).join('')}</select><button id="ucdDeploy" ${adjacent?'':'disabled'}>DEPLOY TO SELECTED HEX</button>`:'<small>Transport is empty. Embark ground units on the same hex.</small>'}</div>`:''}${patrolTargetMode?'<div class="ucd-hint">TAP A DESTINATION HEX TO SET A TWO-POINT PATROL ROUTE.</div>':''}`;
    el.querySelector('#ucdMulti')?.addEventListener('click',()=>{multiSelectMode=!multiSelectMode;if(multiSelectMode&&fleet)selectedUnitIds.add(fleet.id);toast(multiSelectMode?'Multi-select on: tap your units to build the group, then tap a destination hex.':'Multi-select off.');renderUnitCommandDock();});
    el.querySelectorAll('[data-promotion]').forEach(b=>b.addEventListener('click',async()=>{const r=await send('choosePromotion',{unitId:current.id,promotion:b.dataset.promotion});if(r?.ok){toast('★ Promotion chosen.');renderUnitCommandDock();}}));
    el.querySelector('#ucdGroupMove')?.addEventListener('click',()=>groupOrder('move',sel));
    el.querySelector('#ucdGroupPlot')?.addEventListener('click',()=>groupOrder('plot',sel));
    el.querySelector('#ucdGroupClear')?.addEventListener('click',()=>{selectedUnitIds=new Set(fleet?[fleet.id]:[]);multiSelectMode=false;renderUnitCommandDock();});
    el.querySelectorAll('[data-unit-chip]').forEach(b=>b.addEventListener('click',()=>{
      if(multiSelectMode){const id=b.dataset.unitChip;if(selectedUnitIds.has(id)&&selectedUnitIds.size>1)selectedUnitIds.delete(id);else selectedUnitIds.add(id);renderUnitCommandDock();return;}
      selectedUnitIds=new Set([b.dataset.unitChip]);
      const sel=el.querySelector('#ucdUnit');if(sel){sel.value=b.dataset.unitChip;sel.dispatchEvent(new Event('change'));}}));
    el.querySelectorAll('[data-site]').forEach(b=>b.addEventListener('click',()=>{const [q,r]=b.dataset.site.split(',').map(Number);const st={q,r};if(q===fleet.q&&r===fleet.r)return toast('You are already on this system. Choose FOUND SETTLEMENT.');if(reach&&reach.cost.has(key(q,r))&&reach.cost.get(key(q,r))<=(fleet.mp||0))send('move',st);else plotLongCourse(st);}));
    el.querySelector('#selectSettler')?.addEventListener('click',()=>{const u=units.find(x=>x.unitDesign==='settler');if(u)el.querySelector('#ucdUnit').value=u.id,el.querySelector('#ucdUnit').dispatchEvent(new Event('change'));});
    el.querySelector('#ucdUnit')?.addEventListener('change',async e=>{if(!multiSelectMode)selectedUnitIds=new Set([e.target.value]);const r=await send('selectFleet',{id:e.target.value});if(r?.ok){const u=units.find(x=>x.id===e.target.value);fleet=u;lastActiveFleetId=u.id;sel={q:u.q,r:u.r};centerOn(u.q,u.r);render();}});
    el.querySelectorAll('[data-ucd-order]').forEach(b=>b.onclick=async()=>{const mode=b.dataset.ucdOrder;if(mode==='patrol'){patrolTargetMode=true;toast('PATROL: tap a destination hex on the map.');renderUnitCommandDock();return;}patrolTargetMode=false;if((mode==='path'||mode==='engage')&&!sel){toast('Select a destination hex on the map first.',true);return;}const foe=mode==='engage'?(S.fleets||[]).find(f=>f.hp>0&&f.owner!=='terran'&&f.q===sel.q&&f.r===sel.r):null;const r=await send('unitOrder',{id:current.id,order:mode,...(mode==='path'||mode==='engage'?{q:sel.q,r:sel.r,...(foe?{targetId:foe.id}:{})}:{})});if(r?.ok){toast(mode==='none'?'Standing order cleared.':mode==='engage'?'Engage order set. Unit will close and attack without pausing for contact.':mode==='path'?'Path set. Unit will travel until it arrives, finds a special tile or detects an enemy.':mode==='fortify'?'Fortify order set. The defensive camp takes two turns to complete.':`${mode.replace('_',' ').toUpperCase()} order assigned.`);renderUnitCommandDock();}});
    el.querySelector('#ucdLoad')?.addEventListener('click',async()=>{const r=await send('loadUnit',{unitId:current.id,carrierId:el.querySelector('#ucdTransport').value});if(r?.ok)toast('Unit embarked. Select the transport to move it.');});
    el.querySelector('#ucdDeploy')?.addEventListener('click',async()=>{if(!sel||!adjacent)return toast('Select an adjacent open hex first.',true);const r=await send('deployUnit',{carrierId:current.id,unitId:el.querySelector('#ucdCargo').value,q:sel.q,r:sel.r});if(r?.ok)toast('Ground unit deployed.');});
  }
  function renderInspector() {
    const el = $('inspector'); if (!S) return; if (!sel) { el.innerHTML = '<div class="ph">SELECTED HEX</div><div class="meta" style="color:var(--muted);font-size:.8rem">Tap any hex on the map to inspect it, move, or attack.</div>'; return; }
    const k = key(sel.q, sel.r), t = S.tiles[k], col = colonyAt(sel.q, sel.r), foes = foesAt(sel.q, sel.r).filter(x => vis(k) || true);
    if (!t) { el.innerHTML = `<div class="ph">UNCHARTED SPACE</div><div class="meta" style="color:var(--muted)">Unknown. Scan or move closer to reveal it.</div>${reach && reach.cost.has(k) ? `<div class="row"><button id="mv" class="primary">MOVE HERE · ${reach.cost.get(k)} MOVE</button></div>` : ''}`; bindInspector(); return; }
    const sysName = t.s ? t.s.n : TNAME[t.t], rows = [];
    let meta = TNAME[t.t] + (t.s && t.t === 'system' ? ` · ${S.kinds[t.s.k] || t.s.k}` : '') + (t.o ? ` · ${t.o === 'terran' ? 'YOUR TERRITORY' : (S.factions.find(f => f.id === t.o) || { name: t.o.startsWith('player:') ? ((S.players.find(p=>p.id===t.o.slice(7))||{}).name || 'RIVAL CIVILIZATION') : t.o }).name.toUpperCase()}` : '');
    let chips = ''; if (t.r !== undefined && ['asteroid', 'system'].includes(t.t)) chips += `<span class="chip ${t.r > 0 ? 'gold' : 'red'}">${t.r > 0 ? 'RICHNESS ' + t.r : 'DEPLETED'}</span>`; if (t.res && vis(k)) chips += `<span class="chip ${t.resStock===0?'red':'gold'}">◈ RESOURCE TILE · ${esc(t.res.toUpperCase())} · ${t.resStock===0?'DEPLETED':(t.resStock??'AVAILABLE')+' LEFT'}</span>`; if (t.h) chips += `<span class="chip hazard">⚠ ${HNAME[t.h] || 'TERRAIN HAZARD'} · SHIELDS TAKE THE HIT FIRST</span>`; if (t.a) chips += '<span class="chip gold">ANOMALY ✦</span>'; if(t.mine)chips+=`<span class="chip gold">⛏ ${esc(t.mine.res||t.res||'RESOURCE').toUpperCase()} MINE · LV ${t.mine.level||1}</span>`;if(t.structure?.id==='extractor')chips+=`<span class="chip green">⛏ ${esc(t.structure.mineType||'RESOURCE MINE').toUpperCase()} · ${t.o===`player:${me.id}`?'IN YOUR TERRITORY':'OUTSIDE YOUR TERRITORY'}</span>`;if(t.infrastructure)chips+=`<span class="chip gold">⇢ SUPPLY LINE</span>`;if(t.region)chips+=`<span class="chip">${esc(t.region.replaceAll('_',' ').toUpperCase())} REGION</span>`;if(t.structure)chips+=`<span class="chip gold">🏗 ${esc((S.builds[t.structure.id]||{name:t.structure.id}).name.toUpperCase())}</span>`;if(t.structure?.id==='extractor')chips+=`<span class="chip green">⛏ ${esc(t.structure.mineType||'RESOURCE MINE').toUpperCase()} · ${t.o===`player:${me.id}`?'CONNECTED TO YOUR TERRITORY':'NOT IN YOUR TERRITORY'}</span>`;if(t.cityBuilding)chips+=`<span class="chip green">🏙 ${esc((S.builds[t.cityBuilding.buildingId]||{name:t.cityBuilding.buildingId}).name.toUpperCase())} · LV ${t.cityBuilding.level||1}</span>`;if(t.cityBuilding?.turret){const tr=t.cityBuilding.turret;chips+=`<span class="chip ${tr.operational?'green':'red'}">▦ TURRET ${tr.operational?'ONLINE':'OFFLINE'} · HP ${tr.hp}/${tr.maxHp} · ATK ${tr.atk} · RNG ${tr.range}${tr.rank?` · RANK ${tr.rank}`:''}</span>`;}if(t.special)chips+=`<span class="chip gold">✦ GALACTIC ANOMALY · ${esc(t.special.kind.replaceAll('_',' ').toUpperCase())}</span>`;if(t.defense)chips+=`<span class="chip">▦ DEFENSE PLATFORM · ${t.defense.hp}/${t.defense.maxHp}</span>`; if (t.t === 'nebula' || t.t === 'asteroid') chips += '<span class="chip">COSTS 2 MP</span>'; if (t.t === 'hole') chips += '<span class="chip red">IMPASSABLE</span>';
    let body = '';
    if (col) body += `<div class="meta">Colony · Pop ${col.pop} · Hull ${col.hp}/${col.maxHp} · ${esc(col.planetPerk?.label||col.kind||'Planet')} · ${esc(col.planetPerk?.bonus||'Native planetary bonus')} · ${col.buildings.map(b => (S.builds[b] || { name: b }).name).join(', ') || 'no buildings'}</div>${col.ownerPid===me.id?`<button class="city-open" id="openCityFromInspector" style="margin:8px 0;padding:12px;width:100%;border:1px solid var(--cyan);border-radius:10px;background:#123447;color:#e9faff;font-weight:800">🏙 OPEN CITY · TRAIN TROOPS / BUILD UNITS</button>`:''}`; if(t.mine)body+=`<div class="meta" style="color:#ffd166">⛏ ${esc(t.mine.res||t.res)} EXTRACTION FACILITY · LEVEL ${t.mine.level||1}</div>`;if(t.defense)body+=`<div class="meta" style="color:#8df5b7">▦ DEFENSE PLATFORM · ${t.defense.hp}/${t.defense.maxHp} HULL · RANGE ${t.defense.range||2}</div>`;if(t.structure)body+=`<div class="meta" style="color:#8df5b7">🏗 ${(S.builds[t.structure.id]||{name:t.structure.id}).name} · LEVEL ${t.structure.level||1}</div>`;
    foes.forEach(f => { const e = f.e; const pr = fleet ? previewFor(fleet.id, f.id, f.kind) : null; body += `<div class="meta" style="color:${FC[f.fid]}"><b>${e.nem ? '☠ ' : ''}${esc(e.name)}</b>${e.nem ? ` <span style="color:#ffd166">NEMESIS rank ${e.nem.rank} · hunting ${esc(e.nem.grudge)}</span>` : ''} · ${e.hp != null ? 'Hull ' + e.hp + (e.maxHp ? '/' + e.maxHp : '') : (e.contactLevel===1?'unidentified sensor return':'unseen')}${f.kind === 'fleet' ? ' · ATK ' + e.atk : ''}${hostileId(f.fid,f.playerId) ? '' : ' · <span style="color:var(--green)">not hostile</span>'}</div>${pr?`<div class="meta combat-preview">${esc(previewText(pr))}<br><small>${esc(pr.attackParts.map(x=>x.label+' '+(x.value>=0?'+':'')+x.value).join(' · '))} | defense: ${esc(pr.defenseParts.map(x=>x.label+' '+(x.value>=0?'+':'')+x.value).join(' · '))}</small></div>`:''}`; });
    const enemyCity = S.colonies.find(c=>c.q===sel.q&&c.r===sel.r&&(c.ownerFaction || (c.ownerPid && c.ownerPid!==me.id))); if(enemyCity){const hostile=enemyCity.ownerPid ? (me.relations||[]).some(r=>r.id===enemyCity.ownerPid&&r.status==='war') : hostileId(enemyCity.ownerFaction);body+=`<div class="meta" style="color:${enemyCity.ownerPid?PCOL[(S.players.find(p=>p.id===enemyCity.ownerPid)||{color:0}).color]:FC[enemyCity.ownerFaction]}"><b>🏙 ${esc(enemyCity.name)}</b> · COLONY HULL ${enemyCity.hp}/${enemyCity.maxHp} ${hostile?'· AT WAR':'· NOT HOSTILE'}</div>`;if(hostile&&fleet&&fleet.unitDesign!=='settler'&&dist(fleet,enemyCity)<=fleet.range){const pr=previewFor(fleet.id,enemyCity.id,'colony');body+=`${pr?`<div class="meta combat-preview">${esc(previewText(pr))}</div>`:''}<button class="atk" data-kind="colony" data-id="${enemyCity.id}">⚔ BOMBARD CITY</button>`;}}
    const turretHere=t?.cityBuilding?.turret?S.colonies.find(c=>c.id===t.cityBuilding.cityId):null;
    if(turretHere&&fleet&&fleet.unitDesign!=='settler'){const hostileT=turretHere.ownerPid?(me.relations||[]).some(r=>r.id===turretHere.ownerPid&&r.status==='war'):hostileId(turretHere.ownerFaction);const tid=turretHere.id+':'+t.cityBuilding.buildingId;const pr=previewFor(fleet.id,tid,'turret');if(hostileT&&t.cityBuilding.turret.hp>0&&dist(fleet,sel)<=fleet.range)body+=`${pr?`<div class="meta combat-preview">${esc(previewText(pr))}</div>`:''}<button class="atk" data-kind="turret" data-id="${esc(tid)}">⚔ ATTACK TURRET</button>`;}
    S.fleets.filter(f => f.owner === 'terran' && f.q === sel.q && f.r === sel.r).forEach(f => { body += `<div class="meta" style="color:var(--cyan)">◆ ${esc(f.name)} (${f.hp}/${f.maxHp})</div>`; });
    let btns = '';
    if (fleet && fleet.hp > 0 && !(me.ready)) {
      if (reach && reach.cost.has(k) && reach.cost.get(k) > 0) btns += `<button id="mv" class="primary">MOVE HERE · ${reach.cost.get(k)} MOVE</button>`;
      (fleet.unitDesign==='settler'?[]:foes.filter(f => hostileId(f.fid,f.playerId))).forEach(f => {
        const d = dist(fleet, f.e), inRange = d <= fleet.range;
        btns += inRange ? `<button class="atk" data-kind="${f.kind}" data-id="${f.id}" ${fleet.ap < 1 ? 'disabled' : ''}>⚔ ATTACK ${esc(f.e.name).toUpperCase()}</button>` : `<button class="adv" data-q="${f.e.q}" data-r="${f.e.r}">➤ ADVANCE TOWARD</button>`;
      });
    }
    btns += `<button id="pingBtn">📍 PING</button>`;
    el.innerHTML = `<div class="ph">SELECTED HEX <span>${sel.q},${sel.r}</span></div><h3>${esc(sysName)}</h3><div class="meta">${esc(meta)}</div>${body}<div class="row">${chips}</div><div class="row">${btns}</div>`;
    bindInspector();
  }
  function bindInspector() {
    const el = $('inspector'), mv = el.querySelector('#mv'); if (mv) mv.onclick = () => send('move', { ...sel, unitId: fleet?.id }).then(() => { navigator.vibrate && navigator.vibrate(15); });
    el.querySelector('#openCityFromInspector')?.addEventListener('click',()=>{const c=colonyAt(sel.q,sel.r);if(c)openCityDrawer(c.id);});
    el.querySelectorAll('.atk').forEach(b => b.onclick = () => send('attack', { kind: b.dataset.kind, id: b.dataset.id, unitId: fleet.id }).then(() => { navigator.vibrate && navigator.vibrate([30, 40, 30]); }));
    el.querySelectorAll('.adv').forEach(b => b.onclick = () => advance({ q: +b.dataset.q, r: +b.dataset.r }));
    const pb = el.querySelector('#pingBtn'); if (pb) pb.onclick = () => { socket.emit('ping', { q: sel.q, r: sel.r }); sfx('ping'); toast('Pinged on the big screen.'); };
  }
  const vis = k => S && S.vis.includes(k);

  function renderActions() {
    const el = $('actions'); if (!fleet) return;
    const t = tileAt(fleet.q, fleet.r) || {}, col = colonyAt(fleet.q, fleet.r), ab = me.ability, locked = me.ready || fleet.hp <= 0 || S.resolving || S.phase !== 'play', ap = fleet.ap;
    $('hereName').textContent = col ? col.name : (t.s ? t.s.n : TNAME[t.t] || 'Deep space');
    
    const claimPid=t.o&&t.o.startsWith('player:')?t.o.slice(7):null;const hostileClaim=claimPid?(me.relations||[]).some(r=>r.id===claimPid&&r.status==='war'):hostileId(t.o);const canColonize = fleet.unitDesign === 'settler' && t.t === 'system' && !col && !S.strongholds.some(z => z.q === fleet.q && z.r === fleet.r) && (!t.o || t.o==='terran' || t.o==='player:'+me.id || hostileClaim) ;
    const targeted = ['broadside', 'overload', 'rift'].includes(ab.id), abRange = { broadside: fleet.range, overload: 2, rift: 3 }[ab.id];
    const foe = sel && foesAt(sel.q, sel.r).find(f => hostileId(f.fid)), abOk = !targeted || (foe && dist(fleet, foe.e) <= abRange);
    const defs = [
      ...(t.o==='player:'+me.id&&!t.infrastructure ? [['buildLine','⇢ LAY SUPPLY LINE','18 credits · 12 alloys · connects resource extractors',ap>=1,'']] : []),
      ...(t.o==='player:'+me.id&&!t.structure ? [['frontierBuild','🏗 BUILD FRONTIER STRUCTURE','Claimed hex · automated industry, extraction, sensors or defenses',ap>=1,'hot']] : []),
      ...(me.techTree.cloak?.owned&&fleet.domain!=='ground' ? [['cloakFleet','◈ ACTIVATE PHASE CLOAK','1 AP · hidden from ordinary sensors until detected or attacking',ap>=1&&!fleet.cloak,'hot']] : []),
      ...(S.traitorMode?.on&&S.traitorMode.assigned&&!S.traitorMode.exposed ? [['investigateTraitor','⌕ COUNTER-INTELLIGENCE SWEEP','2 DAP · investigate sabotage evidence',ap>=1&&(me.civ?.diplomacyAP||0)>=2,'']] : []),
      ['scan', '⌖ SCAN', `1 AP · chart ${fleet.vision + 2} hexes out`, ap >= 1, ''],
      ...(fleet.unitDesign === 'settler' ? [['colonize', '⌂ FOUND SETTLEMENT', canColonize ? 'Consumes this Settler Convoy · convoy disappears · your first settlement becomes the capital, later ones are colonies · 1 AP' : 'Move onto any unoccupied star-system hex; planetary conditions only change its bonuses.', ap >= 1 && canColonize && canPay(colonizeCost(), true), canColonize ? 'hot' : '']] : []),
      ['build', '🏗 OPEN CITY PLANNER', col ? 'Select buildings, place them in city territory and upgrade · no fleet/AP required' : 'select one of your cities', !!col, col ? 'hot' : ''],
      ...(col && col.ownerPid===me.id ? [['tradeRoute', '⇄ ESTABLISH TRADE LANE', 'connect two allied colonies · +5 credits/cycle', ap >= 1 && S.colonies.some(c => c.id !== col.id), 'hot']] : []),
      ['investigate', '✦ INVESTIGATE', t.a || t.t === 'beacon' ? '1 AP · skill check' : 'nothing here', ap >= 1 && (t.a || t.t === 'beacon'), t.a || t.t === 'beacon' ? 'hot' : ''],
      ...(t.a && ['explorer','scout','rangers'].includes(fleet.unitDesign) ? [['startExpedition','⌘ START EXPEDITION','3-stage archaeological / derelict recovery mission',ap>=1,'hot']] : []),
      ...(S.galactic?.refugees||[]).some(r=>r.q===fleet.q&&r.r===fleet.r) ? [['welcomeRefugees','⚑ RESCUE REFUGEES','30 food · resettle at a nearby colony',ap>=1,'hot']] : [],
      ...(col && col.ownerPid===me.id && S.colonies.some(c=>c.ownerPid===me.id&&c.id!==col.id) ? [['launchConvoy','⇢ LAUNCH SUPPLY CONVOY','85 credits · 40 alloys · autonomous relief route',ap>=1,'hot']] : []),
      ['repair', '✚ REPAIR / FORTIFY', '1 AP · heal + 25% damage cut', ap >= 1, ''],
      ['ability', `✧ ${ab.name.toUpperCase()}`, `${ab.cost} energy · ${targeted ? (abOk ? 'target locked' : 'select a hostile in range') : ab.desc.slice(0, 40)}`, ap >= 1 && me.energy >= ab.cost && abOk, 'foe'],
      ['contribute', '⌬ BOOST RESEARCH', '1 AP · 8 alloys 3 crystals', ap >= 1 && wallet().alloys >= 8 && wallet().crystals >= 3, ''],
      /* 12.35.0 Phase 7 counterplay actions (server validates) */
      ...(fleet.infected ? [['purgeSpores','✿ PURGE SPORES','1 AP · beside Research Lab / Biosphere colony or medevac/medic',ap>=1,'hot']] : []),
      ...((S.fleets||[]).some(f=>f.unitType==='mother_of_gardens'&&dist(fleet,f)<=2) ? [['shepherdMother','♧ SHEPHERD MOTHER OF GARDENS','1 AP · 20 food · scout/survey ship within 2 hexes',ap>=1,'hot']] : []),
      ...((S.newWorld?.galaxies||[]).some(g=>g.gal===2&&g.contacted&&g.auction) ? [['forgeBid','⚒ FORGE BID','bid credits at the Clan auction (next increment)',true,'hot']] : []),
      ...((S.newWorld?.galaxies||[]).some(g=>g.gal===2&&g.contacted) && (S.fleets||[]).some(f=>f.owner==='claimjumpers') ? [['forgeBounty','⚓ FORGE BOUNTY ON CLAIMJUMPERS','120 credits · the Clans always collect',wallet().credits>=120,'hot']] : []),
      ...((S.fleets||[]).some(f=>f.unitType==='kiln'&&dist(fleet,f)<=3) ? [['lureKiln','♨ LURE THE KILN','1 AP · 30 alloys · to the selected asteroid hex',ap>=1&&!!sel,'hot']] : [])
    ];
    el.innerHTML = defs.map(([id, name, sub, ok, cls]) => `<button data-a="${id}" class="${ok ? cls : ''}" ${ok && !locked ? '' : 'disabled'}>${name}<small>${esc(sub)}</small></button>`).join('');
    el.querySelectorAll('button').forEach(b => b.onclick = () => doAction(b.dataset.a, foe));
  }
  async function doAction(id, foe) {
    if (id === 'build') return openBuild();
    if (id === 'frontierBuild') return openFrontierBuild();
    if (id === 'tradeRoute') return openTradeRoute();
    if (id === 'launchConvoy') return openConvoySheet();
    if (id === 'ability') { const p = foe ? { kind: foe.kind, id: foe.id } : {}; return send('ability', p); }
    if (id === 'forgeBid') { const auc = (S.newWorld?.galaxies||[]).find(g=>g.gal===2)?.auction; const amount = auc ? auc.bid + 20 : 0; const r = await send(id, { amount }); if (r && r.ok) toast(`Bid ${amount} credits at the Forge auction.`); return; }
    if (id === 'lureKiln') { if (!sel) return toast('Select an asteroid hex in the Ashen Crown first.', true); return send(id, { q: sel.q, r: sel.r }); }
    if (id === 'shepherdMother') return send(id, sel ? { q: sel.q, r: sel.r } : {});
    const r = await send(id, { unitId: fleet.id }); if (r && r.ok) navigator.vibrate && navigator.vibrate(15);
  }
  function openFrontierBuild(){const t=tileAt(fleet.q,fleet.r)||{};if(t.o!=='player:'+me.id)return toast('Build only on your claimed territory.',true);const opts=Object.entries(S.builds||{}).filter(([id])=>!['precursor_archive'].includes(id)).map(([id,b])=>{const tech=id==='sensorOutpost'?'sensors':id==='antiCloak'?'countercloak':null,locked=tech&&!me.techTree[tech]?.owned,ok=!locked&&canPay(b,true);return `<div class="item"><div><b>${esc(b.name)}</b><span>${esc(b.desc)} · ${costTxt(b,true)}${locked?' · REQUIRES '+me.techTree[tech].name:''}</span></div><button data-frontier-structure="${id}" ${ok&&fleet.ap>=1&&!me.ready?'':'disabled'}>BUILD</button></div>`;}).join('');openSheet('FRONTIER CONSTRUCTION',`<p>Structures are built directly on owned hexes. Resource Extractors automatically produce strategic materials each cycle; no mining ships are required. Defensive installations fire automatically when hostiles enter range.</p>${opts}`);$('sheetBody').querySelectorAll('[data-frontier-structure]').forEach(b=>b.onclick=async()=>{const r=await send('buildStructure',{structure:b.dataset.frontierStructure,q:fleet.q,r:fleet.r});if(r&&r.ok)$('sheet').classList.add('hidden');});}

  function openTradeRoute() {
    const from = colonyAt(fleet.q, fleet.r); if (!from) return;
    const choices = S.colonies.filter(c => c.id !== from.id && (c.ownerPid===me.id || (c.ownerPid && (me.relations||[]).some(r=>r.id===c.ownerPid&&r.status==='allied')) || (c.ownerFaction && S.factions.some(f=>f.id===c.ownerFaction&&f.stance==='allied'))));
    if (!choices.length) return toast('You need another colony before opening a trade lane.', true);
    openSheet('TRADE LANES', `<p>Connect ${esc(from.name)} to another colony. Each route earns +5 credits per cycle.</p>` + choices.map(c => `<div class="item"><div><b>${esc(c.name)}</b><span>Trade lane · +5 credits per cycle</span></div><button data-route="${c.id}" ${fleet.ap < 1 ? 'disabled' : ''}>CONNECT</button></div>`).join(''));
    $('sheetBody').querySelectorAll('[data-route]').forEach(b => b.onclick = async () => { const r = await send('tradeRoute', { target: b.dataset.route }); if (r && r.ok) $('sheet').classList.add('hidden'); });
  }
  function openConvoySheet(){const from=colonyAt(fleet.q,fleet.r);if(!from)return;const choices=S.colonies.filter(c=>c.ownerPid===me.id&&c.id!==from.id);if(!choices.length)return toast('You need another colony before launching a convoy.',true);openSheet('SUPPLY CONVOY DESTINATION',`<p>Relief convoys move one hex per cycle. Keep a warship within one hex to escort the shipment. Hostile fleets can intercept it.</p>`+choices.map(c=>`<div class="item"><div><b>${esc(c.name)}</b><span>Destination · ${dist(from,c)} hexes away · + supplies on arrival</span></div><button data-convoy="${c.id}" ${fleet.ap<1?'disabled':''}>LAUNCH</button></div>`).join(''));$('sheetBody').querySelectorAll('[data-convoy]').forEach(b=>b.onclick=async()=>{const r=await send('launchConvoy',{destination:b.dataset.convoy});if(r&&r.ok)$('sheet').classList.add('hidden');});}
  function renderGalacticIntel(){const el=$('galacticIntel');if(!el||!me)return;const gs=(S.galacticByPlayer||{})[me.id]||{},contract=gs.contract,board=gs.board||[],exps=gs.expeditions||[],convoys=gs.convoys||[],refugees=gs.refugees||[],cmd=fleet&&fleet.commander;const boardHtml=board.map(c=>`<article class="contract-offer"><div class="contract-type">${esc(c.type)} · ${esc(c.faction||'CONCORD').toUpperCase()}</div><b>${esc(c.title)}</b><p>${esc(c.brief)}</p><small>REWARD · ${Object.entries(c.reward||{}).map(([k,v])=>`${v} ${k.toUpperCase()}`).join(' · ')}</small><button data-contract="${esc(c.offerId)}" ${c.claimedBy&&c.claimedBy!==me.id?'disabled':''}>${c.claimedBy===me.id?'CLAIMED':c.claimedBy&&String(c.claimedBy).startsWith('ai:')?'RIVAL CLAIMED':c.claimedBy?'TAKEN':'ACCEPT CONTRACT'}</button></article>`).join('');const active=contract&&!contract.complete&&!contract.failed?`<div class="active-contract"><div class="contract-type">ACTIVE ${esc(contract.type)}</div><b>${esc(contract.title)}</b><p>${esc(contract.brief)}</p><div class="bar"><i style="width:${Math.min(100,contract.progress/Math.max(1,contract.target)*100)}%"></i></div><small>${contract.progress||0} / ${contract.target} · OPTIONAL: ${esc(contract.optional?.label||'—')} · ${contract.optionalComplete?'SECURED':`${contract.optionalProgress||0}/${contract.optional?.target||0}`}</small><button data-abandon-contract>ABANDON</button></div>`:'';const status=contract&&contract.complete?`<div class="intel-success">✓ CONTRACT COMPLETE · ${esc(contract.title)}</div>`:contract&&contract.failed?`<div class="intel-warning">CONTRACT ABANDONED · Choose another assignment.</div>`:'';const expHtml=exps.map(e=>`<div class="intel-row"><b>⌘ ${esc(e.kind.toUpperCase())} EXPEDITION</b><span>${esc((e.stages||[])[e.stage]||'Recovery complete')} · ${e.stage}/${e.stages.length} · ${esc(e.threat)}</span></div>`).join('');const convoyHtml=convoys.map(c=>`<div class="intel-row"><b>⇢ SUPPLY CONVOY</b><span>${esc(c.status.toUpperCase())} · ${esc(S.colonies.find(z=>z.id===c.destination)?.name||'Destination')}</span></div>`).join('');const refHtml=refugees.map(r=>`<div class="intel-row rescue"><b>⚑ DISTRESS CALL</b><span>Refugees at ${r.q}, ${r.r} · expires cycle ${r.expires}</span></div>`).join('');const beyondHtml=S.galaxy?.endgame?.unlocked?`<div class="intel-row rescue"><b>✧ THE BEYOND · NEW ADVENTURE</b><span>Research Exotic Propulsion and complete three frontier discoveries · ${S.galaxy.endgame.progress?.[me.id]||0}/3 discoveries.</span></div>`:'';const cmdHtml=cmd?`<div class="commander-story"><b>${esc(cmd.title||'Commander')} · ${esc(cmd.personality||'Methodical')}</b><span>${esc(cmd.specialization||'Command')} · LEGEND ${cmd.legend||0} · ${cmd.level||1}</span><small>${(cmd.commendations||[]).slice(-2).map(x=>esc(x.title)).join(' · ')||'No commendations yet'}${(cmd.scars||[]).length?' · '+cmd.scars.length+' battle scars':''}</small></div>`:'';const fallen=(S.fleets||[]).filter(f=>f.playerId===me.id&&f.commander?.recovering);const fallenHtml=fallen.length?`<div class="intel-section"><b>FLAGSHIP & COMMANDER RECOVERY</b><span>Your civilization has one Captain Ship. It and every Commander Ship can be revived at the capital after three cycles. You may commission multiple Commander Ships.</span></div>`+fallen.map(f=>{const flagship=f.design==='captain_ship',ready=(f.commander.reviveAt||S.turn+3)<=S.turn,costC=(flagship?400:250)+(f.commander.level||1)*(flagship?110:80),costX=(flagship?50:30)+(f.commander.level||1)*(flagship?12:8);return `<div class="intel-row rescue"><b>✚ ${esc(flagship?'CAPTAIN SHIP':f.design==='commander_ship'||f.design==='command_vessel'?'COMMANDER SHIP':'COMMANDER')} · ${esc(f.name)} · LV ${f.commander.level||1}</b><span>${ready?`Recovery ready · ${costC} credits · ${costX} crystals`:`Recovery chamber: ${Math.max(0,(f.commander.reviveAt||S.turn+3)-S.turn)} cycles remaining`} · returns at capital with 65% hull.</span><button data-revive-hero="${esc(f.id)}" ${ready?'':'disabled'}>REVIVE ${flagship?'CAPTAIN':'COMMANDER'}</button></div>`;}).join(''):'';const explorerUnits=(S.fleets||[]).filter(f=>f.playerId===me.id&&f.hp>0&&!f.embarkedOn&&/scout|explor|pathfinder|survey/i.test(`${f.type} ${f.name} ${f.unitDesign||''}`)),explorerState=(S.expansionByPlayer||{})[me.id]?.explorers||[],explorerHtml=`<section class="intel-explorer"><div class="intel-section"><b>PATHFINDER & EXPLORER COMMAND</b><span>Select any operational Pathfinder, Scout, Explorer or Survey Vessel to begin autonomous exploration. It moves once per cycle, expands the frontier and pauses on special discoveries.</span></div>${explorerUnits.map(u=>{const a=explorerState.find(e=>e.fleetId===u.id),active=!!(a?.active&&u.orders?.mode==='auto_explore');return `<div class="intel-row"><b>🧭 ${esc(u.name)}</b><span>${esc(u.type||u.unitDesign||'Explorer')} · ${u.q}, ${u.r} · ${active?'AUTO EXPLORING': 'READY'}${a?.lastReport?` · ${esc(a.lastReport)}`:''}</span><button data-intel-explore="${esc(u.id)}" ${active?'disabled':''}>${active?'EXPLORING':'SELECT & AUTO EXPLORE'}</button>${active?`<button data-intel-explore-stop="${esc(u.id)}">STOP</button>`:''}</div>`;}).join('')||'<div class="intel-empty">No operational Pathfinder, Scout, Explorer or Survey Vessel is available. Commission or recover one to open the frontier.</div>'}</section>`;const threats=S.galaxy?.threats?.selected||[],threatHistory=S.galaxy?.threats?.history||[],threatCards=threats.map(t=>{const live=!['dormant','defeated'].includes(t.stage),pct=Math.min(100,Math.round((t.progress||0)/Math.max(1,t.required||1)*100)),loc=t.location?`${esc(t.location.systemName)} · ${t.location.q}, ${t.location.r}`:'Unconfirmed location',stage=(t.stage||'dormant').toUpperCase(),global=t.global?'<em>GALAXY-WIDE EFFECT</em>':'<em>REGIONAL CRISIS</em>';return `<article class="threat-card threat-${esc(t.stage||'dormant')}"><header><span>${esc(t.icon||'✦')} ${esc(t.name)}</span><b>${stage}</b></header><div class="threat-meta">${esc(t.category)} · ${global} ${t.force?`· ${esc(t.force)}-bound`:''}</div><p>${esc(t.description)}</p><div class="threat-impact"><b>IF UNCHECKED</b><span>${esc(t.effect)}</span></div><div class="threat-impact"><b>COUNTERMEASURE</b><span>${esc(t.countermeasure)}</span></div><div class="threat-progress"><i style="width:${pct}%"></i></div><small>Coalition progress ${Math.floor(t.progress||0)} / ${t.required} · ${t.contributionCount||0} contributors · ${loc}</small>${t.stage==='defeated'?'<div class="threat-victory">✓ THREAT NEUTRALIZED · GALACTIC EFFECTS CEASED</div>':t.stage==='dormant'?`<div class="threat-wait">First credible signs expected cycle ${t.awakenTurn}.</div>`:`<button class="threat-contribute" data-threat-contribute="${esc(t.id)}">CONTRIBUTE · ${t.cost?.credits||120} CREDITS · ${t.cost?.alloys||35} ALLOYS · ${t.cost?.crystals||12} CRYSTALS · ${t.cost?.research||20} RESEARCH</button>`}</article>`;}).join(''),threatPanel=threats.length?`<section class="threat-command"><div class="intel-section"><b>GALACTIC THREAT NETWORK</b><span>${threats.filter(t=>!['dormant','defeated'].includes(t.stage)).length} active or emerging · ${threats.filter(t=>t.global&&t.stage!=='defeated').length} Forcebound crises · ${threats.filter(t=>t.stage==='defeated').length} neutralized</span></div><p class="threat-intro">Major threats evolve independently. Forcebound crises impose penalties on every civilization, including rival empires. Contributions fund shared countermeasures; AI powers and The Exchange may assist.</p>${threatCards}${threatHistory.slice(0,3).map(h=>`<div class="intel-row"><b>◈ ${esc(h.text||h.name||'Threat activity')}</b><span>Cycle ${h.turn}</span></div>`).join('')}</section>`:'<div class="intel-empty">No major galactic threats have been selected for this campaign.</div>';const laterWrap=(title,body,urgent)=>isEarlyGame()&&!urgent?`<details class="later-system"><summary><b>${title}</b><em>WHEN YOU'RE READY · optional for now, tap to open</em></summary>${body}</details>`:body;el.innerHTML=`<div class="intel-head"><div><small>GALACTIC OPERATIONS NETWORK</small><b>LIVE INTELLIGENCE</b></div><span>CYCLE ${S.turn}</span></div>${academyHtml()}${explorerHtml}${active}${status}${laterWrap('CONTRACTS',!active?`<div class="intel-section"><b>AVAILABLE CONTRACTS</b><span>Rotating faction assignments · optional objectives pay extra</span></div><div class="contract-board">${boardHtml}</div>`:'<div class="intel-empty">Complete or abandon your current contract to claim another assignment.</div>',false)}${laterWrap('EXPEDITIONS & LOGISTICS',`<div class="intel-section"><b>EXPEDITIONS & LOGISTICS</b><span>${exps.length} expeditions · ${convoys.length} convoys en route</span></div>${expHtml||'<div class="intel-empty">No active expedition. Explore marked anomalies with a Pathfinder, Explorer or Ranger unit.</div>'}${convoyHtml}`,exps.length>0||convoys.length>0)}${refHtml}${laterWrap('GALACTIC THREATS',threatPanel,threats.some(t=>!['dormant','defeated'].includes(t.stage)))}<div class="intel-section"><b>GALACTIC DISCOVERY LOG</b><span>${(S.discoveries||[]).length} recorded discoveries · ${(S.mysteries||[]).filter(m=>m.discovered&&!m.completed).length} unresolved mysteries</span></div>${(S.discoveries||[]).slice(0,8).map(d=>`<div class="intel-row"><b>✦ ${esc(d.name)} · ${esc(String(d.kind||'discovery').replaceAll('_',' ').toUpperCase())}</b><span>Cycle ${d.turn} · ${esc(d.result||'Discovery recorded')}</span></div>`).join('')}${(S.mysteries||[]).filter(m=>m.discovered).map(m=>`<div class="intel-row rescue"><b>◉ ${esc(m.name)} · ${m.completed?'SOLVED':`STAGE ${m.stage}/4`}</b><span>${(m.steps||[]).map(x=>esc(x.text)).join(' · ')}</span></div>`).join('')}${beyondHtml}${cmdHtml}${fallenHtml}`;el.querySelectorAll('[data-revive-hero]').forEach(b=>b.onclick=()=>send('reviveHero',{fleetId:b.dataset.reviveHero}).then(r=>r&&r.ok&&toast('Flagship and command crew restored at the capital.')));el.querySelectorAll('[data-contract]').forEach(b=>b.onclick=()=>send('acceptContract',{id:b.dataset.contract}));el.querySelector('[data-abandon-contract]')?.addEventListener('click',()=>send('abandonContract'));el.querySelectorAll('[data-threat-contribute]').forEach(b=>b.onclick=async()=>{b.disabled=true;const r=await send('threatContribute',{threatId:b.dataset.threatContribute});if(r&&r.ok)toast(r.defeated?'Galactic threat neutralized. Coalition rewards distributed.':`Countermeasures advanced to ${r.progress}/${r.required}.`);else b.disabled=false;});el.querySelectorAll('[data-intel-explore]').forEach(b=>b.onclick=async()=>{const id=b.dataset.intelExplore;const r=await expansionAction('explorer_assign',{fleetId:id,priority:'balanced'});if(r){const selected=await send('selectFleet',{id});const unit=S.fleets.find(f=>f.id===id);if(unit){fleet=unit;sel={q:unit.q,r:unit.r};centerOn(unit.q,unit.r);activateMainTab('map');renderInspector();renderActions();}toast('Pathfinder autonomous exploration engaged.');}});el.querySelectorAll('[data-intel-explore-stop]').forEach(b=>b.onclick=()=>expansionAction('explorer_stop',{fleetId:b.dataset.intelExploreStop}));bindAcademy(el);}

  const ACADEMY_LESSONS = [
    ['FIRST CONTACT','Hex navigation and movement','Choose the safest route through a nebula.',['Move through a black hole','Use the mapped safe corridor','Ignore terrain costs'],1,'A safe route avoids impassable singularities and expensive terrain.'],
    ['CLAIM THE FRONTIER','Founding a colony','What should your Settler Convoy do at an unoccupied star system?',['Found a colony','Extract the planet manually','Build a shipyard in deep space'],0,'Settlers establish colonies on viable star systems.'],
    ['AUTOMATED INDUSTRY','Resource extraction networks','A titanium deposit is inside your territory. What is the right investment?',['Build a mobile mining rig','Build an extractor and connect a supply line','Send a combat fleet to mine'],1,'Extractors and supply lines generate resources automatically.'],
    ['SCIENCE DIRECTORATE','Research and prerequisites','You want Phase Cloaking. What must you do first?',['Research its prerequisite technologies','Spend credits on a cloaking ship','Capture an enemy colony'],0,'Technology prerequisites are shown in the Tech tree.'],
    ['DEFENSE IN DEPTH','Protect your colonies','A hostile capital ship approaches. Which defense is designed for it?',['Agriculture Dome','Anti-Capital Cannon','Trade Exchange'],1,'Layer shields, turrets, flak and anti-capital weapons.'],
    ['SENSOR OPERATIONS','Detection and stealth','A contact appears as a gravitational disturbance. What does that mean?',['The enemy has been fully identified','Sensors have detected an unknown signature','The enemy has teleported'],1,'Sensor intelligence progresses from disturbance to identification.'],
    ['DIPLOMATIC CHANNELS','Treaties and action points','You want a mutual-defense treaty. What resource enables the negotiation?',['Diplomatic Action Points','Food','Research Points'],0,'Embassies and diplomatic buildings generate DAP each cycle.'],
    ['ANOMALY RESPONSE','Exploration and risk','You discover an unknown Precursor anomaly. What should you do?',['Investigate it with a capable unit','Assume it is always safe','Destroy the hex'],0,'Anomalies can reward, harm, or open multi-stage mysteries.'],
    ['GALACTIC INTELLIGENCE','Rival movement and reports','An enemy fleet appears on long-range sensors. What should you expect?',['It moves physically through the map','It can appear anywhere next turn','It ignores movement rules'],0,'Rival units travel along reachable routes and sensors reveal their progress.'],
    ['LEVIATHAN PROTOCOL','Crisis response','The Leviathan enters its final phase. What matters most?',['Ignore the warning','Coordinate fleet defenses and exploit its phase changes','Disband the fleet'],1,'Major threats evolve and require coordinated strategic responses.']
  ];
  function academyHtml(){return `<div class="intel-section"><b>STARFALL ACADEMY · FLIGHT SCHOOL</b><span>Learn by piloting, fighting, navigating and surviving. No click-through quizzes.</span></div><div class="intel-row"><b>QUANTUM RUN</b><span>Endless platform survival · available in Empire → Academy.</span></div><div class="intel-row"><b>STARFIGHTER SKIRMISH</b><span>Real-time dogfighting with flight controls, weapons, shields and escalating enemy waves.</span></div>`;}
  function bindAcademy(el){ /* Retained for save compatibility; quiz lessons have been replaced by playable simulations. */ }

  /* 12.37.0: selecting a city opens the same right slide-in as a unit —
     summary, production, planner and a research option in one place.
     The deeper production/planner sheets launch from here. */
  function renderCityDrawer() {
    const el = $('cityDrawerPanel'); if (!el || !S || !me) return;
    const col = (S.colonies || []).find(c => c.id === selectedCityId && c.ownerPid === me.id);
    if (!col) { el.classList.add('hidden'); el.innerHTML = ''; return; }
    const prevChoice = el.querySelector('#cityResearchChoice')?.value || '';
    const tree = me.techTree || {}, current = me.researching, target = current && tree[current];
    const rp = Number(me.research) || 0, cost = target ? (target.cost || 1) : 1;
    const queue = (col.queue || []).map(q => `${esc(q.name)} ${q.progress || 0}/${q.required || 1}`).join(' · ') || 'Queue empty';
    const available = Object.entries(tree).filter(([, t]) => !t.owned && t.available);
    el.classList.remove('hidden');
    el.innerHTML = `<div class="ph">CITY <span>${col.q},${col.r}</span></div>
      <h3>🏙 ${esc(col.name)}${col.capital ? ' · CAPITAL' : ''}</h3>
      <div class="meta">Pop ${col.pop}/${col.populationCap || col.pop} · Tier ${col.tier || 1}/6 · Hull ${col.hp}/${col.maxHp}<br>Production: ${queue}<br>Buildings: ${(col.buildings || []).map(b => esc((S.builds[b] || { name: b }).name)).join(', ') || 'none yet'}</div>
      <div class="city-drawer-actions">
        <button type="button" id="cityDrawerTrain">🚀 TRAIN / BUILD UNITS</button>
        <button type="button" id="cityDrawerPlanner">🏗 CITY PLANNER</button>
      </div>
      <div class="ph">RESEARCH</div>
      <div class="meta">${target ? `🔬 ${esc(target.name || current)} · ${Math.min(100, Math.floor(rp / cost * 100))}% · ${Math.floor(rp)}/${cost} RP` : '🔬 No research chosen — pick a project:'}</div>
      <div class="city-research-row">
        <select id="cityResearchChoice" aria-label="Choose research"><option value="">CHOOSE TECHNOLOGY</option>${available.map(([id, t]) => `<option value="${esc(id)}" ${id === prevChoice ? 'selected' : ''}>${esc(t.name || id)} · ${t.cost || 0} RP</option>`).join('')}</select>
        <button type="button" id="cityResearchBegin">BEGIN</button>
      </div>
      <div class="city-drawer-actions"><button type="button" id="cityResearchTree">⌬ OPEN TECH TREE</button><button type="button" id="cityDrawerClose">✕ CLOSE</button></div>`;
    el.querySelector('#cityDrawerTrain').onclick = () => openCityProduction(col.id);
    el.querySelector('#cityDrawerPlanner').onclick = () => openCityPlanner(col.id);
    el.querySelector('#cityDrawerClose').onclick = () => window.__sfDrawers?.close();
    el.querySelector('#cityResearchTree').onclick = () => { window.__sfDrawers?.close(); activateMainTab('empire'); navigateEmpireSection('research'); };
    el.querySelector('#cityResearchBegin').onclick = async () => {
      const id = el.querySelector('#cityResearchChoice').value;
      if (!id) return toast('Choose a technology first.', true);
      const r = await send('research', { tech: id });
      if (r?.ok) { toast(`${tree[id]?.name || id} selected for research.`); renderCityDrawer(); }
    };
  }
  function openCityDrawer(cityId) {
    selectedCityId = cityId;
    const col = (S?.colonies || []).find(c => c.id === cityId);
    if (col) sel = { q: col.q, r: col.r };
    renderInspector(); renderActions(); renderCityDrawer();
    openDrawer('right', 'cityDrawerPanel');
  }

  function openCityPlanner(cityId) {
    const col=S.colonies.find(c=>c.id===cityId&&c.ownerPid===me.id);if(!col)return toast('Select one of your own cities.',true);
    const tier=col.tier||1, names=['','Orbital Space Station','Planetary Colony','Planetary City','Metropolis','Megalopolis','Planetopia'], minPop=[0,1,3,5,7,9,10], next=tier+1, nextCost={credits:90*tier,alloys:45*tier,crystals:Math.max(0,12*(tier-1)),food:25*tier};
    const tierHtml=tier<6?`<div class="city-tier-card"><div><small>SETTLEMENT EVOLUTION · TIER ${tier}/6</small><b>${esc(names[tier])} → ${esc(names[next])}</b><span>Requires population ${minPop[next]} · current ${col.pop}. Expands population capacity, territorial reach and production.</span><span>UPGRADE COST · ${costTxt(nextCost,false)}</span></div><button id="upgradeCityTier" ${col.pop>=minPop[next]&&canPay(nextCost,false)&&!me.ready?'':'disabled'}>UPGRADE CITY</button></div>`:`<div class="city-tier-card max"><b>✦ PLANETOPIA · MAXIMUM DEVELOPMENT</b><span>This city has reached the highest development tier.</span></div>`;
    const buildingRows=(col.buildings||[]).map(id=>{const b=S.builds[id]||{name:id,desc:'Existing city building'},lv=Math.max(1,col.buildingLevels?.[id]||1),cost={credits:Math.ceil((b.credits||0)*.65*lv),alloys:Math.ceil((b.alloys||0)*.65*lv),crystals:Math.ceil((b.crystals||0)*.65*lv)},site=col.buildingSites?.find(x=>x.id===id),tur=(col.turrets||[]).find(x=>x.id===id);return `<div class="item city-building-row"><div><b>${tur?'▦':'🏗'} ${esc(b.name)} · STAGE ${lv===1?'BASE':`UPGRADE ${lv-1}`} · ${lv}/5</b><span>${esc(b.desc||'')}${tur?` · TURRET ${tur.operational?'ONLINE':'OFFLINE'} HP ${tur.hp}/${tur.maxHp} · ATK ${tur.atk} · RNG ${tur.range} · XP ${tur.xp} · KILLS ${tur.kills}`:''} · ${site?`HEX ${site.q},${site.r}`:'LEGACY CITY DISTRICT'} · NEXT LEVEL ${lv>=5?'MAXED':costTxt(cost,false)}</span></div><button data-upgrade-building="${esc(id)}" ${lv<5&&canPay(cost,false)&&!me.ready?'':'disabled'}>${lv>=5?'MAXED':'UPGRADE'}</button></div>`;}).join('')||'<p class="meta">No buildings yet. Choose a building below, then tap a highlighted open hex within this city’s territory.</p>';
    const slots=Math.min(16,(col.capital?7:6)+Math.floor((col.pop||1)/3)+(tier-1)*2),frontierOnly=['researchOutpost','powerStation','agricultureDome','extractor','sensorOutpost','commsRelay'],catalog=Object.entries(S.builds||{}).filter(([id,b])=>!b.wonder&&!frontierOnly.includes(id)&&!col.buildings.includes(id)).map(([id,b])=>{const unlocked=!b.unique||(me.unlocks||[]).includes(id),affordable=canPay(b,false);return `<div class="item"><div><b>${esc(b.name)}</b><span>${esc(b.desc)} · ${costTxt(b,false)}${b.unique&&!unlocked?' · BLUEPRINT NOT RECOVERED':''}</span></div><button data-place-building="${esc(id)}" ${unlocked&&affordable&&col.buildings.length<slots&&!me.ready?'':'disabled'}>PLACE</button></div>`;}).join(''),wonders=Object.entries(S.wonderDefs||{}).map(([id,w])=>{const tech=me.techTree?.[w.tech],unlocked=!!tech?.owned,available=!(S.wonders||[]).includes(id)&&col.pop>=3&&unlocked&&canPay(w,false);return `<div class="item wonder"><div><b>♛ ${esc(w.name)}</b><span>${esc(w.desc)} · ${!unlocked?'REQUIRES '+esc(tech?.name||w.tech):col.pop<3?'REQUIRES POPULATION 3':(S.wonders||[]).includes(id)?'ALREADY BUILT':'GLOBAL WONDER' } · ${costTxt(w,false)}</span></div><button data-place-building="${esc(id)}" ${available&&!me.ready?'':'disabled'}>PLACE WONDER</button></div>`;}).join('');
    const radius=col.territoryRadius||1;openSheet(`CITY PLANNER · ${col.name.toUpperCase()}`,`<canvas id="cityPlannerPreview" width="640" height="280" style="width:100%;height:auto;border:1px solid rgba(111,218,255,.35);border-radius:10px;background:#04101e" aria-label="City sprawl preview matching the shared TV"></canvas><div class="city-summary"><b>${esc(col.name)} · ${esc(names[tier])} · POP ${col.pop}/${col.populationCap}</b><span>Each building occupies one dedicated district hex. Select a building to preview its footprint and valid sites; choose a green highlighted hex to construct it; some structures require fertile worlds, perimeter positions, orbital-capable sites or a resource deposit. Each building has four upgrade stages after construction (Stage I–IV); upgrades strengthen its local output, attributes, units or defenses.</span><div class="city-production-ledger"><b>THIS SETTLEMENT · LAST CYCLE OUTPUT</b><span>${Object.entries(col.production||{}).filter(([k,v])=>k!=='deposits'&&Number(v)).map(([k,v])=>`${k.toUpperCase()} ${v>0?'+':''}${v}`).join(' · ')||'Production ledger will populate after the next cycle.'}</span><small>Nearby deposits: ${Object.entries(col.production?.deposits||{}).map(([k,v])=>`${k} ×${v}`).join(' · ')||'No connected deposits recorded yet.'}</small></div></div>${tierHtml}${(col.turrets||[]).length?`<div class="sec">TURRET TARGETING DOCTRINE · CITY DEFENSE ${col.defenseStrength??'—'}</div><div class="item"><div><b>▦ All turrets in ${esc(col.name)} target:</b><span>Weakest finishes cripples · Strongest suppresses big guns · Nearest defends the walls · Capital hunts the largest hull. Flak prefers light ships and anti-capital guns prefer capitals either way.</span></div><select id="turretTargeting">${['weakest','strongest','nearest','capital'].map(m=>`<option value="${m}" ${col.turretTargeting===m?'selected':''}>${m.toUpperCase()}</option>`).join('')}</select></div>`:''}<div class="sec">EXISTING BUILDINGS · ${col.buildings.length}/${slots} DISTRICTS</div>${buildingRows}<div class="sec">CONSTRUCT NEW BUILDING</div>${catalog}<div class="sec">GALACTIC WONDERS · UNIQUE</div>${wonders}<div class="meta city-placement-note">Select PLACE, then tap a green highlighted hex on the galaxy map. Buildings are owned and managed by this city.</div>`);
    drawCityPlannerPreview($('cityPlannerPreview'), col); /* 12.32.0 planner art parity preview */
    $('sheetBody').querySelector('#turretTargeting')?.addEventListener('change',async e=>{const r=await send('setTurretTargeting',{colony:col.id,mode:e.target.value});if(r?.ok)toast(`▦ ${col.name} turrets now target: ${e.target.value}.`);});
    $('sheetBody').querySelector('#upgradeCityTier')?.addEventListener('click',async()=>{const r=await send('cityUpgrade',{colony:col.id});if(r&&r.ok){$('sheet').classList.add('hidden');toast(`${col.name} upgraded to ${r.name}!`);}});
    $('sheetBody').querySelectorAll('[data-upgrade-building]').forEach(b=>b.addEventListener('click',async()=>{const r=await send('cityUpgradeBuilding',{colony:col.id,building:b.dataset.upgradeBuilding});if(r&&r.ok){toast(`${(S.builds[b.dataset.upgradeBuilding]||{name:b.dataset.upgradeBuilding}).name} upgraded to level ${r.level}.`);openCityPlanner(col.id);}}));
    $('sheetBody').querySelectorAll('[data-place-building]').forEach(b=>b.addEventListener('click',()=>{placementMode={cityId:col.id,buildingId:b.dataset.placeBuilding};$('sheet').classList.add('hidden');menu=null;renderRadial();$('cancelPlacement')?.classList.remove('hidden');activateMainTab('map');requestAnimationFrame(()=>{centerOn(col.q,col.r);sel={q:col.q,r:col.r};renderInspector();resize();});toast(`Placement mode: tap a green hex within ${col.name}’s territory.`);}));
  }

  function openCityProduction(cityId) {
    const col = S.colonies.find(c => c.id === cityId && c.ownerPid === me.id);
    if (!col) return toast('You can only manage cities belonging to your civilization.', true);
    const roster = Object.entries(S.unitRoster || {});
    const rows = roster.map(([id,u]) => {
      const unlocked = (!u.tech || (me.techs || []).includes(u.tech)) && (!u.unique || (me.unlocks || []).includes(id));
      const academy = id !== 'command_vessel' || col.buildings.includes('academy');
      const commandCount = S.fleets.filter(x=>x.owner==='terran'&&x.playerId===me.id&&x.commander&&x.hp>0).length;
      const capacity = id !== 'command_vessel' || commandCount < 3;
      const affordable = canPay(u.cost || {}, true);
      const ready = !me.ready && S.phase === 'play' && !S.resolving && unlocked && academy && capacity && affordable;
      const reason = me.ready ? 'TURN ENDED · UNDO TO ACT' : !unlocked ? (u.unique ? 'RECOVER BLUEPRINT FIRST' : `REQUIRES ${u.tech || 'TECHNOLOGY'}`) : !academy ? 'REQUIRES COMMAND ACADEMY' : !capacity ? 'COMMANDER LIMIT REACHED' : !affordable ? `NEED ${costTxt(u.cost || {}, true)}` : `${u.turns} CYCLES · ${costTxt(u.cost || {}, true)}`;
      const guide=sfUnitGuide(id,u);return `<article class="item city-unit-row"><div class="city-unit-art">${sfArt('units',{...u,name:u.name})}</div><div class="city-unit-copy"><b>${esc(u.name)}</b><span>${esc(guide.role)} · ${esc(reason)}</span><div class="sf-stat-strip compact">${guide.stats}</div><details class="unit-option-guide"><summary>ROLE, TACTICS & WEAKNESSES</summary><p><b>Purpose:</b> ${esc(guide.purpose)}</p><p><b>Deployment:</b> ${esc(guide.tactics)}</p><p><b>Weakness:</b> ${esc(guide.weakness)}</p></details></div><button data-city-unit="${esc(id)}" ${ready?'':'disabled'}>QUEUE</button></article>`;
    }).join('');
    const queue = (col.queue || []).map((q,i)=>`<div class="city-queue-entry"><b>${i===0?'▶ ':`${i+1}. `}${q.kind==='unit'?'🚀':'🏗'} ${esc(q.name)}</b><span>${q.progress||0} / ${q.required||1} production</span><div class="bar"><i style="width:${Math.min(100,Math.round((q.progress||0)/Math.max(1,q.required||1)*100))}%"></i></div><button type="button" class="ghost queue-cancel" data-city-cancel="${esc(q.id)}" title="Cancel — full refund if work has not started, otherwise half">✕ CANCEL</button></div>`).join('') || '<p class="meta">Nothing is being produced here yet. Choose a unit below and press QUEUE.</p>';
    openSheet(`CITY PRODUCTION · ${col.name.toUpperCase()}`, `<div class="city-summary"><b>POPULATION ${col.pop||1} · ${col.capital?'CAPITAL':'COLONY'}</b><span>Production continues automatically. City management never requires a dreadnought or fleet to be present.</span></div><button id="openCityPlanner" class="primary" style="width:100%;margin:8px 0">🏗 CITY PLANNER · BUILD / UPGRADE / PLACE DISTRICTS</button><div class="sec">CURRENT PRODUCTION QUEUE</div>${queue}<div class="sec">TRAIN TROOPS & BUILD UNITS</div><p class="meta">Choose a unit. Greyed-out options show exactly what you need to unlock them. Settlers found new cities; extractors are built directly on resource nodes; beacon tenders extend communications; combat units defend your territory.</p>${rows}<div class="sec">CITY IMPROVEMENTS</div><p class="meta">Use CITY PLANNER to place districts anywhere in this city’s highlighted territory and upgrade buildings or the city itself. A fleet is not required. A Shipyard is still needed for ship refits.</p>`);
    $('sheetBody').querySelector('#openCityPlanner')?.addEventListener('click',()=>openCityPlanner(col.id));
    $('sheetBody').querySelectorAll('[data-city-cancel]').forEach(b=>b.addEventListener('click',async()=>{const r=await send('cityCancel',{colony:col.id,queue:b.dataset.cityCancel});if(r&&r.ok){const back=r.refunded||r.result?.refunded||{};toast(Object.keys(back).length?`Project cancelled. Recovered ${Object.entries(back).map(([k,v])=>v+' '+k).join(', ')}.`:'Project cancelled.');b.closest('.city-queue-entry')?.remove();}}));
    $('sheetBody').querySelectorAll('[data-city-unit]').forEach(b=>b.addEventListener('click',async()=>{
      const result=await send('cityQueue',{colony:col.id,item:`unit:${b.dataset.cityUnit}`});
      if(result&&result.ok){b.disabled=true;b.textContent='QUEUED';toast(`Unit added to ${col.name}'s production queue. It will be built as cycles resolve.`);}
    }));
  }

  function openBuild() {
    const col = colonyAt(fleet.q, fleet.r); if (!col) return; return openCityPlanner(col.id);
  }

  /* ───────── empire tab ───────── */
  function applyEmpireSubtab() {
    const targets = { civ: 'civManagement', research: 'empireResearchPanel', cities: 'empireColoniesPanel', captain: 'empireCaptainPanel', relics: 'empireRelicsPanel', diplomacy: 'empireDiplomacyPanel', frontier:'empireExpansionPanel', academy:'empireAcademyPanel', codex:'empireCodexPanel' };
    $('empireSubnav').querySelectorAll('[data-empire-sub]').forEach(b => { const active = b.dataset.empireSub === empireSubtab; b.classList.toggle('on', active); b.setAttribute('aria-pressed', String(active)); });
    Object.entries(targets).forEach(([key, id]) => { const panel = $(id); if (panel) { const active = key === empireSubtab; panel.classList.toggle('empire-active', active); panel.hidden = !active; } });
  }
  function expansionData(){return (S.expansionByPlayer||{})[me?.id]||{explorers:[],mines:[],convoys:[],districts:[],academy:{xp:0,completed:0,streak:0,cosmetics:[]},codex:{units:[],buildings:[],technologies:[],terrain:[],resources:{},threats:[]},history:[],questions:[]};}
  function expansionAction(type,extra={}){return new Promise(resolve=>socket.emit('starfall:action',{type,...extra},r=>{if(!r||!r.ok){toast(r?.error||'Command rejected.',true);resolve(null);return;}toast('STARFALL systems updated.');resolve(r);}));}
  function renderExpansionPanels(){if(!me)return;const x=expansionData(),mine=S.fleets.filter(f=>f.playerId===me.id&&f.hp>0&&/scout|explor|pathfinder|survey/i.test(`${f.type} ${f.name} ${f.unitDesign||''}`));const fopts=mine.map(f=>`<option value="${esc(f.id)}">${esc(f.name)} · ${esc(f.type)}</option>`).join('');const cOpts=S.colonies.filter(c=>c.ownerPid===me.id).map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    const ep=$('empireExpansionPanel');if(ep)ep.innerHTML=`<div class="civ7-heading"><small>FRONTIER COMMAND</small><h2>Explore. Survey. Establish.</h2><p>Your explorers are independent field assets. Set their priorities, review discoveries and decide where to establish permanent infrastructure.</p></div><div class="sf-metric-grid"><div><small>ACTIVE EXPLORERS</small><b>${x.explorers.filter(e=>e.active).length}</b></div><div><small>EXTRACTION SITES</small><b>${x.mines.length}</b></div><div><small>SUPPLY CONVOYS</small><b>${x.convoys.filter(c=>c.status==='enroute').length}</b></div><div><small>ACADEMY XP</small><b>${x.academy.xp||0}</b></div></div><section class="sf-feature-card"><div class="sf-card-title"><span>✦</span><div><b>AUTONOMOUS EXPLORER NETWORK</b><small>Hybrid command · autonomous movement with your priorities</small></div></div><div class="sf-form-grid"><label>EXPLORATION VESSEL<select id="sfExplorerFleet">${fopts||'<option value="">No eligible survey vessels</option>'}</select></label><label>MISSION PRIORITY<select id="sfExplorerPriority"><option value="balanced">Balanced exploration</option><option value="discover">Uncharted territory</option><option value="special_tiles">Special tiles & anomalies</option><option value="resources">Resource deposits</option><option value="colonies">Settlement candidates</option><option value="signals">Signals & mysteries</option></select></label></div><button class="sf-primary" id="sfAssignExplorer" ${mine.length?'':'disabled'}>ASSIGN AUTONOMOUS EXPLORATION</button>${x.explorers.map(e=>{const f=S.fleets.find(z=>z.id===e.fleetId);return `<div class="sf-list-row"><div><b>${esc(f?.name||'Missing vessel')}</b><small>${esc((e.priority||'balanced').replaceAll('_',' '))} · ${e.discoveries||0} discoveries · ${esc(e.lastReport||'No report')}</small></div><button data-stop-explorer="${esc(e.fleetId)}" ${e.active?'':'disabled'}>RECALL</button></div>`}).join('')||'<p class="sf-empty">No explorer assignments yet. Build or select a Survey Vessel, Scout or Pathfinder to begin.</p>'}${x.candidates?.length?`<div class="sf-subhead">RECOMMENDED SETTLEMENT SITES</div>${x.candidates.slice(0,5).map(c=>`<div class="sf-list-row"><div><b>${esc(c.name)} · ${c.score}/100 SUITABILITY</b><small>${esc(c.reason)} · ${c.q},${c.r}</small></div><button data-candidate-q="${c.q}" data-candidate-r="${c.r}">VIEW SITE</button></div>`).join('')}`:''}</section><section class="sf-feature-card"><div class="sf-card-title"><span>⛏</span><div><b>RESOURCE EXTRACTION & LOGISTICS</b><small>Visible deposits · finite reserves · physical cargo movement</small></div></div><p class="sf-copy">Select a mapped deposit you control on the Bridge, then establish a mining installation here. Mines consume local reserves and deliver refined output to your civilization. Convoys move between colonies over several cycles.</p><div class="sf-selection-line">SELECTED HEX · ${sel?`${sel.q}, ${sel.r}`:'none'} ${sel&&S.tiles[key(sel.q,sel.r)]?.res?`· ${esc(S.tiles[key(sel.q,sel.r)].res)} DEPOSIT`:''}</div><button class="sf-primary" id="sfBuildMine" ${sel&&S.tiles[key(sel.q,sel.r)]?.res?'':'disabled'}>BUILD MINING INSTALLATION · 120 CREDITS · 45 ALLOYS</button><div class="sf-form-grid"><label>FROM COLONY<select id="sfConvoyFrom">${cOpts}</select></label><label>TO COLONY<select id="sfConvoyTo">${cOpts}</select></label></div><button class="sf-secondary" id="sfCreateConvoy" ${S.colonies.filter(c=>c.ownerPid===me.id).length>1?'':'disabled'}>DISPATCH SUPPLY CONVOY · 60 CREDITS · 15 ALLOYS</button>${x.mines.map(m=>`<div class="sf-list-row"><div><b>${esc(m.resource.toUpperCase())} EXTRACTION · ${m.q},${m.r}</b><small>${m.status==='active'?`${m.rate}/cycle · ${m.stock} reserve remaining`:'DEPOSIT DEPLETED'}</small></div><span class="sf-status">${esc(m.status)}</span></div>`).join('')}${x.convoys.map(c=>`<div class="sf-list-row"><div><b>SUPPLY CONVOY</b><small>${esc(S.colonies.find(z=>z.id===c.from)?.name||'Origin')} → ${esc(S.colonies.find(z=>z.id===c.to)?.name||'Destination')} · ${c.progress}/${c.required}</small></div><span class="sf-status">${esc(c.status)}</span></div>`).join('')}</section><section class="sf-feature-card"><div class="sf-card-title"><span>⌂</span><div><b>PLANETARY DISTRICTS</b><small>Specialized development across your growing cities</small></div></div><div class="sf-form-grid"><label>COLONY<select id="sfDistrictColony">${cOpts}</select></label><label>DISTRICT<select id="sfDistrictKind">${['industrial','agriculture','science','commercial','mining','military','energy','financial','logistics','cultural','residential'].map(v=>`<option value="${v}">${v[0].toUpperCase()+v.slice(1)}</option>`).join('')}</select></label></div><button class="sf-secondary" id="sfBuildDistrict" ${cOpts?'':'disabled'}>ESTABLISH DISTRICT · 100 CREDITS · 30 ALLOYS</button>${x.districts.map(d=>`<div class="sf-list-row"><div><b>${esc(d.kind.toUpperCase())} DISTRICT</b><small>${esc(S.colonies.find(c=>c.id===d.colonyId)?.name||'Colony')} · Level ${d.level}</small></div></div>`).join('')}</section><section class="sf-feature-card"><div class="sf-card-title"><span>◈</span><div><b>GALACTIC OPERATIONS HISTORY</b><small>Discoveries, expeditions and infrastructure milestones</small></div></div>${x.history.map(h=>`<div class="sf-history-row"><small>CYCLE ${h.turn}</small><span>${esc(h.text)}</span></div>`).join('')||'<p class="sf-empty">Your frontier record begins with your first expedition.</p>'}</section>`;
    ep?.querySelector('#sfAssignExplorer')?.addEventListener('click',async()=>{const fleetId=$('sfExplorerFleet')?.value;if(!fleetId)return;await expansionAction('explorer_assign',{fleetId,priority:$('sfExplorerPriority')?.value});});ep?.querySelectorAll('[data-stop-explorer]').forEach(b=>b.onclick=()=>expansionAction('explorer_stop',{fleetId:b.dataset.stopExplorer}));ep?.querySelectorAll('[data-candidate-q]').forEach(b=>b.onclick=()=>{sel={q:Number(b.dataset.candidateQ),r:Number(b.dataset.candidateR)};activateMainTab('map');centerOn(sel.q,sel.r);renderInspector();});ep?.querySelector('#sfBuildMine')?.addEventListener('click',()=>sel&&expansionAction('mine_build',{q:sel.q,r:sel.r}));ep?.querySelector('#sfCreateConvoy')?.addEventListener('click',()=>expansionAction('convoy_create',{from:$('sfConvoyFrom')?.value,to:$('sfConvoyTo')?.value}));ep?.querySelector('#sfBuildDistrict')?.addEventListener('click',()=>expansionAction('district_build',{colonyId:$('sfDistrictColony')?.value,kind:$('sfDistrictKind')?.value}));
    const ap=$('empireAcademyPanel');if(ap&&!ap.dataset.ready){const q=x.questions[(S.turn+((x.academy.completed||0)*3))%Math.max(1,x.questions.length)]||x.questions[0];ap.innerHTML=`<div class="civ7-heading"><small>STARFALL ACADEMY</small><h2>Train the mind. Master the frontier.</h2><p>Optional challenges reward curiosity and skill. Academy progression never blocks the main campaign.</p></div><div class="sf-metric-grid"><div><small>ACADEMY XP</small><b>${x.academy.xp||0}</b></div><div><small>CHALLENGES</small><b>${x.academy.completed||0}</b></div><div><small>STREAK</small><b>${x.academy.streak||0}</b></div><div><small>BEST RUN</small><b>${x.academy.bestRun||0}</b></div></div><section class="sf-feature-card runner-card"><div class="sf-card-title"><span>⚡</span><div><b>QUANTUM RUN · ENDLESS RUNNER</b><small>Procedural platforms · gravity shifts · energy gates · data shards</small></div></div><canvas id="sfRunnerCanvas" width="900" height="300" aria-label="Quantum Run endless runner game"></canvas><div class="runner-hud"><span id="sfRunnerStatus">Ready for simulation</span><b id="sfRunnerScore">0 SHARDS</b></div><div class="runner-controls"><button class="sf-primary" id="sfRunnerStart">START RUN</button><button class="sf-secondary" id="sfRunnerJump">JUMP / FLIP GRAVITY</button></div><p class="sf-copy">Use SPACE, ↑, tap JUMP or tap the playfield to leap. Avoid gaps and energy gates. Survive to build your score.</p></section><section class="sf-feature-card arcade-card"><div class="sf-card-title"><span>🚀</span><div><b>STARFALL ARCADE · STARFIGHTER SKIRMISH</b><small>Real-time flight, aiming, enemy waves, projectiles and survival</small></div></div><canvas id="sfDogfightCanvas" width="900" height="420" aria-label="Playable top-down starfighter combat game"></canvas><div class="runner-hud"><span id="sfDogfightStatus">Launch the combat simulator</span><b id="sfDogfightScore">0 CREDITS</b></div><div class="runner-controls"><button class="sf-primary" id="sfDogfightStart">START SKIRMISH</button><button class="sf-secondary" id="sfDogfightFire">FIRE</button><button class="sf-secondary" id="sfDogfightShield">SHIELD</button><div class="sf-flight-pad"><button data-flight="ArrowUp">▲</button><button data-flight="ArrowLeft">◀</button><button data-flight="ArrowDown">▼</button><button data-flight="ArrowRight">▶</button></div></div><p class="sf-copy">Keyboard: WASD or arrow keys to fly, SPACE to fire, SHIFT to shield. Touch: use the on-screen directional pad and FIRE/SHIELD controls. Destroy hostile drones, dodge incoming fire and survive escalating waves.</p></section><section class="sf-feature-card"><div class="sf-card-title"><span>✧</span><div><b>ACADEMY REWARDS</b><small>Cosmetic identity, ship liveries and optional progression</small></div></div><p class="sf-copy">${(x.academy.cosmetics||[]).map(esc).join(' · ')||'Complete challenges to earn Academy cosmetics.'} · Academy XP is optional and does not determine victory.</p></section>`;
      wireRunner(ap);wireDogfight(ap);ap.dataset.ready='1';}
    const cp=$('empireCodexPanel');if(cp&&!cp.dataset.ready){
      const roster=Object.entries(S.unitRoster||{}).map(([id,v])=>({id,...v,description:v.desc||v.description||v.name}));
      const c={...x.codex,units:[...(x.codex.units||[]),...roster],buildings:[...(x.codex.buildings||[]),...Object.entries(S.builds||{}).map(([id,v])=>({id,name:v.name,description:v.desc}))],technologies:[...(x.codex.technologies||[]),...Object.entries(S.techs||{}).map(([id,v])=>({id,...v,description:v.desc||v.description}))],threats:[...(x.codex.threats||[]),...(S.factions||[]).map(f=>({name:f.name,description:f.tag||f.doctrine,category:'Civilization'}))]};
      cp.innerHTML=`<div class="civ7-heading"><small>ILLUSTRATED KNOWLEDGE ARCHIVE</small><h2>GALACTOPEDIA</h2><p>Visual field manual for every unit, ship, technology, building and major galactic phenomenon. Open any entry for operational guidance, strengths, weaknesses and practical use.</p></div><input class="codex-search" id="sfCodexSearch" placeholder="Search units, ships, technologies, buildings, terrain, resources…"><div class="codex-filter" id="sfCodexFilter"><button data-codex="all" class="on">ALL</button><button data-codex="units">UNITS & SHIPS</button><button data-codex="technologies">TECHNOLOGY</button><button data-codex="buildings">BUILDINGS</button><button data-codex="terrain">TERRAIN</button><button data-codex="resources">RESOURCES</button><button data-codex="threats">THREATS & CIVS</button></div><div id="sfCodexEntries" class="codex-entries"></div>`;
      let cat='all';const draw=()=>{const term=($('sfCodexSearch')?.value||'').toLowerCase(),groups=[['units',c.units],['buildings',c.buildings],['technologies',c.technologies],['terrain',c.terrain],['resources',Object.entries(c.resources||{}).map(([id,v])=>({id,name:v.name,category:v.kind,description:v.desc}))],['threats',c.threats]];const items=groups.filter(g=>cat==='all'||g[0]===cat).flatMap(([group,list])=>(list||[]).map(v=>({...v,group}))).filter(v=>`${v.name} ${v.description} ${v.role||''} ${v.specialty||''} ${v.category||''} ${v.branch||''}`.toLowerCase().includes(term));
        $('sfCodexEntries').innerHTML=items.map(v=>{const unit=v.group==='units'?sfUnitGuide(v.id,v):null,tech=v.group==='technologies'?sfTechGuide(v.id,v):null,art=sfArt(v.group,v);const stats=unit?`<div class="sf-stat-strip">${unit.stats}</div>`:'';const briefing=unit?`<b>ROLE & PURPOSE</b><p>${esc(unit.purpose)}</p><b>HOW TO USE IT</b><p>${esc(unit.tactics)}</p><b>WEAKNESSES</b><p>${esc(unit.weakness)}</p><b>PRODUCTION</b><p>${v.turns||'—'} cycles · ${Object.entries(v.cost||{}).map(([k,n])=>`${n} ${k}`).join(' · ')||'Special / recovered'}</p>${v.tech?`<b>REQUIRED TECHNOLOGY</b><p>${esc(S.techs?.[v.tech]?.name||v.tech)}</p>`:''}`:tech?`<b>RESEARCH EFFECT</b><p>${esc(tech.impact)}</p><b>STRATEGIC USE</b><p>${esc(tech.use)}</p><b>LIMITATIONS</b><p>${esc(tech.tradeoff)}</p>${tech.req.length?`<b>PREREQUISITES</b><p>${tech.req.map(esc).join(' · ')}</p>`:''}${tech.unlocks.length?`<b>UNLOCKED PRODUCTION</b><p>${tech.unlocks.map(esc).join(' · ')}</p>`:''}`:`<b>FIELD NOTES</b><p>${esc(v.description||'Further field analysis will be added as this entry is discovered.')}</p>`;
        return `<article class="codex-entry codex-entry-rich"><div class="codex-art">${art}</div><div class="codex-entry-main"><small>${esc(v.group.toUpperCase())} · ${esc(v.role||v.branch||v.specialty||v.category||'FIELD REFERENCE')}</small><b>${esc(v.name||v.id)}</b><p>${esc(v.description||v.desc||'Field notes unavailable.')}</p>${stats}<details class="codex-briefing"><summary>OPEN FIELD GUIDE</summary><div class="codex-briefing-body">${briefing}</div></details></div></article>`;
      }).join('')||'<p class="sf-empty">No entries match this search.</p>';};
      cp.querySelector('#sfCodexSearch').oninput=draw;cp.querySelectorAll('[data-codex]').forEach(b=>b.onclick=()=>{cat=b.dataset.codex;cp.querySelectorAll('[data-codex]').forEach(z=>z.classList.toggle('on',z===b));draw();});draw();cp.dataset.ready='1';}
  }
  let runnerState=null,runnerFrame=0;
  function wireRunner(root){
    const canvas=root.querySelector('#sfRunnerCanvas');if(!canvas)return;
    const ctx=canvas.getContext('2d'),status=root.querySelector('#sfRunnerStatus'),scoreEl=root.querySelector('#sfRunnerScore');
    let state={active:false,score:0,playerY:210,vy:0,ground:false,platforms:[],obstacles:[],shards:[],tick:0,last:0,elapsed:0,raf:0,gravity:1};
    const jump=()=>{if(!state.active)return;if(state.ground){state.vy=-12*state.gravity;state.ground=false;}};
    const draw=()=>{const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);const grad=ctx.createLinearGradient(0,0,w,h);grad.addColorStop(0,'#101d3c');grad.addColorStop(.55,'#15264a');grad.addColorStop(1,'#0b2737');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);for(let i=0;i<34;i++){ctx.fillStyle='rgba(126,211,255,.2)';ctx.fillRect((i*71-state.tick*1.2)%w,20+(i*43)%205,2,2);}state.platforms.forEach(p=>{ctx.fillStyle=p.moving?'#765db3':'#2e7186';ctx.fillRect(p.x,p.y,p.w,h-p.y);ctx.fillStyle=p.moving?'#d4b7ff':'#6ce5d3';ctx.fillRect(p.x,p.y,p.w,4);});state.obstacles.forEach(o=>{ctx.fillStyle=o.gate?'#ff6b8a':o.moving?'#a88cff':'#e3a65d';ctx.fillRect(o.x,o.y,o.w,o.h);});state.shards.forEach(o=>{ctx.fillStyle='#8ff6ff';ctx.shadowColor='#8ff6ff';ctx.shadowBlur=10;ctx.beginPath();ctx.arc(o.x,o.y,7,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;});ctx.fillStyle='#b8a4ff';ctx.shadowColor='#8deeff';ctx.shadowBlur=14;ctx.fillRect(105,state.playerY,28,34);ctx.shadowBlur=0;ctx.fillStyle='#eafaff';ctx.font='bold 16px system-ui';ctx.fillText('QUANTUM RUN',18,25);ctx.font='11px system-ui';ctx.fillStyle='#a8cce0';ctx.fillText(state.gravity===1?'STANDARD GRAVITY':'INVERTED GRAVITY',18,43);};
    const finish=async()=>{if(!state.active)return;state.active=false;cancelAnimationFrame(state.raf);status.textContent='Run complete · '+state.score+' data shards';const r=await expansionAction('academy_run',{score:state.score});if(r)status.textContent+=` · +${r.xp} Academy XP`;};
    const frame=now=>{if(!state.active)return;const dt=Math.min(2,(now-state.last)/16.67||1);state.last=now;state.elapsed+=dt;state.tick+=dt*5;const speed=5+Math.min(4,state.elapsed/360);state.platforms.forEach(p=>{p.x-=speed*dt;if(p.moving)p.y+=Math.sin((state.tick+p.phase)/14)*.55*dt;});state.obstacles.forEach(o=>o.x-=speed*dt);state.shards.forEach(o=>o.x-=speed*dt);
      const last=state.platforms[state.platforms.length-1];if(last&&last.x+last.w<canvas.width+260){const gap=70+Math.random()*105,w=150+Math.random()*170,y=215+Math.random()*38;state.platforms.push({x:last.x+last.w+gap,w,y,moving:Math.random()<.22,phase:Math.random()*50});if(Math.random()<.8)state.shards.push({x:last.x+last.w+gap/2,y:y-42-Math.random()*35});if(Math.random()<.65)state.obstacles.push({x:last.x+last.w+gap+w*.55,w:20+Math.random()*18,h:Math.random()<.25?55:28,y:y-(Math.random()<.25?55:28),gate:Math.random()<.25,moving:false});}
      state.platforms=state.platforms.filter(p=>p.x+p.w>-50);state.obstacles=state.obstacles.filter(o=>o.x>-60);state.shards=state.shards.filter(o=>o.x>-30);
      const prevBottom=state.playerY+34;state.vy+=.62*dt*state.gravity;state.playerY+=state.vy*dt;state.ground=false;
      if(state.gravity===1){for(const p of state.platforms){if(105+28>p.x&&105<p.x+p.w&&prevBottom<=p.y+8&&state.playerY+34>=p.y&&state.vy>=0){state.playerY=p.y-34;state.vy=0;state.ground=true;break;}}}else{for(const p of state.platforms){if(105+28>p.x&&105<p.x+p.w&&state.playerY<=p.y+5&&state.playerY+34>=p.y&&state.vy<=0){state.playerY=p.y+5;state.vy=0;state.ground=true;break;}}}
      if(state.playerY>330||state.playerY<-80){finish();draw();return;}
      for(const o of state.obstacles){if(o.x<135&&o.x+o.w>100&&state.playerY+32>o.y&&state.playerY<o.y+o.h){finish();draw();return;}}
      state.shards=state.shards.filter(o=>{if(o.x<145&&o.x>90&&Math.abs(o.y-(state.playerY+16))<32){state.score++;scoreEl.textContent=state.score+' SHARDS';return false;}return true;});
      if(Math.floor(state.elapsed/420)!==Math.floor((state.elapsed-dt)/420)){state.gravity*=-1;status.textContent=state.gravity===1?'GRAVITY NORMALIZED':'GRAVITY INVERSION · ADAPT';}
      draw();if(state.elapsed>2400){finish();return;}state.raf=requestAnimationFrame(frame);};
    const start=()=>{cancelAnimationFrame(state.raf);state={active:true,score:0,playerY:214,vy:0,ground:true,platforms:[{x:0,w:390,y:248,moving:false,phase:0}],obstacles:[],shards:[],tick:0,last:performance.now(),elapsed:0,raf:0,gravity:1};scoreEl.textContent='0 SHARDS';status.textContent='RUNNING · BRIDGE THE GAPS';state.raf=requestAnimationFrame(frame);};
    root.querySelector('#sfRunnerStart').onclick=start;root.querySelector('#sfRunnerJump').onclick=jump;canvas.onclick=jump;
    const key=e=>{if([' ','ArrowUp','w','W'].includes(e.key)&&root.isConnected&&state.active){e.preventDefault();jump();}};window.addEventListener('keydown',key);draw();
  }
  function wireDogfight(root){
    const canvas=root.querySelector('#sfDogfightCanvas');if(!canvas||canvas.dataset.ready)return;canvas.dataset.ready='1';
    const ctx=canvas.getContext('2d'),status=root.querySelector('#sfDogfightStatus'),scoreEl=root.querySelector('#sfDogfightScore');
    const keys=new Set();let s={active:false,score:0,hp:100,shield:100,frame:0,last:0,ship:{x:130,y:210,vx:0,vy:0},shots:[],enemyShots:[],enemies:[],particles:[],wave:1,raf:0,shielding:false};
    const fire=()=>{if(s.active)s.shots.push({x:s.ship.x+24,y:s.ship.y,vx:10,vy:0});};
    const start=()=>{cancelAnimationFrame(s.raf);s={...s,active:true,score:0,hp:100,shield:100,frame:0,last:performance.now(),ship:{x:130,y:210,vx:0,vy:0},shots:[],enemyShots:[],enemies:[],particles:[],wave:1,shielding:false};status.textContent='WAVE 1 · HOSTILES INBOUND';scoreEl.textContent='0 CREDITS';s.raf=requestAnimationFrame(frame);};
    const draw=()=>{const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#071225');g.addColorStop(1,'#172c48');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);for(let i=0;i<75;i++){ctx.fillStyle='rgba(190,225,255,.35)';ctx.fillRect((i*137-s.frame*1.7)%w,(i*71)%h,2,2);}ctx.fillStyle='#9beaff';ctx.font='bold 14px system-ui';ctx.fillText('HULL '+Math.ceil(s.hp)+'%',18,24);ctx.fillStyle='#65d8ff';ctx.fillRect(88,13,Math.max(0,s.hp)*1.4,8);ctx.fillStyle='#9e8dff';ctx.fillText('SHIELD '+Math.ceil(s.shield)+'%',230,24);ctx.fillRect(320,13,Math.max(0,s.shield)*1.1,8);ctx.save();ctx.translate(s.ship.x,s.ship.y);ctx.fillStyle=s.shielding?'#b9a4ff':'#8cecff';ctx.beginPath();ctx.moveTo(24,0);ctx.lineTo(-18,-13);ctx.lineTo(-10,0);ctx.lineTo(-18,13);ctx.closePath();ctx.fill();ctx.fillStyle='#fff';ctx.fillRect(-8,-3,13,6);ctx.restore();s.enemies.forEach(e=>{ctx.save();ctx.translate(e.x,e.y);ctx.fillStyle='#ff718b';ctx.beginPath();ctx.moveTo(-18,0);ctx.lineTo(12,-12);ctx.lineTo(8,0);ctx.lineTo(12,12);ctx.closePath();ctx.fill();ctx.restore();ctx.fillStyle='#54202d';ctx.fillRect(e.x-16,e.y-20,32,3);ctx.fillStyle='#ff9aab';ctx.fillRect(e.x-16,e.y-20,32*e.hp/2,3);});ctx.fillStyle='#7fffd1';s.shots.forEach(b=>{ctx.fillRect(b.x,b.y-2,13,4);});ctx.fillStyle='#ffad75';s.enemyShots.forEach(b=>{ctx.beginPath();ctx.arc(b.x,b.y,4,0,7);ctx.fill();});ctx.fillStyle='#ffe49a';s.particles.forEach(p=>{ctx.globalAlpha=Math.max(0,p.life/20);ctx.fillRect(p.x,p.y,3,3);});ctx.globalAlpha=1;};
    const end=async()=>{if(!s.active)return;s.active=false;cancelAnimationFrame(s.raf);status.textContent=`SHIP DISABLED · WAVE ${s.wave} · SCORE ${s.score}`;const r=await expansionAction('academy_run',{score:s.score});if(r)status.textContent+=` · +${r.xp} Academy XP`;};
    function frame(now){if(!s.active)return;const dt=Math.min(2,(now-s.last)/16.67||1);s.last=now;s.frame+=dt;const p=s.ship;p.vx+=(keys.has('ArrowRight')||keys.has('d')?0.65:0)-(keys.has('ArrowLeft')||keys.has('a')?0.65:0);p.vy+=(keys.has('ArrowDown')||keys.has('s')?0.65:0)-(keys.has('ArrowUp')||keys.has('w')?0.65:0);p.vx*=.88;p.vy*=.88;p.x=Math.max(28,Math.min(850,p.x+p.vx*dt));p.y=Math.max(55,Math.min(390,p.y+p.vy*dt));s.shielding=(keys.has('Shift')||s.shielding)&&s.shield>0;if(s.shielding)s.shield=Math.max(0,s.shield-.25*dt);else s.shield=Math.min(100,s.shield+.07*dt);
      if(keys.has(' ' )&&s.frame%8<dt*1.5)fire();if(s.frame%75<dt*1.5){s.enemies.push({x:930,y:55+Math.random()*320,hp:2+Math.floor(s.wave/3),speed:2.1+Math.random()*1.3+s.wave*.12,cool:25+Math.random()*60});}
      s.enemies.forEach(e=>{e.x-=e.speed*dt;e.cool-=dt;if(e.cool<=0){s.enemyShots.push({x:e.x-12,y:e.y,vx:-4.2-s.wave*.12,vy:(p.y-e.y)*.012});e.cool=55+Math.random()*35;} });
      s.shots.forEach(b=>{b.x+=b.vx*dt;b.y+=b.vy*dt;});s.enemyShots.forEach(b=>{b.x+=b.vx*dt;b.y+=b.vy*dt;});
      s.shots=s.shots.filter(b=>b.x<930&&b.y>0&&b.y<420);s.enemyShots=s.enemyShots.filter(b=>b.x>-20&&b.y>0&&b.y<420);
      for(const b of s.shots){const e=s.enemies.find(e=>e.hp>0&&Math.hypot(e.x-b.x,e.y-b.y)<24);if(e){e.hp-=1;b.x=1000;s.score+=10;if(e.hp<=0){s.score+=25;for(let i=0;i<9;i++)s.particles.push({x:e.x,y:e.y,life:20});}}}
      for(const b of s.enemyShots){if(Math.hypot(b.x-p.x,b.y-p.y)<19){b.x=-100;if(s.shielding&&s.shield>0)s.shield=Math.max(0,s.shield-13);else s.hp-=12;}}
      for(const e of s.enemies){if(e.hp>0&&Math.hypot(e.x-p.x,e.y-p.y)<25){e.hp=0;if(s.shielding)s.shield=Math.max(0,s.shield-18);else s.hp-=18;}}
      s.enemies=s.enemies.filter(e=>e.hp>0&&e.x>-50);s.particles.forEach(x=>x.life-=dt);s.particles=s.particles.filter(x=>x.life>0);if(s.score>=s.wave*250){s.wave++;status.textContent=`WAVE ${s.wave} · HOSTILES INTENSIFY`;}scoreEl.textContent=s.score+' CREDITS';draw();if(s.hp<=0){end();return;}s.raf=requestAnimationFrame(frame);}
    root.querySelector('#sfDogfightStart').onclick=start;root.querySelector('#sfDogfightFire').onclick=fire;root.querySelector('#sfDogfightShield').onpointerdown=()=>{s.shielding=true;};root.querySelector('#sfDogfightShield').onpointerup=()=>{s.shielding=false;};root.querySelectorAll('[data-flight]').forEach(b=>{const k=b.dataset.flight;b.onpointerdown=e=>{e.preventDefault();keys.add(k);};b.onpointerup=b.onpointercancel=b.onpointerleave=()=>keys.delete(k);});
    const down=e=>{if(!root.isConnected)return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','Shift','w','a','s','d','W','A','S','D'].includes(e.key)){keys.add(e.key==='W'?'w':e.key==='A'?'a':e.key==='S'?'s':e.key==='D'?'d':e.key);if(e.key===' ')e.preventDefault();}};const up=e=>{keys.delete(e.key);};window.addEventListener('keydown',down);window.addEventListener('keyup',up);draw();
  }
  const SF_TECH_GUIDES = {
    ion:{purpose:'Replaces chemical and conventional thrusters with high-efficiency ion drives.',impact:'Every fleet gains strategic mobility. It is the first major step toward reliable interstellar operations.',use:'Choose this early when you need to reach deposits, settlement sites and distant systems before rivals.',tradeoff:'It improves movement, not combat strength or protection.'},
    warp:{purpose:'Creates stable, charted warp corridors between navigational reference points.',impact:'Nebulae and asteroid fields become less costly to cross; merchant escorts become available to eligible governments.',use:'Best for wide empires, trade networks and explorers that must cross difficult terrain.',tradeoff:'It depends on Ion Drives and does not make every anomaly safe.'},
    slip:{purpose:'Uses controlled slipstream envelopes to reduce travel drag and improve sensor reach.',impact:'Adds movement and vision to fleets and opens advanced carrier and command technologies.',use:'A strong mid-game mobility choice for a growing frontier or widely separated colonies.',tradeoff:'High energy engineering is expensive and does not replace local supply infrastructure.'},
    beam:{purpose:'Focuses shipboard energy weapons into tighter, more coherent firing beams.',impact:'Raises fleet attack strength and opens advanced mechanized ground formations.',use:'A reliable first military investment when hostile patrols or rival fleets are becoming common.',tradeoff:'More damage does not compensate for poor positioning or inadequate shields.'},
    range:{purpose:'Integrates predictive targeting, long-baseline sensors and coordinated fire control.',impact:'Extends fleet engagement range and unlocks artillery and missile units.',use:'Use it to control approach lanes and soften fortified targets before close engagement.',tradeoff:'Long-range weapons still need reconnaissance and can be vulnerable at close quarters.'},
    sing:{purpose:'Contains a microscopic singularity inside a heavily shielded weapon assembly.',impact:'Greatly increases attack power and allows shots to bypass part of an enemy shield envelope.',use:'A capital-ship technology for breaking heavily shielded formations.',tradeoff:'Its cost and prerequisites make it a deliberate investment, not an early defensive solution.'},
    shield:{purpose:'Dynamically redistributes shield energy to absorb incoming fire more efficiently.',impact:'Increases fleet shield capacity and regeneration.',use:'A strong early choice when fleets are exposed to repeated skirmishes or long expeditions.',tradeoff:'Shields do not prevent hull damage once depleted.'},
    nano:{purpose:'Deploys repair nanites that inspect, seal and rebuild damaged hull sections.',impact:'Improves fleet recovery between engagements.',use:'Valuable for remote fleets that cannot return to a shipyard after every battle.',tradeoff:'Repair systems do not prevent a fleet from being destroyed in a single engagement.'},
    aegis:{purpose:'Links colony defenses, orbital batteries and local shield generators into a common protection grid.',impact:'Strengthens colonies and improves defensive installations.',use:'Prioritize it when you have several valuable colonies or contested borders.',tradeoff:'It is infrastructure-heavy and does not replace mobile response forces.'},
    xeno:{purpose:'Studies alien biochemistry, soil ecologies and non-human food systems.',impact:'Improves food production and population growth; opens medical and diplomatic research.',use:'A strong foundation for a growing settlement network and multi-species empire.',tradeoff:'Its benefits are strongest when you have colonies and population to support.'},
    fab:{purpose:'Uses programmable matter and nanofabricators to reduce industrial waste.',impact:'Improves alloy production and lowers construction costs; opens advanced industrial systems.',use:'Choose it before a major shipbuilding or megastructure program.',tradeoff:'It does not create raw resources; extraction and logistics still matter.'},
    carto:{purpose:'Maps gravitational contours and quantum reference points to chart space beyond ordinary sensor range.',impact:'Improves vision and scanning; unlocks frontier exploration units and advanced sensor research.',use:'Essential for revealing new routes, special tiles and settlement opportunities.',tradeoff:'Information is only useful when you have ships capable of reaching what you discover.'},
    robotics:{purpose:'Builds reliable autonomous labor, construction and combat platforms.',impact:'Unlocks engineers, defense specialists and several robotic military formations.',use:'A flexible choice for empires that need to develop remote territory or field specialist troops.',tradeoff:'Robotic units are specialized assets and still require production capacity and resources.'},
    exosuits:{purpose:'Combines powered armor, load-bearing frames and battlefield control systems.',impact:'Unlocks heavier mechanized infantry and species-specific assault formations.',use:'Use when ordinary infantry cannot survive concentrated fire or breach fortified positions.',tradeoff:'Heavy formations are more expensive and less suited to reconnaissance.'},
    carrier:{purpose:'Coordinates carrier flight decks, strike craft, embarked troops and escort formations.',impact:'Unlocks fleet carriers and assault transport cruisers.',use:'Choose it when you need to project force across long distances or transport ground units.',tradeoff:'Carriers are valuable targets and should operate with escorts.'},
    dreadnought:{purpose:'Standardizes the reactor, armor and command architecture required for super-heavy capital ships.',impact:'Unlocks dreadnoughts and late-era siege formations.',use:'A late-game fleet anchor for decisive battles and heavily defended systems.',tradeoff:'Very expensive, slow and dependent on a secure industrial base.'},
    command:{purpose:'Links multiple command vessels through secure strategic networks and shared battle telemetry.',impact:'Unlocks additional command cruisers and advanced fleet coordination.',use:'Useful in large empires operating several independent expeditionary fleets.',tradeoff:'Command ships are force multipliers, not substitutes for combat ships.'},
    sensors:{purpose:'Builds a distributed network of long-range sensor arrays and deep-space listening posts.',impact:'Reveals distant contacts and improves anomaly detection.',use:'A high-value defensive and exploratory investment before entering unknown regions.',tradeoff:'Sensors reveal signals; they do not guarantee that a contact is friendly or reachable.'},
    gravmap:{purpose:'Measures gravitational lensing and spatial curvature to identify hidden routes and structures.',impact:'Reveals wormholes, temporal rifts and hidden installations; unlocks specialized constructs.',use:'Research when the known frontier begins to contain inaccessible anomalies.',tradeoff:'Some mapped phenomena remain dangerous even after they are understood.'},
    xenology:{purpose:'Develops shared scientific protocols for communicating with unfamiliar life and civilizations.',impact:'Opens advanced encounters, peaceful first contact and specialist expeditionary troops.',use:'Prioritize before attempting diplomacy with unknown species or investigating living worlds.',tradeoff:'First contact still depends on the other civilization’s goals and trust.'},
    cloak:{purpose:'Bends selected sensor emissions around a vessel using phase-shifted field geometry.',impact:'Unlocks cloaking systems for eligible fleets and stealth-oriented units.',use:'Use for reconnaissance, ambushes and avoiding stronger patrols.',tradeoff:'Stealth is not invulnerability; dedicated counter-sensors can expose a cloaked ship.'},
    countercloak:{purpose:'Compares sensor echoes across multiple bands to identify phase-displaced objects.',impact:'Reveals cloaked fleets near equipped sensor installations and supports electronic warfare.',use:'A defensive priority when hostile stealth activity is suspected.',tradeoff:'Coverage depends on sensor infrastructure and local positioning.'},
    archaeology:{purpose:'Combines remote sensing, material analysis and contextual excavation to interpret precursor sites.',impact:'Opens deeper mystery chains and rare civilization-specific discoveries.',use:'Choose when your explorers are finding ruins, ancient signals or unusual artifacts.',tradeoff:'Archaeological rewards are uncertain and can involve dangerous sites.'},
    diplomacy:{purpose:'Establishes translation, treaty and intergovernmental protocols for sustained contact.',impact:'Improves diplomatic action generation and unlocks formal treaties.',use:'Useful when independent powers and rival civilizations become important to your strategy.',tradeoff:'Diplomacy creates options, not guaranteed agreements.'},
    logistics:{purpose:'Standardizes fleet replenishment, mobile depots and supply planning across distant theaters.',impact:'Unlocks Field Logistics Companies and dedicated fleet tenders.',use:'Select it before maintaining several remote colonies or fleets far from shipyards.',tradeoff:'Support ships have limited direct combat value and need protection.'},
    electronic_warfare:{purpose:'Combines signal deception, sensor jamming and electronic countermeasures.',impact:'Unlocks stealth frigates and signal-jammer teams.',use:'A strong choice for scouting dangerous borders and disrupting enemy targeting.',tradeoff:'Electronic warfare works best alongside conventional combat units.'},
    orbital_warfare:{purpose:'Coordinates orbital fire, landing windows and protected troop insertion.',impact:'Unlocks orbital assault troops and specialized strike craft.',use:'Choose it when you intend to capture defended systems or support planetary invasions.',tradeoff:'Orbital assault is resource-intensive and vulnerable without air and fleet superiority.'},
    xenomedical:{purpose:'Creates compatible medical protocols, field stabilizers and multi-species evacuation systems.',impact:'Unlocks medical response formations and dedicated evacuation vessels.',use:'Valuable for prolonged campaigns, mixed-species colonies and high-value expedition crews.',tradeoff:'Medical support preserves forces but does not increase their offensive power.'},
    deep_survey:{purpose:'Uses long-baseline interferometry and autonomous probes to analyze distant anomalies.',impact:'Unlocks the Pathfinder Survey Cruiser and Anomaly Survey Teams.',use:'A frontier-focused branch for finding special tiles, ancient sites and new routes safely.',tradeoff:'Survey assets are lightly armed and should avoid hostile contact.'},
    industrial_automation:{purpose:'Connects autonomous fabrication, robotic maintenance and modular construction systems.',impact:'Unlocks Autonomous Sapper Swarms and Construction Arks.',use:'Ideal for building infrastructure in remote systems without diverting combat fleets.',tradeoff:'Automation still consumes materials and requires a secure supply chain.'},
    void_navigation:{purpose:'Models unstable spatial topology and equips ships to navigate through non-Euclidean routes.',impact:'Unlocks the Void Seeker and Void Guard formations.',use:'An advanced frontier technology for reaching regions hidden behind spatial hazards.',tradeoff:'Void routes are unpredictable; maintain fallback routes and rescue capacity.'},
    descent:{purpose:'Integrates the civilization’s most advanced scientific, industrial and navigational systems into a single ascension program.',impact:'Completes the campaign’s principal technological victory pathway.',use:'Pursue it when your empire can protect and sustain a galaxy-scale research effort.',tradeoff:'The project is a strategic commitment and does not itself guarantee survival.'}
  };
  function sfArt(kind, item={}) {
    const branch=String(item.branch||item.domain||kind).toLowerCase();
    const palette=kind==='technologies'?({propulsion:['#7be7ff','#245d9a'],weapons:['#ff9b72','#8b2d42'],defense:['#9bceff','#315b93'],science:['#b5a2ff','#55409a'],ascension:['#f8d77c','#9b692e'],logistics:['#83e0c1','#276c64'],electronic:['#d3a7ff','#5b3c8b'],orbital:['#ffad84','#8a4d39'],medicine:['#9df0d2','#34765f'],exploration:['#82e6f1','#236a7b'],industry:['#e8c27c','#80602f']})[branch]||['#9ed8ed','#315c78']:item.domain==='space'?['#9ce7ff','#245d9a']:['#f0d18c','#805a31'];
    const [a,b]=palette;
    let shape='';
    if(kind==='technologies') shape='<circle cx="48" cy="43" r="20"/><path d="M48 8v13M48 65v13M13 43h13M70 43h13M23 18l9 9M64 59l9 9M73 18l-9 9M32 59l-9 9"/><path d="M48 29l5 10 11 4-11 5-5 11-5-11-11-5 11-4z"/>';
    else if(item.domain==='space'||kind==='ships') shape='<path d="M48 8 60 32 82 49 62 54 55 75 48 64 41 75 34 54 14 49 36 32Z"/><path d="M48 15 48 60M36 45 60 45"/><path d="M29 49 8 62 34 59M67 49 88 62 62 59"/>';
    else if(kind==='units'||item.domain==='ground') shape='<path d="M48 13c-8 0-13 6-13 14 0 6 3 10 7 13l-2 7-12 7-5 20h50l-5-20-12-7-2-7c4-3 7-7 7-13 0-8-5-14-13-14Z"/><path d="m30 49-13 12 6 6 17-10M66 49l13 12-6 6-17-10M40 72v12M56 72v12"/>';
    else if(kind==='buildings') shape='<path d="M12 78h72V37L48 12 12 37Z"/><path d="M25 43h12v12H25zM59 43h12v12H59zM41 56h14v22H41z"/>';
    else if(kind==='threats') shape='<path d="M48 7 59 27 81 20 74 43 91 57 66 62 62 85 45 70 25 83 28 58 7 46 30 35Z"/><circle cx="48" cy="46" r="9"/>';
    else shape='<path d="M48 8 59 34 86 43 59 53 48 80 37 53 10 43 37 34Z"/><circle cx="48" cy="43" r="8"/>';
    return `<svg viewBox="0 0 96 96" role="img" aria-label="${esc(item.name||kind)} illustration" class="sf-illustration"><defs><linearGradient id="sfGrad" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><circle cx="48" cy="48" r="43" fill="#071522" stroke="${a}" stroke-opacity=".42"/><g fill="url(#sfGrad)" stroke="${a}" stroke-width="1.5" stroke-linejoin="round">${shape}</g><circle cx="48" cy="43" r="3" fill="#f5fbff" opacity=".9"/></svg>`;
  }
  function sfUnitGuide(id,u={}) {
    const space=u.domain==='space', name=u.name||id, roleMap={settler:['Colony establishment','Carries the people, equipment and modular habitat systems required to establish a permanent settlement.','Found new cities on safe, unoccupied systems; protect it until the colony is established.','Unarmed and vulnerable. Keep it away from hostile fleets.'],scout:['Reconnaissance','Fast, low-cost field unit for revealing nearby hexes and locating routes, resources and contacts.','Use its movement and vision to screen the frontier and identify safe routes.','Light armor and modest firepower make it a poor line fighter.'],explorer:['Deep exploration','Specialist survey unit focused on anomalies, special tiles, precursor sites and frontier discoveries.','Assign autonomous priorities and let it work ahead of settlers and heavier fleets.','Avoid prolonged combat; its value is information and discoveries.'],mechs:['Mechanized assault','Armored walker designed to absorb fire and break defended positions.','Pair with infantry, scouts and artillery; use it to hold a breach after the first attack.','Slow and expensive compared with light infantry.'],mobile_artillery:['Indirect fire support','Mobile long-range weapon platform that attacks targets beyond ordinary infantry reach.','Keep it behind a screen and use scouts to reveal targets.','Fragile when flanked or caught at close range.'],medic:['Medical support','Field treatment company that helps friendly ground formations recover between engagements.','Attach it to durable infantry or mechanized groups during extended campaigns.','Low attack output; protect it from direct engagement.'],carrier:['Force projection','Large hangar ship that transports ground units and supports operations far from home.','Use escorts and plan landing zones before deploying embarked forces.','Expensive and vulnerable when isolated.'],dreadnought:['Capital-ship linebreaker','Heavily armored super-capital vessel built to dominate decisive fleet engagements.','Anchor a battle line with escorts, supply and reconnaissance support.','Slow, costly and an obvious strategic target.'],fleet_tender:['Fleet sustainment','Mobile repair, stores and support ship intended to keep expeditionary fleets operating.','Keep it behind combat ships and use it to sustain long-range operations.','Limited offensive capability; never send it forward alone.'],survey_cruiser:['Deep-space survey','Long-range sensor cruiser for charting unknown systems and analyzing spatial phenomena.','Assign it to unexplored frontiers and protect it with an escort.','Lightly armed for its size; disengage from hostile contacts.'],stealth_frigate:['Stealth reconnaissance and raiding','Low-signature escort designed to observe, approach and withdraw before an enemy can organize.','Use it for scouting, screening and opportunistic attacks on isolated targets.','Counter-stealth arrays and concentrated fire are dangerous counters.'],orbital_bomber:['Orbital strike','Fast strike craft specialized in coordinated attacks against fortified ground positions.','Pair with fleet superiority and orbital assault troops.','Poor choice for holding territory or fighting heavy capital ships.'],anomaly_surveyors:['Anomaly investigation','Specialist field team equipped to study unstable phenomena and precursor installations.','Send after scouts reveal a site; bring escorts where hazards are unknown.','Not designed for frontline combat.'],xenomedics:['Advanced medical support','Multi-species trauma and evacuation specialists for sustained planetary operations.','Deploy with mixed-species expeditionary forces and high-value heroes.','Support role; requires protection.']};
    let [role,purpose,tactics,weakness]=roleMap[id]||[space?'Fleet vessel':'Ground formation',u.desc||`${name} is a specialized ${space?'spacecraft':'ground unit'} in your civilization’s force structure.`,space?'Use it with a balanced fleet and assign it a role that complements your other ships.':'Deploy it with reconnaissance and support units; avoid sending it unsupported.',space?'Its effectiveness depends on fleet composition, positioning and supply.':'Its effectiveness depends on terrain, support and the enemy force it faces.'];
    const stats=space?(S?.shipDesigns?.[id]||{}):(S?.groundUnits?.[id]||{});
    const stat=(label,v)=>`<span class="sf-stat-pill"><small>${label}</small><b>${Number(v)||0}</b></span>`;
    return {role,purpose,tactics,weakness,stats:`${stat('HULL',stats.hp)}${stat('SHIELD',stats.shield)}${stat('ATTACK',stats.atk)}${stat('MOVE',stats.move)}${stat('VISION',stats.vision)}${stat('RANGE',stats.range)}`};
  }
  function sfTechGuide(id,t={}) {
    const g=SF_TECH_GUIDES[id]||{};const unlockedUnits=Object.values(S?.unitRoster||{}).filter(u=>u.tech===id).map(u=>u.name);
    const req=(t.req||[]).map(r=>S?.techs?.[r]?.name||r);
    return {purpose:g.purpose||t.desc||'Research expands your civilization’s scientific and strategic capabilities.',impact:g.impact||t.desc||'Unlocks new capabilities for your empire.',use:g.use||'Choose this technology when it supports your current strategic plan.',tradeoff:g.tradeoff||'Consider its research cost and prerequisites before committing.',req,unlocks:unlockedUnits};
  }
  function renderResearchPanel() {
    if (!me) return;
    const tree=me.techTree&&typeof me.techTree==='object'?me.techTree:{};
    const techs=Object.entries(tree),current=me.researching,rp=Number(me.research)||0,income=Number(me.researchIncome)||0,target=current&&tree[current];
    $('rpInfo').textContent=`${Math.floor(rp)} RP · +${income}/cycle · ${me.name||'Your civilization'}`;
    if(!techs.length){$('techs').innerHTML='<div class="panel-error">Technology data has not arrived from the server yet. Wait for the next game-state update, then reopen EMPIRE → TECH.</div>';return;}
    const branches=[...new Set(techs.map(([,t])=>t.branch||'Other'))];
    const currentCost=Math.max(1,Number(target?.cost)||1);
    $('techs').innerHTML=`<div class="tech-command"><b>RESEARCH DIRECTORATE</b><span>${target?`Currently researching ${esc(target.name||current)} — ${Math.min(100,Math.floor(rp/currentCost*100))}% complete`:'Choose a research project. Each branch develops a different part of your civilization.'}</span><div class="bar"><i style="width:${target?Math.min(100,rp/currentCost*100):0}%"></i></div><small>${target?`${Math.floor(rp)} / ${currentCost} RP · +${income} RP per cycle`:`${Math.floor(rp)} RP available · +${income} RP per cycle`} · ${techs.filter(([,t])=>t.owned).length}/${techs.length} technologies mastered</small></div><div class="tech-tree-intro"><b>HOW TO READ THE TREE</b><span>Each research card shows its visual discipline, practical effect, prerequisites and units or systems it unlocks. Open TECHNICAL BRIEFING before committing research. Locked cards identify the missing prerequisites.</span></div><label class="research-picker-label">QUICK SELECT RESEARCH<select id="quickTechChoice"><option value="">CHOOSE AN AVAILABLE TECHNOLOGY</option>${techs.filter(([,t])=>!t.owned&&t.available).map(([id,t])=>`<option value="${esc(id)}">${esc(t.name||id)} · ${t.cost||0} RP</option>`).join('')}</select></label>`+branches.map(branch=>{
      const rows=techs.filter(([,t])=>(t.branch||'Other')===branch);if(!rows.length)return'';
      return `<section class="tech-branch"><div class="tech-branch-heading"><span class="tech-branch-art">${sfArt('technologies',{branch,name:branch})}</span><div><h4>${esc(branch.toUpperCase())}</h4><small>${rows.length} research projects · ${rows.filter(([,t])=>t.owned).length} completed</small></div></div><div class="tech-node-grid">${rows.map(([id,t])=>{
        const guide=sfTechGuide(id,t),cost=Math.max(1,Number(t.cost)||1),status=t.owned?'RESEARCHED':current===id?`${Math.min(100,Math.floor(rp/cost*100))}% COMPLETE`:t.available?`${cost} RP`:'PREREQUISITES MISSING';
        const missing=guide.req.filter((_,i)=>!(t.req||[])[i]||!me.techTree?.[(t.req||[])[i]]?.owned);
        return `<article class="tech-node ${t.owned?'owned':''} ${current===id?'researching':''} ${!t.owned&&!t.available?'locked':''}"><div class="tech-node-top"><div class="tech-node-art">${sfArt('technologies',{branch,name:t.name})}</div><div class="tech-node-title"><small>${esc(branch)} · ${esc(id.replaceAll('_',' ').toUpperCase())}</small><b>${esc(t.name||id)}</b><span class="tech-status">${status}</span></div></div><p class="tech-node-summary">${esc(guide.purpose)}</p><div class="tech-node-meta"><span>◈ ${cost} RP</span><span>${t.req?.length?`↳ ${t.req.map(r=>esc(tree[r]?.name||r)).join(' + ')}`:'FOUNDATIONAL'}</span></div><details class="tech-briefing"><summary>TECHNICAL BRIEFING · EFFECTS & STRATEGY</summary><div class="tech-briefing-body"><b>What this research does</b><p>${esc(guide.impact)}</p><b>When to research it</b><p>${esc(guide.use)}</p><b>Limitations / trade-offs</b><p>${esc(guide.tradeoff)}</p>${guide.req.length?`<b>Prerequisite technologies</b><p>${guide.req.map(esc).join(' · ')}</p>`:''}${guide.unlocks.length?`<b>New production options</b><div class="tech-unlock-list">${guide.unlocks.map(esc).join(' · ')}</div>`:''}</div></details><button type="button" class="tech-research-button" data-t="${esc(id)}" ${t.available&&!t.owned?'':'disabled'}>${t.owned?'✓ COMPLETED':current===id?'CURRENT PROJECT':t.available?'BEGIN RESEARCH':`LOCKED · ${missing.length?missing.map(esc).join(', '):'PREREQUISITES'}`}</button></article>`;
      }).join('')}</div></section>`;
    }).join('');
    (function researchQueuePanel(){
      const box=document.createElement('section');box.className='research-queue-box';box.id='researchQueueBox';
      const queued=(me.researchQueue||[]).filter(id=>tree[id]&&!tree[id].owned);
      const options=techs.filter(([id,t])=>!t.owned&&id!==current&&!queued.includes(id));
      box.innerHTML=`<b>RESEARCH QUEUE · ${queued.length}/5</b><span>Queued projects start automatically when the current one finishes, so the science council never sits idle.</span><div class="rq-list">${queued.length?queued.map((id,i)=>`<span class="rq-chip">${i+1}. ${esc(tree[id].name||id)} <button type="button" data-rq-remove="${esc(id)}" aria-label="Remove from queue">✕</button></span>`).join(''):'<em>Queue is empty.</em>'}</div><div class="rq-add"><select id="rqChoice"><option value="">ADD TO QUEUE…</option>${options.map(([id,t])=>`<option value="${esc(id)}">${esc(t.name||id)}${t.available?'':' (needs prerequisites)'}</option>`).join('')}</select><button type="button" id="rqAdd" ${queued.length>=5?'disabled':''}>QUEUE</button></div>`;
      $('techs').prepend(box);
      box.querySelector('#rqAdd')?.addEventListener('click',()=>{const v=box.querySelector('#rqChoice').value;if(v)send('researchQueue',{op:'add',tech:v}).then(r=>r&&r.ok&&toast('Added to the research queue.'));});
      box.querySelectorAll('[data-rq-remove]').forEach(b=>b.addEventListener('click',()=>send('researchQueue',{op:'remove',tech:b.dataset.rqRemove})));
    })();
    $('quickTechChoice')?.addEventListener('change', event => { if (event.target.value) send('research', { tech: event.target.value }).then(r => r && r.ok && toast('Research selected.')); });
    $('techs').querySelectorAll('[data-t]').forEach(button=>button.addEventListener('click',()=>{if(button.disabled)return;const id=button.dataset.t;send('research',{tech:id}).then(r=>r&&r.ok&&toast(`${tree[id]?.name||id} selected for research.`));}));
  }

  function renderEmpire() {
    const E = wallet(), cur = me.researching;
    const civ = me.civ || {}, rels = me.relations || [];
    const peers=(S.players||[]).filter(x=>x.id!==me.id); if(!peers.some(x=>x.id===selectedDiplomacyTarget))selectedDiplomacyTarget=peers[0]?.id||null;
    const peer=peers.find(x=>x.id===selectedDiplomacyTarget), relation=peer?rels.find(x=>x.id===peer.id)||{status:'neutral'}:{status:'neutral'};
    const rivalButtons=(S.factions||[]).filter(f=>f.met&&!f.locked).map(f=>`<button data-rival-diplo="${f.id}">${esc(f.name)} · ${f.stance.toUpperCase()}</button>`).join('');
    const diploButtons=peer?(relation.status==='proposed'&&relation.proposer!==me.id?`<button data-player-diplo="${peer.id}" data-stance="accept">ACCEPT ALLIANCE</button><button data-player-diplo="${peer.id}" data-stance="war">DECLARE WAR</button>`:relation.status==='allied'?`<button data-player-diplo="${peer.id}" data-stance="peace">END ALLIANCE</button><button data-player-diplo="${peer.id}" data-stance="war">DECLARE WAR</button>`:relation.status==='war'?`<button data-player-diplo="${peer.id}" data-stance="peace">MAKE PEACE</button>`:`<button data-player-diplo="${peer.id}" data-stance="propose">PROPOSE ALLIANCE</button><button data-player-diplo="${peer.id}" data-stance="war">DECLARE WAR</button>`):'<small>Other captains appear when they join.</small>';
    const era=civ.era||{name:'Frontier Age',progress:0,next:'Industrial Age'};
    const edicts=Object.entries(S.civEdicts||{}).map(([id,d])=>`<option value="${id}">${esc(d.name)} · ${d.cost} influence</option>`).join('');
    $('civManagement').innerHTML = `<div class="civ-top"><div><small>YOUR CIVILIZATION · AGE ${era.index+1||1}</small><b>${esc(civ.name || me.name + ' Dominion')}</b><span>${esc(era.name)} · ${esc(civ.profile?.species || 'Human')} · ${esc(FORCE_OPTIONS.find(x=>x[0]===civ.profile?.forceAttunement)?.[1]||'Gravity Attuned')} · ${esc(civ.government || 'Republic')} · ${esc(civ.profile?.doctrine || civ.policy || 'Frontier Development')} · ${civ.cities || 0} CITIES · ${civ.territory || 0} HEXES · ${civ.score || 0} POWER</span></div><div class="civ-selects"><select id="govChoice">${['Republic','Technocracy','Merchant League','Militarist Directorate','Ecological Compact'].map(x=>`<option ${civ.government===x?'selected':''}>${x}</option>`).join('')}</select><select id="policyChoice">${['balanced','industrial','research','expansion','prosperity','defense'].map(x=>`<option value="${x}" ${civ.policy===x?'selected':''}>${x.toUpperCase()}</option>`).join('')}</select></div></div><div class="era-progress"><div><b>AGE ADVANCEMENT</b><span>${era.next?`${era.progress}% toward ${esc(era.next)}`:'Ascendant civilization achieved'}</span></div><div class="bar"><i style="width:${era.progress||0}%"></i></div></div><div class="edict-control"><div><b>${civ.edict?`ACTIVE · ${esc(civ.edict.name)}`:'CIVILIZATION-WIDE EDICT'}</b><small>${civ.edict?`${esc(civ.edict.desc)} · expires after cycle ${civ.edict.expires}`:'Spend influence to direct your civilization for three cycles.'}</small></div><select id="edictChoice"><option value="">SELECT EDICT</option>${edicts}</select><button id="issueEdict" ${civ.edict||E.influence<18?'disabled':''}>ISSUE</button></div><div class="civ-queue"><b>DIPLOMATIC ACTION RESERVE · ${civ.diplomacyAP||0} DAP</b><span>+${civ.diplomacyIncome||0} DAP per cycle · Build Embassies, Consulates, Diplomatic Quarters, Communications Hubs or Intelligence Directorates to increase generation.</span></div><div class="civ-queue"><b>INDUSTRIAL SUPPLY CHAIN</b><span>${Object.entries(civ.stockpiles||{}).filter(([,n])=>n>0).map(([k,n])=>`${k}: ${n}`).join(' · ') || 'Extract titanium / xenocrystal for refineries; helium for trade exchanges.'}</span></div><div class="civ-diplomacy"><b>PLAYER DIPLOMACY · TRADE REQUIRES ALLIANCE</b><div class="civ-diplo-row"><select id="playerTarget">${peers.map(x=>{const r=rels.find(y=>y.id===x.id)||{status:'neutral'};return `<option value="${x.id}" ${x.id===selectedDiplomacyTarget?'selected':''}>${esc(x.name)} · ${r.status.toUpperCase()} · ${x.civ?.score||0} POWER</option>`;}).join('')}</select>${diploButtons}</div><div class="civ-rivals"><small>RIVALS · ${(S.rivals||[]).map(r=>`${esc(r.name)} ${r.cities}C · ${r.score} POWER`).join(" / ")}</small>${rivalButtons}</div></div>`;

    $('govChoice').onchange=e=>send('civGovernment',{government:e.target.value}); $('policyChoice').onchange=e=>send('civPolicy',{policy:e.target.value});
    $('issueEdict')?.addEventListener('click',()=>{const id=$('edictChoice').value;if(id)send('civEdict',{edict:id}).then(r=>r&&r.ok&&toast('Civilization edict enacted.'));});
    $('playerTarget')?.addEventListener('change',e=>{selectedDiplomacyTarget=e.target.value;renderEmpire();}); $('civManagement').querySelectorAll('[data-player-diplo]').forEach(b=>b.onclick=()=>send('playerDiplomacy',{target:b.dataset.playerDiplo,stance:b.dataset.stance})); $('civManagement').querySelectorAll('[data-rival-diplo]').forEach(b=>b.onclick=()=>send('diplomacy',{faction:b.dataset.rivalDiplo}));
    renderResearchPanel();
    const here = fleet && S.colonies.find(c => c.q === fleet.q && c.r === fleet.r), atHome = !!(here && here.ownerPid === me.id), activeHero = S.fleets.some(x => x.owner === 'terran' && x.playerId === me.id && x.unitDesign === 'hero');
    const loot = me.loot || []; $('relicCount').textContent = `${loot.length} ITEM${loot.length === 1 ? '' : 'S'} · ${loot.filter(x => (S.relicDefs[x.id] || {}).rarity === 'legendary').length} LEGENDARY`;
    const inventory = loot.length ? loot.map(item => { const d = S.relicDefs[item.id]; if (!d) return ''; const shipOk = atHome && here.buildings.includes('shipyard') && d.slot === 'ship' && fleet.ap > 0 && !me.ready; const colonyOk = atHome && here.buildings.includes('lab') && d.slot === 'colony' && fleet.ap > 0 && !me.ready; const actions = d.slot === 'ship' ? `<button data-equip-ship="${esc(item.uid)}" ${shipOk ? '' : 'disabled'}>INSTALL ON SHIP</button>` : d.slot === 'colony' ? `<button data-equip-colony="${esc(item.uid)}" ${colonyOk ? '' : 'disabled'}>INSTALL AT COLONY</button>` : d.slot === 'hero' ? `<span class="relic-hint">Use at a Planetary Barracks to awaken a hero.</span>` : `<span class="relic-hint">Crafting material</span>`; return `<div class="relic-item"><div class="relic-icon" style="--rarity:${d.color}">✦</div><div class="relic-info"><b>${esc(d.name)} <i class="rarity">${d.rarity}</i></b><span>${esc(d.desc)}</span></div><div class="relic-actions">${actions}</div></div>`; }).join('') : '<div class="relic-empty">No relics yet. Defeat rival fleets, raid strongholds, and investigate the Reach to find alien technology.</div>';
    const shardCount = loot.filter(x => x.id === 'singularity_shard').length, canCraft = me.class === 'Builder' && atHome && here.buildings.includes('lab') && !!(me.techTree.sing && me.techTree.sing.owned) && shardCount >= 2 && fleet.ap > 0 && !me.ready && E.credits >= 180 && E.alloys >= 140 && E.crystals >= 100;
    const canHero = atHome && here.buildings.includes('barracks') && loot.some(x => x.id === 'void_echo') && !me.heroCreated && !activeHero && fleet.ap > 0 && !me.ready && E.credits >= 100 && E.alloys >= 100 && E.crystals >= 40;
    const installed = S.fleets.filter(x => x.owner === 'terran' && x.playerId === me.id && x.relics && x.relics.length).map(x => `<span>${esc(x.name)}: ${x.relics.map(id => esc((S.relicDefs[id] || {}).name || id)).join(' · ')}</span>`).concat(S.colonies.filter(c => c.ownerPid === me.id && c.relics && c.relics.length).map(c => `<span>${esc(c.name)}: ${c.relics.map(id => esc((S.relicDefs[id] || {}).name || id)).join(' · ')}</span>`)).join('');
    $('relics').innerHTML = `${inventory}<div class="relic-craft"><b>FORGE · ALIEN ULTRA BLACKHOLE SHIELD <i class="rarity legendary">LEGENDARY</i></b><span>Builder at a colony Research Lab · Singularity Cannons · 2 Singularity Shards · 180 credits, 140 alloys, 100 crystals · 1 AP</span><button data-craft-blackhole ${canCraft ? '' : 'disabled'}>FORGE SHIELD</button></div><div class="relic-craft hero"><b>AWAKEN A VOIDBOUND HERO</b><span>Void Echo · Planetary Barracks · 100 credits, 100 alloys, 40 crystals · 1 AP · one hero per captain</span><div class="hero-create"><input id="heroName" maxlength="22" placeholder="NAME YOUR HERO"><button data-create-hero ${canHero ? '' : 'disabled'}>CREATE HERO</button></div></div>${installed ? `<div class="installed"><b>EQUIPPED RELICS</b>${installed}</div>` : ''}<div class="relic-hint">${atHome ? `At ${esc(here.name)} · ${fleet.ap} AP remaining · ${shardCount}/2 Singularity Shards` : 'Install relics, forge equipment, and awaken heroes while your active fleet is at one of your own colonies.'}</div>`;
    $('relics').querySelectorAll('[data-equip-ship]').forEach(b => b.onclick = () => send('equipRelic', { uid: b.dataset.equipShip, target: 'ship' }).then(r => r && r.ok && toast('Ship relic installed.')));
    $('relics').querySelectorAll('[data-equip-colony]').forEach(b => b.onclick = () => send('equipRelic', { uid: b.dataset.equipColony, target: 'colony' }).then(r => r && r.ok && toast('Settlement relic installed.')));
    const craftBtn = $('relics').querySelector('[data-craft-blackhole]'); if (craftBtn) craftBtn.onclick = () => send('craftRelic', { id: 'blackhole_shield' }).then(r => r && r.ok && toast('Legendary shield forged.'));
    const heroBtn = $('relics').querySelector('[data-create-hero]'); if (heroBtn) heroBtn.onclick = () => send('createHero', { name: $('heroName').value }).then(r => r && r.ok && toast('Your Voidbound Hero has awakened.'));
    $('diplo').innerHTML = `<div class="civ-queue"><b>AVAILABLE DIPLOMATIC ACTION POINTS · ${civ.diplomacyAP||0}</b><span>Use diplomacy to negotiate with rival civilizations and independent powers. Buildings generate DAP every cycle.</span></div>`+(S.factions||[]).map(f => { const cost = 10 + f.stanceIdx * 6, can = f.met && !f.locked && f.stanceIdx < 4; return `<div class="fac"><div class="gl" style="color:${f.color}">${f.glyph}</div><div><b style="color:${f.met ? f.color : '#6d8aa0'}">${f.met ? f.name : 'Unknown power'}</b><span>${f.met ? esc(f.tag) : 'Explore to find them.'}</span>${f.met ? `<span class="stance s-${f.stance}" style="display:inline-block;margin-top:3px">${f.stance.toUpperCase()}</span>` : ''}</div>${f.met ? (f.locked ? '<button disabled>NO TALKS</button>' : `<button data-f="${f.id}" ${can && E.influence >= cost && (civ.diplomacyAP||0)>=1 && fleet && fleet.ap >= 1 && !me.ready ? '' : 'disabled'}>NEGOTIATE<small style="display:block;font-size:.55rem">${f.stanceIdx >= 4 ? 'ALLIED' : '⟡ ' + cost + ' influence · 1 DAP · 1 AP'}</small></button>`) : `<button data-contact="${f.id}" ${(civ.diplomacyAP||0)>=2&&fleet&&fleet.ap>=1&&!me.ready?'':'disabled'}>BROADCAST FIRST CONTACT<small style="display:block;font-size:.55rem">2 DAP · 1 AP</small></button>`}</div>`; }).join('')+`<div class="civ-diplomacy"><b>ADVANCED DIPLOMATIC ACTIONS</b><select id="diploTarget"><optgroup label="PLAYER CIVILIZATIONS">${peers.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('')}</optgroup><optgroup label="GALACTIC POWERS">${(S.factions||[]).filter(x=>x.met).map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('')}</optgroup></select><select id="diploAction"><option value="contact">Establish relations · 1 DAP</option><option value="trade">Trade agreement · 2 DAP</option><option value="research_exchange">Research exchange · 3 DAP</option><option value="non_aggression">Non-aggression pact · 3 DAP</option><option value="alliance">Alliance · 5 DAP</option><option value="mutual_defense">Mutual defense treaty · 5 DAP</option><option value="share_intel">Share intelligence · 2 DAP</option><option value="peace">Make peace · 2 DAP</option><option value="ceasefire">Ceasefire · 2 DAP</option><option value="sanctions">Economic sanctions · 3 DAP</option><option value="ultimatum">Issue ultimatum · 4 DAP</option><option value="withdraw">Demand withdrawal · 2 DAP</option><option value="bribe">Bribe faction · 2 DAP</option><option value="trade_faction">Faction trade · 2 DAP</option><option value="tech_exchange">Technology exchange · 4 DAP</option><option value="assistance">Offer assistance · 3 DAP</option><option value="communicate">Attempt first contact · 2 DAP</option><option value="disrupt">Disrupt hostile communications · 3 DAP</option></select><button id="diploActionButton" ${(civ.diplomacyAP||0)>0&&!me.ready?'':'disabled'}>EXECUTE DIPLOMATIC ACTION</button></div>`;
    $('diplo').querySelectorAll('[data-f]').forEach(b => b.onclick = () => send('diplomacy', { faction: b.dataset.f }));
    $('diplo').querySelectorAll('[data-contact]').forEach(b=>b.onclick=()=>send('diplomaticAction',{target:b.dataset.contact,action:'communicate'}));
    $('diploActionButton')?.addEventListener('click',()=>send('diplomaticAction',{target:$('diploTarget').value,action:$('diploAction').value}));
    const ownCities=S.colonies.filter(c=>c.ownerPid===me.id); if(!ownCities.some(c=>c.id===selectedCityId))selectedCityId=ownCities[0]?.id||null;
    const city=ownCities.find(c=>c.id===selectedCityId);
    $('colonies').innerHTML = ownCities.length ? `<div class="city-picker"><select id="cityFocusChoice">${ownCities.map(c=>`<option value="${c.id}" ${c.id===selectedCityId?'selected':''}>${c.capital?'★ ':''}${esc(c.name)} · POP ${c.pop}</option>`).join('')}</select><span>${ownCities.length} SETTLEMENTS</span></div>${(()=>{const tier=city.tier||1,radius=city.territoryRadius||1,growthPct=city.growthRequired?Math.min(100,(city.growth||0)/city.growthRequired*100):100;return `<div class="col"><b>${esc(city.name)} · ${esc(city.tierName||'Outpost')} · TIER ${tier}</b><button data-city-planner="${esc(city.id)}" style="width:100%;margin:5px 0">🏗 OPEN CITY PLANNER</button><span>${S.kinds[city.kind]||city.kind} · POP ${city.pop} · TERRITORY RADIUS ${radius}</span><div class="bar hp"><i style="width:${city.hp/city.maxHp*100}%"></i></div><div class="bar"><i style="width:${growthPct}%"></i></div><span>${city.buildings.map(b=>(S.builds[b]||{name:b}).name).join(' · ')||'No districts yet'}</span><div class="city-specialty"><select id="citySpecialtyChoice">${(S.citySpecialties||['balanced','industrial','science','agriculture','commerce','fortress','extraction']).map(x=>`<option value="${x}" ${city.specialty===x?'selected':''}>${x.toUpperCase()} DISTRICT FOCUS</option>`).join('')}</select><button id="citySpecialtyButton" ${me.ready||city.specialtyChangedTurn===S.turn||E.influence<8?'disabled':''}>REFORM · 8 INFLUENCE</button></div><div class="queue-line"><select id="cityQueueItem"><optgroup label="GROUND UNITS & COLONISTS">${Object.entries(S.unitRoster||{}).filter(([id,u])=>u.domain==='ground').map(([id,u])=>`<option value="unit:${id}" ${me.unitAvailability?.[id]?.ok===false?'disabled':''}>${u.name}${u.species?' · '+u.species+' ONLY':''}${u.government?' · '+u.government+' ONLY':''} · ${u.turns} cycles · ${Object.entries(u.cost).map(([k,v])=>v+' '+k).join(', ')}${me.unitAvailability?.[id]?.ok===false?' · '+esc(me.unitAvailability[id].reason):''}</option>`).join('')}</optgroup><optgroup label="STARSHIPS">${Object.entries(S.unitRoster||{}).filter(([id,u])=>u.domain==='space').map(([id,u])=>{const locked=(me.unitAvailability?.[id]?.ok===false)||(id==='command_vessel'&&(!city.buildings.includes('academy')||S.fleets.filter(x=>x.owner==='terran'&&x.playerId===me.id&&x.commander&&x.hp>0).length>=3));return `<option value="unit:${id}" ${locked?'disabled':''}>${u.name}${u.species?' · '+u.species+' ONLY':''}${u.government?' · '+u.government+' ONLY':''} · ${u.turns} cycles · ${Object.entries(u.cost).map(([k,v])=>v+' '+k).join(', ')}${locked?' · '+(id==='command_vessel'?'REQUIRES COMMAND ACADEMY / CAPACITY':esc(me.unitAvailability?.[id]?.reason||'LOCKED')):''}</option>`;}).join('')}</optgroup></select><button id="cityQueueButton" ${me.ready?'disabled':''}>QUEUE</button></div><small>${(city.queue||[]).map(q=>`${q.kind==='unit'?'🚀':'🏗'} ${esc(q.name)} ${q.progress}/${q.required}`).join(' → ')||'Production queue empty'}</small></div>`;})()}`:'<span style="color:var(--muted)">No colonies yet. Found your first city from a star system.</span>';
    $('cityFocusChoice')?.addEventListener('change',e=>{selectedCityId=e.target.value;renderEmpire();});
    $('cityQueueButton')?.addEventListener('click',()=>send('cityQueue',{colony:selectedCityId,item:$('cityQueueItem').value}));
    $('colonies')?.querySelectorAll('[data-city-planner]').forEach(b=>b.addEventListener('click',()=>openCityPlanner(b.dataset.cityPlanner)));
    const ownedUnits=S.fleets.filter(x=>x.owner==='terran'&&x.playerId===me.id); const unitPanel=$('colonies'); if(ownedUnits.length){unitPanel.insertAdjacentHTML('beforeend',`<div class="unit-roster"><b>FLEET TRACKER · ${ownedUnits.filter(u=>u.hp>0).length} OPERATIONAL / ${ownedUnits.length} TOTAL</b><div class="unit-select-row"><select id="unitPick">${ownedUnits.map(u=>`<option value="${u.id}" ${u.id===me.fleetId?'selected':''}>${esc(u.name)} · ${u.q},${u.r}</option>`).join('')}</select><button id="unitPickButton" type="button">SELECT</button></div><div class="fleet-tracker">${ownedUnits.map(u=>`<div class="fleet-track-row ${u.id===me.fleetId?'active':''} ${u.hp<=0?'disabled':''}"><span class="fleet-track-kind">${u.domain==='ground'?'GROUND':'SPACE'}</span><b>${esc(u.name)}</b><small>${u.hp>0?`HULL ${u.hp}/${u.maxHp}`:'DISABLED'} · GRID ${u.q}, ${u.r} · ORDER ${(u.orders?.mode||'none').replace('_',' ').toUpperCase()}</small><button type="button" data-locate-fleet="${esc(u.id)}" ${u.hp>0?'':'disabled'}>${u.id===me.fleetId?'CENTER ACTIVE':'LOCATE & SELECT'}</button><div class="unit-order-buttons"><button type="button" data-unit-order="alert" data-unit-id="${esc(u.id)}">ALERT</button><button type="button" data-unit-order="patrol" data-unit-id="${esc(u.id)}" title="Patrol route setup coming from map waypoint selection">PATROL</button><button type="button" data-unit-order="auto_explore" data-unit-id="${esc(u.id)}">AUTO EXPLORE</button><button type="button" data-unit-order="none" data-unit-id="${esc(u.id)}">STOP</button></div>${['captain_ship','commander_ship'].includes(u.design)?`<div class="unit-order-buttons"><button type="button" data-ship-upgrade="engines" data-ship-id="${esc(u.id)}">ENGINE +</button><button type="button" data-ship-upgrade="shields" data-ship-id="${esc(u.id)}">SHIELDS +</button><button type="button" data-ship-upgrade="hull" data-ship-id="${esc(u.id)}">HULL +</button><button type="button" data-ship-upgrade="hangar" data-ship-id="${esc(u.id)}">HANGAR +</button><button type="button" data-ship-upgrade="sensors" data-ship-id="${esc(u.id)}">SENSORS +</button></div>`:''}</div>`).join('')}</div></div>`);const locateFleet=async id=>{const r=await send('selectFleet',{id});if(r&&r.ok){const target=S.fleets.find(x=>x.id===id);if(target){lastActiveFleetId=id;fleet=target;sel={q:target.q,r:target.r};centerOn(target.q,target.r);activateMainTab('map');renderInspector();renderActions();}}};$('unitPickButton').onclick=()=>locateFleet($('unitPick').value);unitPanel.querySelectorAll('[data-locate-fleet]').forEach(b=>b.onclick=()=>locateFleet(b.dataset.locateFleet));unitPanel.querySelectorAll('[data-unit-order]').forEach(b=>b.onclick=async()=>{const order=b.dataset.unitOrder;const unit=S.fleets.find(x=>x.id===b.dataset.unitId);const route=order==='patrol'&&unit&&sel?[{q:unit.q,r:unit.r},{q:sel.q,r:sel.r}]:undefined;if(order==='patrol'&&(!route||route[0].q===route[1].q&&route[0].r===route[1].r)){toast('Select a different destination hex on the map, then set PATROL.',true);return;}const r=await send('unitOrder',{id:b.dataset.unitId,order,route});if(r&&r.ok)toast(order==='none'?'Unit orders cleared.':`Unit order set: ${order.replace('_',' ').toUpperCase()}.`);});unitPanel.querySelectorAll('[data-ship-upgrade]').forEach(b=>b.onclick=async()=>{const r=await send('shipUpgrade',{fleet:b.dataset.shipId,upgrade:b.dataset.shipUpgrade});if(r&&r.ok)toast(`Flagship ${b.dataset.shipUpgrade} upgrade installed.`);});}
    $('citySpecialtyButton')?.addEventListener('click',()=>send('citySpecialize',{colony:selectedCityId,specialty:$('citySpecialtyChoice').value}).then(r=>r&&r.ok&&toast('City specialization changed.')));
    applyEmpireSubtab();
  }
  const accBtn = p => { if (!S.traitorMode || !S.traitorMode.on || S.players.length < 3 || p.id === (me && me.id) || S.traitorMode.exposed) return ''; const mine = (S.accusations || []).some(a => a.from === me.id && a.to === p.id), n = (S.accusations || []).filter(a => a.to === p.id).length; return `<button class="accbtn ${mine ? 'on' : ''}" data-acc="${p.id}">${mine ? 'ACCUSED' : 'ACCUSE'}${n ? ' ' + n : ''}</button>`; };
  /* ───────── secrets, recap, surge ───────── */
  let secret = null, skew = 0;
  socket.on('secret', s => { secret = s; if (S && me) renderSecret(); });
  function renderSecret() {
    const bar = $('secretBar'), card = $('secretCard'); if (!secret || !secret.mission) { bar.classList.add('hidden'); card.classList.add('hidden'); return; }
    const m = secret.mission, t = secret.traitor, isT = t && t.you && !t.exposed;
    bar.classList.remove('hidden'); bar.className = m.done ? 'done' : m.failed ? 'fail' : ''; bar.innerHTML = `🔒 SECRET: ${esc(m.title)} ${m.done ? '✅ DONE' : m.failed ? '✖ FAILED' : m.progress + '/' + m.goal}${isT ? '<span class="tr">🕵 YOU ARE THE TRAITOR</span>' : ''}`; bar.onclick = () => document.querySelector('[data-tab="log"]').click();
    card.classList.remove('hidden'); card.className = 'panel secret';
    card.innerHTML = `<div class="ph">YOUR SECRET OBJECTIVE <span>ONLY YOU CAN SEE THIS</span></div><h3>${esc(m.title)}</h3><p>${esc(m.desc)}</p><div class="bar xp"><i style="width:${Math.min(100, m.progress / m.goal * 100)}%"></i></div><p style="margin-top:6px;color:var(--muted);font-size:.72rem">${m.done ? 'Completed — +150 credits for the empire, +50 score for you.' : m.failed ? 'This objective is out of reach now.' : 'Complete it quietly: the crew only learns of it at the end.'}</p>` +
      (t && t.you ? (t.exposed ? '<p style="color:var(--red)">🕵 You have been exposed. The crew knows.</p>' : `<div class="ph" style="margin-top:12px;color:var(--red)">🕵 YOU ARE THE TRAITOR <span>HEAT ${t.heat}/5</span></div><div class="heat">${[0, 1, 2, 3, 4].map(i => `<i class="${i < t.heat ? 'on' : ''}"></i>`).join('')}</div><p>Sabotage the Concord without being caught. Evidence can be discovered by counter-intelligence; repeated activity raises exposure risk. Complete your secret objective before the crew identifies you.</p><p class="traitor-objective"><b>SECRET OBJECTIVE:</b> ${t.objective==='cripple_defenses'?'Disable two colony defensive systems':t.objective==='delay_research'?'Disrupt research networks twice':'Frenzy the Choir twice'} · ${t.objectiveProgress||0}/${t.objectiveGoal||2} ${t.objectiveComplete?'· COMPLETE — SURVIVE TO CYCLE 12':''}</p><div class="panel traitor" style="margin:0;padding:8px"><button class="tbtn" data-sab="frenzy" ${t.usedThisTurn ? 'disabled' : ''}>🎯 Guide the Choir<small>Their fleets move faster this cycle · 1 AP</small></button><button class="tbtn" data-sab="breach" ${t.usedThisTurn ? 'disabled' : ''}>💥 Plant a charge<small>A random colony loses 20 hull · 1 AP</small></button><button class="tbtn" data-sab="embezzle" ${t.usedThisTurn ? 'disabled' : ''}>💰 Embezzle<small>Steal 80 credits · 1 AP</small></button><button class="tbtn" data-sab="blackout" ${t.usedThisTurn ? 'disabled' : ''}>⚡ Blackout<small>Disable a colony defense system for 2 cycles</small></button><button class="tbtn" data-sab="leak" ${t.usedThisTurn ? 'disabled' : ''}>📡 Leak Schedules<small>Give the Choir sensitive fleet intelligence</small></button><button class="tbtn" data-sab="misdirect" ${t.usedThisTurn ? 'disabled' : ''}>◌ False Contact<small>Plant a misleading sensor return</small></button></div>`) : t ? '<p style="color:var(--muted);font-size:.74rem">🕵 Traitor mode is on: one captain may secretly serve the Choir. Accuse carefully — a false accusation costs the crew trust.</p>' : '');
    const leads=Object.entries(secret.suspicionLeads||{}).filter(([,n])=>n>0);if(leads.length)card.insertAdjacentHTML('beforeend',`<p class="meta"><b>COUNTER-INTELLIGENCE LEADS:</b> ${leads.map(([id,n])=>`${esc(S.players.find(x=>x.id===id)?.name||'Unknown')} · ${n}`).join(' / ')}</p>`);card.querySelectorAll('[data-sab]').forEach(b => b.onclick = () => send('sabotage', { kind: b.dataset.sab }));
  }
  function renderRecap() {
    const el = $('recapCard'), r = S.recap; if (!r) { el.classList.add('hidden'); return; } el.classList.remove('hidden'); el.className = 'panel recapc'; const i = r.income || {};
    el.innerHTML = `<div class="ph">CYCLE ${r.turn} REPORT <span>₡${i.credits >= 0 ? '+' : ''}${i.credits || 0} · FOOD ${i.food >= 0 ? '+' : ''}${i.food || 0} · THREATS ${r.threats}</span></div><div class="mvp">${r.mvp ? '⭐ MVP ' + esc(r.mvp.name) + ' — ' + esc(r.mvp.why) : '⭐ A quiet cycle'}</div><ul>${(r.lines || []).map(l => `<li>${esc(l)}</li>`).join('')}</ul>`;
  }
  /* surge minigame */
  let sgId = null, sgHiddenId = null, sgLive = null, sgLocal = 0, sgUsed = new Set(), sgCountLast = null, sgPhase = '', sgGame = null;
  socket.on('surgeTick', t => { sgLive = t; updateSurge(); });
  const sgBtn = () => $('sgArena').querySelector('.sgbtn');
  function buildSurge(sg) {
    if (sgHiddenId !== sg.id) sgHiddenId = null;
    sgId=sg.id;sgLocal=0;sgUsed=new Set();sgCountLast=null;sgPhase='';const a=$('sgArena');
    if(sgGame){sgGame.destroy();sgGame=null;}
    if(sg.challenge&&sg.variant!=='strategy'&&window.SFMinigames&&SFMinigames.MECHANICS[sg.variant]){
      // 12.28.0: actual canvas game; performance sends hit/miss beats through
      // the existing choose path (hit = expected system, miss = wrong system).
      a.innerHTML=`<div class="sg-challenge"><div class="sg-prompt">${esc(sg.challenge.howto||sg.challenge.prompt)}</div><canvas id="sgGameCanvas" class="sg-game" aria-label="${esc(sg.title)} mini-game"></canvas><div id="sgFeedback" class="sg-feedback">Get ready…</div></div>`;
      const beat=ok=>{const ch=(sgLive&&sgLive.id===sg.id&&sgLive.challenge)||sg.challenge;if(!ch||!ch.next)return;const wrong=(ch.choices||[]).find(c=>c.id!==ch.next);socket.emit('mg',{t:'choose',choice:ok?ch.next:(wrong?wrong.id:ch.next)});sfx(ok?'tap':'bad');navigator.vibrate&&navigator.vibrate(ok?12:60);const fb=$('sgFeedback');if(fb){fb.textContent=ok?'HIT — team progress +1':'MISS — error logged';fb.style.color=ok?'#6cf0bc':'#ff9b73';}};
      sgGame=SFMinigames.createGame(sg.variant,{onHit:()=>beat(true),onMiss:()=>beat(false)});
      if(sgGame)sgGame.attach($('sgGameCanvas'));
    }else if(sg.challenge){
      a.innerHTML=`<div class="sg-challenge"><div class="sg-prompt">${esc(sg.challenge.prompt)}</div><div id="sgNext" class="sg-next">STRATEGIC VOTE · ${esc((sg.challenge.next||'').toUpperCase())}</div><div class="sg-choices">${sg.challenge.choices.map(c=>`<button class="sg-choice" data-choice="${c.id}"><b>${esc(c.label)}</b><small>${esc(c.hint)}</small></button>`).join('')}</div><div id="sgSteps" class="sg-steps"></div><div id="sgFeedback" class="sg-feedback">Awaiting tactical input…</div></div>`;
      a.querySelectorAll('[data-choice]').forEach(b=>b.addEventListener('click',()=>{if(b.disabled)return;socket.emit('mg',{t:'choose',choice:b.dataset.choice});sfx('tap');navigator.vibrate&&navigator.vibrate(12);const fb=$('sgFeedback');if(fb)fb.textContent='Command transmitted…';}));
    }else{
      a.innerHTML=(sg.variant==='sync'?'<div class="sgring" id="sgRing"></div>':'')+`<div id="sgFeedback"></div><button class="sgbtn" disabled>${sg.variant==='mash'?'MASH!':sg.variant==='hold'?'HOLD':sg.variant==='relay'?'PASS CHARGE':sg.variant==='salvage'?'SCAN':'TAP'}</button>`;
      const b=sgBtn();
      if(sg.variant==='hold'){const rel=()=>{if(b&&b.classList.contains('down')){b.classList.remove('down');socket.emit('mg',{t:'release'});}};b.addEventListener('pointerdown',e=>{e.preventDefault();if(b.disabled)return;b.classList.add('down');socket.emit('mg',{t:'hold'});navigator.vibrate&&navigator.vibrate(20);});['pointerup','pointercancel','pointerleave'].forEach(ev=>b.addEventListener(ev,rel));}
      else if(b)b.addEventListener('pointerdown',e=>{e.preventDefault();if(b.disabled)return;b.classList.add('down');setTimeout(()=>b.classList.remove('down'),70);socket.emit('mg',{t:'tap'});sfx('tap');navigator.vibrate&&navigator.vibrate(8);sgLocal++;});
    }
    navigator.vibrate&&navigator.vibrate([60,40,60]);sfx('alarm');
  }
  function updateSurge() {
    const el = $('surge'), sg = S && S.surge; if (!sg || !me || sgHiddenId === sg.id) { if (sg && sgHiddenId === sg.id) { el.classList.add('hidden'); return; } if (!el.classList.contains('hidden')) { el.classList.add('hidden'); const b = sgBtn(); if (b && b.classList.contains('down')) socket.emit('mg', { t: 'release' }); } if(sgGame){sgGame.destroy();sgGame=null;} sgId = null; return; }
    if (sg.id !== sgId) buildSurge(sg); el.classList.remove('hidden'); if (sgLive && sgLive.id !== sg.id) sgLive = null;
    const now = Date.now() + skew, prog = sgLive ? sgLive.progress : sg.progress, holders = sgLive ? sgLive.holders : sg.holders, done = sg.status === 'done', phase = done ? 'done' : now < sg.startAt ? 'count' : 'live';
    $('sgKind').textContent = sg.kind === 'lance' ? 'LEVIATHAN ENCOUNTER' : 'EMERGENCY'; $('sgTitle').textContent = sg.title; $('sgDesc').textContent = sgGame ? '' : sg.desc; $('sgDesc').style.display = sgGame ? 'none' : ''; /* 12.39.0 one instruction only: canvas howto, no duplicated desc crowding timer */ $('sgFill').style.width = Math.min(100, prog / sg.need * 100) + '%';
    const b = sgBtn(); if (b) b.disabled = phase !== 'live';
    if (phase === 'count') { const n = Math.ceil((sg.startAt - now) / 1000); $('sgCount').textContent = n > 0 ? n : 'GO!'; if (n !== sgCountLast) { sgCountLast = n; sfx('vote'); } }
    else if (phase === 'live') { $('sgCount').textContent = sg.variant === 'sync' ? '' : Math.max(0, Math.ceil((sg.endAt - now) / 1000)); }
    else $('sgCount').textContent = '';
    if (phase !== sgPhase) { if (phase === 'live') { sfx('banner'); navigator.vibrate && navigator.vibrate(120); } sgPhase = phase; }
    const challenge=sgLive?.challenge||sg.challenge;
    if(sgGame)sgGame.setLive(phase==='live'&&!(challenge&&challenge.complete));
    $('sgStatus').textContent = challenge&&sg.variant!=='strategy' ? `${(challenge.mechanic||'game').toUpperCase()} · TEAM ${prog}/${sg.need} · ERRORS ${challenge.errors||0}` : challenge ? `STRATEGIC VOTE ${prog}/${sg.need}` : sg.variant === 'hold' ? `HOLDING ${holders}/${sg.holdNeed} — hold together!` : sg.variant === 'mash' ? `YOUR TAPS: ${sgLocal}` : sg.variant === 'relay' ? `CAPTAINS READY: ${prog}/${sg.need}` : sg.variant === 'salvage' ? `YOUR SCANS: ${sg.per[me.id] || 0}/5 · TEAM ${prog}/${sg.need}` : phase === 'live' ? 'Tap as the ring closes!' : '';
    if(challenge&&sg.variant==='strategy'){const next=challenge.choices.find(c=>c.id===challenge.next);const nx=$('sgNext');if(nx)nx.textContent=phase==='live'?'CHOOSE YOUR RESPONSE':'STANDBY · REVIEW THE OPTIONS';const steps=$('sgSteps');if(steps)steps.innerHTML=Array.from({length:challenge.length},(_,i)=>`<i class="${i<(challenge.step||0)?'done':i===(challenge.step||0)?'next':''}"></i>`).join('');const fb=$('sgFeedback');if(fb&&challenge.last){const who=S.players.find(p=>p.id===challenge.last.pid);fb.textContent=`${who?.name||'Captain'} · RESPONSE COMMITTED`;fb.style.color=challenge.last.ok?'#6cf0bc':'#ff9b73';}el.querySelectorAll('[data-choice]').forEach(b=>b.disabled=phase!=='live'||!!challenge.complete);}

    const r = sg.result; $('sgResult').innerHTML = r ? `<span style="color:${r.tier === 'fail' ? '#ff647f' : '#6cf0bc'}">${r.tier === 'fail' ? 'SURGE FAILED' : r.tier === 'perfect' ? 'PERFECT SURGE' : r.tier === 'success' ? 'SURGE SUCCESS' : 'PARTIAL SURGE'} · ${r.ratio}%</span><small>${esc(r.text)}</small>` : '';
    if (r && sgPhase === 'done' && !sg._rs) { sg._rs = 1; sfx(r.tier === 'fail' ? 'bad' : 'tech'); }
    if (sg.variant === 'sync') { const ring = $('sgRing'); if (ring) { const nxt = sg.beats.find(bt => bt > now - 150); const dt = nxt ? nxt - now : 9999; if (phase === 'live' && dt < 1100) { const sc = 1 + dt / 650; ring.style.opacity = Math.min(1, (1100 - dt) / 400); ring.style.transform = `scale(${Math.min(2.2, sc)})`; ring.style.borderColor = dt < 150 ? '#6cf0bc' : '#ffd166'; } else ring.style.opacity = 0; } }
  }
  (function surgeLoop() { requestAnimationFrame(surgeLoop); if (S && S.surge) updateSurge(); })();
  function renderLog() {
    $('crewList').innerHTML = S.players.map(p => { const f = S.fleets.find(x => x.id === p.fleetId) || { hp: 0, maxHp: 1 }; return `<div class="crewrow"><span class="dot" style="--pc:${PCOL[p.color]}"></span><span>${esc(p.name)}</span><div class="bar hp ${f.hp / f.maxHp < .35 ? 'low' : ''}"><i style="width:${Math.max(0, f.hp / f.maxHp * 100)}%"></i></div><span class="rd ${p.down ? '' : 'on'}">${p.down ? 'DOWN' : 'LIVE'}</span><span style="width:44px;text-align:right;color:var(--gold);font-size:.75rem">${p.score}★</span>${accBtn(p)}</div>`; }).join('');
    $('crewList').querySelectorAll('[data-acc]').forEach(b => b.onclick = () => send('accuse', { target: b.classList.contains('on') ? null : b.dataset.acc }));
    const got = Object.keys(S.ach || {}); $('achCount').textContent = `${got.length}/${Object.keys(S.achDefs).length}`;
    $('achList').innerHTML = Object.entries(S.achDefs).map(([id, a]) => `<span class="achchip ${S.ach[id] ? '' : 'no'}" title="${esc(a[1])}">${S.ach[id] ? '🏆 ' : '🔒 '}${esc(a[0])}</span>`).join('');
    $('log').innerHTML = S.log.slice(0, 40).map(l => `<div class="l ${l.kind}">${esc(l.text)}</div>`).join('');
  }

  /* ───────── main render ───────── */
  let lastFxId = null, lastTurn = null, lastCouncilId = null;
  const FXSND = { turn: 'turn', tech: 'tech', achievement: 'achieve', wonder: 'wonder', found: 'found', doom: 'doom', council: 'council', roar: 'roar' };
  function showCombatReport(fx) {
    if(!fx||!me)return;
    const mine=(S.fleets||[]).some(x=>x.id===fx.targetId&&x.playerId===me.id);
    if(!mine)return;
    let panel=$('combatReportPanel');if(!panel){panel=document.createElement('aside');panel.id='combatReportPanel';panel.style.cssText='position:fixed;z-index:10020;right:18px;top:18px;width:min(390px,calc(100vw - 36px));background:linear-gradient(145deg,#101f31f5,#07111df5);border:1px solid #ff7189;border-radius:16px;padding:16px;color:#eaf7ff;box-shadow:0 18px 60px #000b;font:14px/1.45 system-ui';document.body.appendChild(panel);}
    const retreat=!!fx.retreatAdvisable;panel.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center"><b style="color:#ff8b9d;letter-spacing:.12em">⚠ COMBAT REPORT</b><button id="combatReportClose" style="background:#26394d;color:white;border:0;border-radius:8px;padding:5px 9px">CLOSE</button></div><h3 style="margin:10px 0 4px">${esc(fx.target||'Your ship')} attacked</h3><div style="color:#a9c6dc">Attacker: <b>${esc(fx.attacker||'Unknown')}</b><br>Weapon: <b>${esc(fx.weapon||'Unidentified weapon')}</b>${fx.critical?' · CRITICAL HIT':''}${fx.commandSupport?' · COMMAND SUPPORT':''}</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0"><div style="background:#1c344a;padding:10px;border-radius:10px">SHIELDS LOST <b style="display:block;color:#77dfff;font-size:22px">-${fx.shieldLost||0}</b><small>Remaining ${fx.shieldRemaining??'—'} / ${fx.shieldBefore??'—'}</small></div><div style="background:#3a2432;padding:10px;border-radius:10px">HULL LOST <b style="display:block;color:#ff8b9d;font-size:22px">-${fx.hullLost||0}</b><small>Remaining ${fx.hullRemaining??'—'} / ${fx.hullBefore??'—'}</small></div></div><div style="background:${retreat?'#482b31':'#173a37'};padding:10px;border-radius:10px"><b>${retreat?'RECOMMENDATION: CONSIDER RETREAT':'RECOMMENDATION: HOLD OR DEFEND'}</b><div>${retreat?'Hull or shields are critically low relative to this ship’s capacity. Disengage if a safe route is available, or request fleet support.':'Current damage does not yet indicate an immediate retreat. Fortify, use defensive systems, and compare enemy firepower before counterattacking.'}</div></div>`;
    panel.querySelector('#combatReportClose').onclick=()=>panel.remove();
  }
  function reactFx() {
    if (lastFxId === null) { lastFxId = S.fxSeq; return; }
    const incoming=S.fx.filter(f => f.id > lastFxId).sort((a,b)=>(a.priority||0)-(b.priority||0));
    incoming.forEach(f => {
      if (FXSND[f.type]) sfx(FXSND[f.type]);
      else if (f.type === 'levelup' && me && f.name === me.name) sfx('levelup');
      else if (f.type === 'attack') {
        pushCombatFx(f); sfx(f.kind === 'cannon' ? 'cannon' : f.kind === 'psi' ? 'psi' : 'laser');
        const tgt = (S.fleets || []).find(x => x.id === f.target);
        if (tgt && me && tgt.playerId === me.id && f.hit) { navigator.vibrate && navigator.vibrate([40, 30, 60]); toast(`⚔ ${tgt.name} hit for ${f.dmg} — ${Math.max(0, Math.ceil(tgt.hp))}/${tgt.maxHp} HP`, true); }
        else if (f.owner === 'terran' && f.hit) toast(`⚔ Hit for ${f.dmg}${f.crit ? ' — CRITICAL' : ''}`);
        else if (f.owner === 'terran' && !f.hit) toast('⚔ Attack missed', true);
      }
      else if (f.type === 'destroy') { pushCombatFx(f); sfx(f.big ? 'bigboom' : 'boom'); if (f.what === 'fleet' || f.big) toast('💥 Target destroyed'); }
      else if (f.type === 'heal') pushCombatFx(f);
      else if (f.type === 'hazard') { pushCombatFx(f); if (fleet && f.q === fleet.q && f.r === fleet.r) { toast(`${f.name}: ${f.damage} damage. Shields absorbed it first.`, true); navigator.vibrate && navigator.vibrate([35, 35, 60]); sfx('storm'); } }
      if(f.type==='combatReport')showCombatReport(f);
      if(f.type==='cameraEvent'&&Number.isFinite(f.q)&&Number.isFinite(f.r)){
        const firstDoom=f.event==='doom'&&!doomSighted; if(f.event==='doom')doomSighted=true;
        if(followCam||firstDoom){ /* opt-in follow, or first awakening only */
          if(lastTab!=='map'&&f.priority>=3)activateMainTab('map');
          view.size=Math.min(58,Math.max(view.size,48));centerOn(f.q,f.r);
        } /* else: no pan, no zoom, selection untouched — Karl's turn stays his */
        const nowMs=Date.now(),last=camToastAt[f.event]||0;
        if(f.title&&nowMs-last>30000){camToastAt[f.event]=nowMs;toast(`${f.title} · ${f.detail||'Strategic event detected.'}`,f.priority>=3);}
      }
    });
    lastFxId = S.fxSeq;
  }
  let councilHiddenKey='';
  function renderCouncil() {
    const el = $('councilBox'), c = S.council; el.classList.toggle('hidden', !c || councilHiddenKey===(c.title+'|'+S.turn)); if (!c) { councilHiddenKey=''; return; } if (councilHiddenKey===(c.title+'|'+S.turn)) return;
    const mine = (c.options.find(o => o.voters.includes(me.id)) || {}).id;
    el.innerHTML = `<button class="panel-x" id="councilHide" type="button" aria-label="Hide council decision">✕</button><div class="ph">COUNCIL DECISION <span>VOTE BEFORE THE CYCLE ENDS</span></div><h3>${esc(c.title)}</h3><p>${esc(c.text)}</p>` + c.options.map(o => `<button class="copt ${mine === o.id ? 'mine' : ''}" data-o="${o.id}">${esc(o.label)}<span class="n">${o.voters.length ? '● ' + o.voters.length : ''}</span><small>${esc(o.desc)}</small></button>`).join('');
    el.querySelector('#councilHide')?.addEventListener('click',()=>{councilHiddenKey=c.title+'|'+S.turn;el.classList.add('hidden');});
    el.querySelectorAll('[data-o]').forEach(b => b.onclick = () => send('vote', { option: b.dataset.o }));
  }
  let battleHiddenKey='';
  function renderBattlePanel() {
    const el = $('battlePanel'); if (!el) return;
    const b=S&&S.battle;
    if(!b||b.status!=='active'||battleHiddenKey===(b.id+'|'+b.round)){el.classList.add('hidden');if(!b||b.status!=='active'){el.innerHTML='';battleHiddenKey='';}return;}
    el.classList.remove('hidden');
    const own=(b.units||[]).find(u=>u.ownerPid===me?.id&&u.side==='crew'&&u.hp>0);
    const foes=(b.units||[]).filter(u=>u.side==='hostile'&&u.hp>0);
    el.innerHTML=`<button class="panel-x" id="battleHide" type="button" aria-label="Hide tactical panel this round">✕</button><h3>⚔ TACTICAL FLEET ENGAGEMENT · ROUND ${b.round}</h3><p>Command your flagship while the TV displays the animated tactical field. Hostile ships maneuver and return fire during resolution.</p><div class="battle-units">${(b.units||[]).map(u=>`<span class="battle-unit">${u.side==='crew'?'◆':'✦'} ${esc(u.name)} · ${Math.max(0,Math.ceil(u.hp))}/${u.maxHp} HP</span>`).join('')}</div>${own?`<div class="battle-actions"><button class="primary" id="battleBrace">▣ BRACE SHIELDS</button><select id="battleTarget">${foes.map(u=>`<option value="${esc(u.id)}">TARGET · ${esc(u.name)} (${Math.ceil(u.hp)} HP)</option>`).join('')}</select><button class="danger" id="battleAttack" ${foes.length?'':'disabled'}>✹ FIRE WEAPONS</button><button id="battleRetreat">↗ TACTICAL RETREAT</button></div>`:'<p>No surviving friendly ships remain in the tactical field.</p>'}<div class="battle-log">${(b.log||[]).slice(0,5).map(x=>`<div>${esc(x)}</div>`).join('')}</div>`;
    el.querySelector('#battleHide')?.addEventListener('click',()=>{battleHiddenKey=b.id+'|'+b.round;el.classList.add('hidden');});
    el.querySelector('#battleBrace')?.addEventListener('click',()=>sendBattle({type:'brace'}));
    el.querySelector('#battleAttack')?.addEventListener('click',()=>sendBattle({type:'attack',targetId:el.querySelector('#battleTarget').value}));
    el.querySelector('#battleRetreat')?.addEventListener('click',()=>socket.emit('battle:retreat',{},r=>{if(!r||!r.ok)toast(r&&r.error||'Retreat failed.',true);}));
  }
  function sendBattle(cmd) { socket.emit('battle:command', cmd, r => { if (!r || !r.ok) toast(r && r.error || 'Command rejected.', true); else toast('Command locked. Awaiting crew…'); }); }

  function renderCaptainProgression(){
    const el=$('captainProgression');if(!el||!me||!me.captain)return;const c=me.captain;
    const trees=Object.entries(c.trees||{}).map(([branch,nodes])=>`<section class="captain-tree"><b>${branch.toUpperCase()}</b>${nodes.map(n=>`<div class="captain-skill"><span><strong>${esc(n.name)}</strong><small>${esc(n.desc)}</small></span><button data-train="${n.id}" ${n.unlocked||!n.available?'disabled':''}>${n.unlocked?'UNLOCKED':`UNLOCK · ${n.cost} SP`}</button></div>`).join('')}</section>`).join('');
    const inventory=(c.inventory||[]).map(i=>`<button data-equip="${i.id}">${esc(i.name)} · EQUIP</button>`).join('');
    const gear=['ion_lance','phase_array','aegis_weave','nova_coil','void_anchor'].map(id=>`<button data-craft="${id}">CRAFT ${id.replace(/_/g,' ').toUpperCase()}</button>`).join('');
    el.innerHTML=`<div class="captain-summary"><b>${esc(me.name)} · LV ${me.level}</b><span>${c.skillPoints||0} SKILL POINTS · ${esc(c.specialization||'UNSPECIALIZED')}</span></div>${trees}<div class="captain-tree"><b>FIELD EQUIPMENT</b><small>Weapon: ${esc(c.equipment.weapon||'Empty')} · Armor: ${esc(c.equipment.armor||'Empty')} · Core: ${esc(c.equipment.core||'Empty')}</small><div class="captain-actions">${gear}</div><small>INVENTORY</small><div class="captain-actions">${inventory||'<small>No crafted equipment yet.</small>'}</div></div>`;
    el.querySelectorAll('[data-train]').forEach(b=>b.onclick=()=>socket.emit('captain:upgrade',{type:'train',skill:b.dataset.train},r=>{if(!r||!r.ok)toast(r&&r.error||'Training failed.',true);else toast('Specialization unlocked.');}));
    el.querySelectorAll('[data-craft]').forEach(b=>b.onclick=()=>socket.emit('captain:upgrade',{type:'craft',item:b.dataset.craft},r=>{if(!r||!r.ok)toast(r&&r.error||'Crafting failed.',true);else toast('Equipment crafted.');}));
    el.querySelectorAll('[data-equip]').forEach(b=>b.onclick=()=>socket.emit('captain:upgrade',{type:'equip',item:b.dataset.equip},r=>{if(!r||!r.ok)toast(r&&r.error||'Equip failed.',true);else toast('Equipment fitted.');}));
  }

  /* ---------- 12.10.0 Command Directives, streak and salvage caches ---------- */
  let dirSeen = null, dirStreakSeen = null;
  const RARITY_STYLE = { common: ['COMMON', '#9fb3c8'], rare: ['RARE', '#5ab4ff'], epic: ['EPIC', '#c58bff'], legendary: ['LEGENDARY', '#ffc857'], unique: ['UNIQUE', '#ff5de4'] };
  const resChips = r => Object.entries(r || {}).map(([k, v]) => `<i>+${v} ${esc(k)}</i>`).join('');
  function showCacheReveal(loot) {
    const [label, color] = RARITY_STYLE[loot.rarity] || RARITY_STYLE.common;
    const lines = (loot.items || []).map(i => i.type === 'resources' ? `<li>${resChips(i.res)}</li>` : i.type === 'research' ? `<li><i>+${i.amount} research</i></li>` : i.type === 'production' ? `<li><i>Production surge · ${esc(i.cities.join(', '))}</i></li>` : i.type === 'intel' ? `<li><i>Deep scan revealed ${i.hexes} hexes</i></li>` : i.type === 'skillPoint' ? `<li><i>+1 SKILL POINT</i></li>` : i.type === 'restoration' ? `<li><i>Fleet fully restored</i></li>` : i.type === 'uniqueUnit' ? `<li><i>✦ UNIQUE UNIT RECRUITED · ${esc(i.name)} (${esc(i.domain)})</i></li>` : '').join('');
    const ov = document.createElement('div'); ov.className = 'cache-reveal'; ov.style.setProperty('--rc', color);
    ov.innerHTML = `<div class="cache-card r-${esc(loot.rarity)}"><button class="panel-x" type="button" aria-label="Close salvage cache">✕</button><small>SALVAGE CACHE</small><b>${label}</b><ul>${lines}</ul><button type="button" class="primary">CLAIM</button></div>`;
    ov.addEventListener('click', e => { if (e.target === ov || e.target.tagName === 'BUTTON') ov.remove(); }); document.body.appendChild(ov);
    try { sfx(loot.rarity === 'unique' || loot.rarity === 'legendary' || loot.rarity === 'epic' ? 'ok' : 'ok'); navigator.vibrate && navigator.vibrate(loot.rarity === 'common' ? 25 : [40, 40, 80]); } catch (_) {}
  }
  function renderDirectives() {
    const el = $('directivesPanel'); if (!el || !me) return; const d = me.directives; if (!d || !d.list) { el.innerHTML = ''; return; }
    const doneIds = d.list.filter(x => x.done).map(x => x.id).join('|');
    if (dirSeen !== null && doneIds !== dirSeen) { const fresh = d.list.filter(x => x.done && !String(dirSeen).includes(x.id)); fresh.forEach(x => toast(`DIRECTIVE COMPLETE · ${x.title}${x.caches ? ` · +${x.caches} cache${x.caches > 1 ? 's' : ''}` : ''}`)); }
    dirSeen = doneIds;
    if (dirStreakSeen !== null && d.streak > dirStreakSeen && d.streak >= 2) toast(`COMMAND STREAK ${d.streak} · rewards ×${d.multiplier.toFixed(1)}`);
    dirStreakSeen = d.streak;
    const cards = d.list.map(x => x.empty ? '' : `<article class="dir-card tier-${x.tier} ${x.done ? 'done' : ''}"><div class="dir-top"><small>${esc(x.tierName)}</small><span>${x.done ? '✓ COMPLETE' : x.expiresIn <= 1 ? '<em class="urgent">LAST CYCLE</em>' : x.expiresIn + ' CYCLES LEFT'}</span></div><b>${esc(x.title)}</b><p>${esc(x.desc)}</p><div class="bar"><i style="width:${x.pct}%"></i></div><div class="dir-foot"><span>${x.progress} / ${x.target}${x.done ? '' : ` <button type="button" class="dir-reroll" data-reroll="${x.tier}" title="Swap this directive for a new one. First reroll each cycle is free; extras cost ${d.rerollCost} influence.">↻ ${d.rerollFree ? 'FREE' : d.rerollCost + ' INF'}</button>`}</span><span class="dir-reward">${resChips(x.reward)}${x.caches ? `<i class="cache-pip">◈ ×${x.caches}</i>` : ''}</span></div></article>`).join('');
    const pips = Array.from({ length: 5 }, (_, i) => `<i class="${i < (d.streak % 5) || (d.streak && d.streak % 5 === 0) ? 'on' : ''}"></i>`).join('');
    const pityLine = `Guaranteed: RARE in ${d.pity.rare} · EPIC in ${d.pity.epic} · LEGENDARY in ${d.pity.legendary} · UNIQUE in ${d.pity.unique} caches`;
    el.innerHTML = `<div class="dir-head"><span><i class="brief-pulse"></i> COMMAND DIRECTIVES${d.catchup ? ` <em class="aid-badge" title="Relief bonus: your rewards are boosted while you rebuild">+${Math.round(d.catchup * 100)}% AID</em>` : ''}</span><div class="dir-streak" title="Complete at least one directive every cycle to build your streak. Every 5th step earns a Streak Shield."><b>🔥 ${d.streak}</b><small>×${d.multiplier.toFixed(1)}${d.shields ? ` · 🛡${d.shields}` : ''}</small></div></div><div class="dir-cards">${cards}</div><div class="dir-cache"><div><b>◈ ${d.caches} SALVAGE CACHE${d.caches === 1 ? '' : 'S'}</b><small title="${esc(pityLine)}">${esc(pityLine)}</small></div><button type="button" id="openCacheBtn" class="primary" ${d.caches ? '' : 'disabled'}>OPEN</button></div><div class="dir-pips" title="Next Streak Shield at streak ${d.nextShieldAt}">${pips}</div>`;
    el.querySelectorAll('[data-reroll]').forEach(b => b.addEventListener('click', async () => { b.disabled = true; const r = await send('directiveReroll', { slot: Number(b.dataset.reroll) }); if (r && r.ok) toast('Directive swapped.'); b.disabled = false; }));
    const btn = el.querySelector('#openCacheBtn'); btn && btn.addEventListener('click', async () => { btn.disabled = true; const r = await send('openCache'); if (r && r.ok && r.loot) showCacheReveal(r.loot); });
  }


  /* ---------- 12.14.0 Training, crew goal, rivalry race, faction offers, era and victory routes ---------- */
  let loopSeen = { era: null, goal: null, trainDone: null };
  function renderTraining() {
    const el = $('trainingPanel'); if (!el || !me) return; const t = me.training;
    if (!t || !t.active) { el.innerHTML = ''; return; }
    if (loopSeen.trainDone !== null && t.done > loopSeen.trainDone) toast(t.next ? `TRAINING ${t.done}/${t.total} \u00b7 next: ${t.next.title}` : 'TRAINING COMPLETE');
    loopSeen.trainDone = t.done;
    el.innerHTML = `<div class="tr-head"><span>CAPTAIN TRAINING</span><b>${t.done} / ${t.total}</b></div><div class="bar"><i style="width:${Math.round(t.done / t.total * 100)}%"></i></div>${t.next ? `<div class="tr-next"><b>${esc(t.next.title)}</b><p>${esc(t.next.hint)}</p><div class="tr-reward">${resChips(t.next.reward)}</div></div>` : ''}<ul class="tr-steps">${t.steps.map(s => `<li class="${s.done ? 'done' : ''}">${s.done ? '\u2713' : '\u25cb'} ${esc(s.title)}</li>`).join('')}</ul><small>Finish all five for ${t.finalCaches} bonus salvage caches.</small>`;
  }
  function renderLoopExtras() {
    const el = $('loopPanel'); if (!el || !me) return; const crew = me.crew, pace = me.pacing, pers = me.personality; if (!crew || !pace) { el.innerHTML = ''; return; }
    const col = i => PCOL[i] || '#9fb3c8', bar = (pct, c) => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, pct))}%;${c ? 'background:' + c : ''}"></i></div>`;
    if (loopSeen.era !== null && pace.era.index > loopSeen.era) toast(`NEW ERA \u00b7 ${pace.era.name}`);
    loopSeen.era = pace.era.index;
    if (loopSeen.goal !== null && crew.goal && crew.goal.id !== loopSeen.goal) toast(`NEW CREW GOAL \u00b7 ${crew.goal.title}`);
    loopSeen.goal = crew.goal ? crew.goal.id : null;
    const era = `<div class="lx-era"><b>ERA ${pace.era.index + 1} \u00b7 ${esc(pace.era.name)}</b><span>${pace.era.nextIn == null ? 'final era' : `next in ${pace.era.nextIn}`}</span></div><p class="lx-tag">${esc(pace.era.tagline)}</p>`;
    const goal = crew.goal ? `<article class="lx-card"><div class="lx-head"><b>CREW GOAL</b><span>${crew.goal.expiresIn} cycles left${crew.streak ? ` \u00b7 \ud83d\udd25${crew.streak}` : ''}</span></div><strong>${esc(crew.goal.title)}</strong><p>${esc(crew.goal.desc)}</p><div class="bar seg">${(crew.goal.contributions || []).filter(c => c.value > 0).map(c => `<i style="width:${Math.min(100, c.value / crew.goal.target * 100)}%;background:${col(c.color)}"></i>`).join('')}</div><div class="lx-foot"><span>${crew.goal.progress} / ${crew.goal.target}</span><span>your share ${crew.goal.mine}</span></div></article>` : '';
    const race = crew.race && !crew.race.done ? `<article class="lx-card"><div class="lx-head"><b>RIVALRY RACE</b><span>${crew.race.expiresIn} cycles left</span></div><strong>${esc(crew.race.title)}</strong><p>${esc(crew.race.desc)}</p>${crew.race.standings.map(s => `<div class="lx-row"><span style="color:${col(s.color)}">${esc(s.name)}${s.id === me.id ? ' (you)' : ''}</span>${bar(s.pct, col(s.color))}<em>${s.progress}/${crew.race.target}</em></div>`).join('')}<small>Winner takes 2 caches. Everyone else is paid by progress.</small></article>` : '';
    const offers = (pers && pers.offers || []).map(o => `<article class="lx-card offer"><div class="lx-head"><b>${esc(o.title.toUpperCase())}</b><span>${o.expiresIn} cycle${o.expiresIn === 1 ? '' : 's'} left</span></div><p>${esc(o.text)}</p><div class="lx-actions"><button type="button" class="primary" data-offer="${esc(o.id)}" data-accept="1">ACCEPT \u00b7 ${resChips(o.cost).replace(/<\/?i>/g, '').replace(/\+/g, '')}</button><button type="button" class="ghost" data-offer="${esc(o.id)}" data-accept="0">DECLINE</button></div></article>`).join('');
    const facs = (pers && pers.factions || []).filter(f => f.met).map(f => `<div class="lx-fac" style="--fc:${f.color}"><b>${esc(f.name)}</b><span>${esc(f.personality)}</span>${f.singledOut ? '<em class="warn">SINGLED YOU OUT</em>' : f.truceLeft ? `<em class="ok">TRUCE \u00b7 ${f.truceLeft}</em>` : f.favor ? `<em class="ok">FAVOR ${f.favor}</em>` : ''}</div>`).join('');
    const vic = (pace.victory || []).length ? `<div class="lx-vic"><b>VICTORY ROUTES</b>${pace.victory.map((v, i) => `<div class="lx-row"><span>${i === 0 ? '\u2605 ' : ''}${esc(v.title)}</span>${bar(v.pct)}<em>${v.pct}%</em></div>`).join('')}<small>${pace.closest ? esc(pace.closest.detail) : ''} Victory checks begin at cycle ${pace.victoryUnlocksAt}.</small></div>` : '';
    const rank = pace.ranking && pace.ranking.length > 1 ? `<small class="lx-rank">Rank ${pace.rank} of ${pace.ranking.length}${pace.leader && pace.leader.id !== me.id ? ` \u00b7 leader ${esc(pace.leader.name)} (${pace.leader.score})` : ''}${pace.catchup ? ' \u00b7 relief bonus active' : ''}</small>` : '';
    el.innerHTML = `<details class="lx" open><summary>CREW \u00b7 FACTIONS \u00b7 VICTORY</summary>${era}${rank}${offers}${goal}${race}${facs ? `<div class="lx-facs">${facs}</div>` : ''}${vic}<label class="lx-pal"><input type="checkbox" id="palToggle" ${sfPal === 'cb' ? 'checked' : ''}> Colour-blind safe palette</label></details>`;
    el.querySelectorAll('[data-offer]').forEach(b => b.addEventListener('click', async () => { b.disabled = true; const r = await send('respondOffer', { id: b.dataset.offer, accept: b.dataset.accept === '1' }); if (r && r.ok) toast(b.dataset.accept === '1' ? 'Offer accepted.' : 'Offer declined.'); }));
    const pt = el.querySelector('#palToggle'); pt && pt.addEventListener('change', () => { sfPal = pt.checked ? 'cb' : 'std'; try { localStorage.setItem('sfPalette', sfPal); } catch (_) {} applyPalette(); toast(pt.checked ? 'Colour-blind safe palette on.' : 'Standard palette.'); });
  }

  function renderBridgeBrief(){
    const el=$('bridgeBrief'); if(!el||!me||!S)return;
    const ownBeacons=(S.beacons||[]).filter(b=>b.ownerPid===me.id);
    const extractors=Object.values(S.tiles||{}).filter(t=>t.structure?.ownerPid===me.id&&t.structure.id==='extractor').length;
    const defenses=Object.values(S.tiles||{}).filter(t=>t.defense&&t.defense.ownerPid===me.id).length;
    const hostiles=S.fleets.filter(f=>f.owner!=='terran'&&f.hp>0&&hostileId(f.owner,f.playerId)).length+(S.strongholds||[]).filter(x=>x.seen&&hostileId(x.faction)).length;
    const unit=fleet?.unitDesign||'captain';
    const guidance={
      explorer:['SURVEY THE FRONTIER','Run a frontier survey to reveal deposits, anomalies and hidden systems.'],
      scout:['PUSH THE FOG BACK','Scout beyond your beacon network and report new contacts.'],
      rangers:['MAP AHEAD OF THE FLEET','Survey nearby sectors and uncover resource opportunities.'],
      miner:['AUTOMATED RESOURCE NETWORK','Build extractors directly on claimed resource nodes and connect them with supply lines.'],
      defense_engineer:['FORTIFY THE FRONTIER','Build a defense platform on a vulnerable tile inside your territory.'],
      beacon_tender:['EXTEND THE NETWORK','Clear nearby hostiles, then plant a communications beacon to claim the frontier.'],
      engineer:['SECURE NEW TERRITORY','Clear the area and extend your communications network with a beacon.'],
      settler:['CHOOSE YOUR FIRST HOME','Settle on a star system near strategic deposits. The recommended site is marked on your map; move the settler there and choose FOUND SETTLEMENT.']
    };
    const [tipTitle,tipText]=guidance[unit]||['COMMAND YOUR FLEET','Explore, investigate hostile installations, protect your infrastructure and coordinate your specialist units.'];
    const latest=(S.log||[]).find(x=>['event','combat','econ','diplo'].includes(x.kind));
    const territory=me.civ?.territory||0, discoveries=me.exploration?.discoveries||0, surveys=me.exploration?.surveys||0;
    el.innerHTML=`<div class="brief-head"><span><i class="brief-pulse"></i> COMMAND INTELLIGENCE</span><b>${hostiles?`<em>${hostiles} HOSTILE CONTACT${hostiles===1?'':'S'}</em>`:'SECTOR QUIET'}</b></div><div class="brief-grid">
      <div class="brief-stat"><small>CONTROLLED HEXES</small><b>${territory}</b><span>Territory</span></div>
      <div class="brief-stat"><small>BEACON NETWORK</small><b>${ownBeacons.length}<i>${ownBeacons.filter(b=>b.connected).length} LINKED</i></b><span>Communications</span></div>
      <div class="brief-stat"><small>AUTOMATED EXTRACTORS</small><b>${extractors}</b><span>Resource nodes · ${defenses} defenses</span></div>
      <div class="brief-stat"><small>EXPLORATION</small><b>${discoveries}</b><span>${surveys} surveys completed</span></div>
    </div><div class="brief-guidance"><span class="brief-icon">${unit==='miner'?'⇢':unit==='explorer'||unit==='scout'?'⌕':unit==='settler'?'⌂':unit==='defense_engineer'?'⬡':unit==='beacon_tender'||unit==='engineer'?'⌁':'✦'}</span><div><small>NEXT FIELD OPPORTUNITY · ${esc(tipTitle)}</small><p>${esc(tipText)}</p></div></div>${me.settlementHint&&!(me.civ?.cities>0)?`<div class="brief-feed"><small>RECOMMENDED SETTLEMENT · ${esc(me.settlementHint.name)}</small><span>${me.settlementHint.nearbyNodes} resource nodes nearby · ${(me.settlementHint.resources||[]).map(x=>x.toUpperCase()).join(' / ')||'Survey more sectors'} · ${me.settlementHint.q},${me.settlementHint.r}</span></div>`:''}${latest?`<div class="brief-feed"><small>GALACTIC INTEL</small><span>${esc(latest.text)}</span></div>`:''}<section class="advisor-panel"><div class="advisor-head"><b>✦ COMMAND ADVISOR</b><span>LIVE STRATEGIC GUIDANCE</span></div>${(me.advisor||[]).slice(0,3).map(a=>`<article class="advisor-tip priority-${a.priority>=90?'high':a.priority>=65?'medium':'low'}"><div><b>${esc(a.title)}</b><p>${esc(a.body)}</p></div><button type="button" data-advisor-tab="${esc(a.tab)}" ${a.unitId?`data-advisor-unit="${esc(a.unitId)}"`:''} ${a.action==='engage'&&a.targetId?`data-advisor-engage="${esc(a.targetId)}"`:''}>${a.action==='engage'?'⚔ ENGAGE':a.unitId?'SELECT UNIT':a.tab==='research'?'OPEN TECH':a.tab==='cities'?'OPEN COLONIES':a.tab==='diplomacy'?'OPEN DIPLOMACY':'VIEW'}</button></article>`).join('')||'<small>All systems nominal. Continue exploring and developing your civilization.</small>'}</section>`;
    el.querySelectorAll('[data-advisor-tab]').forEach(b=>b.addEventListener('click',async()=>{if(b.dataset.advisorEngage&&b.dataset.advisorUnit){const foe=(S.fleets||[]).find(f=>f.id===b.dataset.advisorEngage);const r=await send('unitOrder',{id:b.dataset.advisorUnit,order:'engage',targetId:b.dataset.advisorEngage,...(foe?{q:foe.q,r:foe.r}:{})});toast(r?.ok?'⚔ ENGAGE order set — your warship will close and attack every cycle.':'Could not set ENGAGE order.',!r?.ok);if(r?.ok)return;}if(b.dataset.advisorUnit){send('selectFleet',{id:b.dataset.advisorUnit}).then(r=>{if(r&&r.ok){const u=(S.fleets||[]).find(x=>x.id===b.dataset.advisorUnit);if(u){fleet=u;sel={q:u.q,r:u.r};centerOn(u.q,u.r);renderInspector();renderActions();}}});}if(b.dataset.advisorTab==='research'||b.dataset.advisorTab==='cities'||b.dataset.advisorTab==='diplomacy'){activateMainTab('empire');navigateEmpireSection(b.dataset.advisorTab==='cities'?'cities':b.dataset.advisorTab);}else activateMainTab('map');}));
  }

  function renderLivingSystems(){
    const el=$('livingSystems');if(!el||!S||!me)return;const live=S.livingSystems||{},eco=live.economy||{},spy=(live.espionageByPlayer||{})[me.id]||{},arcs=live.storylines||[],lf=S.livingFrontier||{};
    const targets=(S.factions||[]).filter(f=>f.met&&['choir','syndicate','helix'].includes(f.id));
    const missions=Object.entries({gather:'Signals Intelligence',sabotage:'Industrial Sabotage',steal:'Technology Extraction',influence:'Covert Influence'}).map(([id,n])=>`<option value="${id}">${n}</option>`).join('');
    const active=(spy.missions||[]).map(m=>`<div class="intel-row"><b>◉ ${esc(m.definition?.name||m.kind)}</b><span>${esc(m.target.toUpperCase())} · ${Math.min(100,Math.round(m.progress/Math.max(1,m.required)*100))}% · ${esc(m.status)}</span></div>`).join('');
    const story=arcs.map(a=>a.status==='active'?`<article class="living-story"><small>BRANCHING CIVILIZATION STORYLINE</small><b>${esc(a.title)} · ${esc(a.chapter?.title||'')}</b><p>${esc(a.chapter?.body||a.summary)}</p><div class="living-choices">${(a.chapter?.choices||[]).map(c=>`<button data-story-arc="${a.id}" data-story-choice="${c.id}">${esc(c.label)}<small>${esc(c.desc)}${Object.keys(c.cost||{}).length?' · COST '+Object.entries(c.cost).map(([k,v])=>`${v} ${k}`).join(', '):''}</small></button>`).join('')}</div></article>`:a.status==='complete'?`<div class="intel-row"><b>✓ ${esc(a.title)}</b><span>Storyline completed</span></div>`:'').join('');
    const market=Object.entries(eco.market||{}).map(([k,v])=>`<span class="market-chip">${k.toUpperCase()} <b>${Number(v.price||1).toFixed(2)}×</b> <small>${v.trend>0?'▲':v.trend<0?'▼':'—'}</small></span>`).join('');
    el.innerHTML=`<div class="intel-head"><div><small>STRATEGIC INTELLIGENCE & CIVILIZATION CHRONICLES</small><b>LIVING SYSTEMS</b></div><span>REAL-TIME</span></div><section class="living-block"><b>⌁ CONTINUOUS ECONOMY</b><p>Colonies generate resources between command cycles. Markets respond gradually to supply and demand; production continues while you plan.</p><div class="market-strip">${market||'Market data initializing'}</div><small>REAL-TIME OUTPUT · ${Object.entries((eco.incomeByPlayer||{})[me.id]||eco.realTimeIncome||{}).map(([k,v])=>`${k}: +${Number(v).toFixed(2)}/min`).join(' · ')||'Your first colony will begin generating output.'}</small></section><section class="living-block"><b>◉ ESPIONAGE & COUNTERINTELLIGENCE</b><p>Deploy covert agents against civilizations you have met. Missions resolve over real time and can succeed, fail or expose your network.</p><div class="living-controls"><select id="spyTarget">${targets.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select><select id="spyMission">${missions}</select><button id="launchSpy" ${targets.length?'':'disabled'}>DEPLOY AGENT</button></div><small>${spy.agents?.agents||1} AGENTS · EXPERIENCE ${spy.agents?.level||0}</small>${active||'<div class="intel-empty">No agents deployed.</div>'}${(spy.history||[]).slice(0,3).map(h=>`<div class="intel-row"><b>${esc(h.text)}</b><span>CYCLE ${h.turn}</span></div>`).join('')}</section><section class="living-block"><b>✧ BRANCHING CIVILIZATION STORIES</b><p>Long-form events evolve from your campaign. Choices can alter resources, relationships and future opportunities.</p>${story||'<div class="intel-empty">No active story decision. New storylines emerge as the galaxy develops.</div>'}</section><section class="living-block frontier-live"><b>🌌 LIVING FRONTIER · THE UNIVERSE EXPANDS</b><p>When autonomous explorers reach the edge of mapped space, new connected hexes, star systems, anomalies and resource fields are generated and permanently added to this campaign.</p><div class="market-strip"><span>REGIONS CHARTED <b>${(lf.regions||[]).length}</b></span><span>INDEPENDENT POWERS <b>${(lf.independentCivilizations||[]).length}</b></span><span>THE BEYOND <b>${lf.beyond?.unlocked?'UNLOCKED':'UNMAPPED'}</b></span></div>${(lf.regions||[]).slice(0,5).map(r=>`<div class="intel-row"><b>✦ ${esc(r.name)}</b><span>${r.systems} systems · depth ${r.depth} · ${(r.phenomena||[]).map(esc).join(' / ')}</span></div>`).join('')||'<div class="intel-empty">The outer frontier awaits your survey vessels.</div>'}<div class="living-controls"><select id="lfContactCiv">${(lf.independentCivilizations||[]).map(c=>`<option value="${esc(c.id)}">${esc(c.name||c.id)} · ${c.frontier?.colonies||0} frontier colonies</option>`).join('')||'<option value="">No independent civilizations detected</option>'}</select><select id="lfContactApproach"><option value="science">Scientific translation</option><option value="trade">Trade overture</option><option value="culture">Cultural exchange</option><option value="defense">Defensive cooperation</option></select><button id="lfContact" ${(lf.independentCivilizations||[]).length?'':'disabled'}>INITIATE FIRST CONTACT</button></div>${Object.entries(lf.firstContacts||{}).map(([id,c])=>`<div class="intel-row"><b>◉ ${esc((lf.independentCivilizations||[]).find(x=>x.id===id)?.name||id)}</b><span>${esc(c.status)} · language ${c.language}% · trust ${c.trust}%</span></div>`).join('')}</section><section class="living-block"><b>🏗 GALACTIC GREAT WORKS</b><p>Coordinate multi-cycle megaprojects that permanently change the strategic map and economy.</p><div class="living-controls"><select id="lfGreatWork"><option value="dyson_swarm">Dyson Swarm · stellar energy</option><option value="world_engine">World Engine · planetary transformation</option><option value="quantum_gateway">Quantum Gateway · long-range passage</option><option value="stellar_forge">Stellar Forge · advanced manufacturing</option><option value="galactic_defense">Galactic Defense Network · crisis response</option></select><button id="lfStartWork">BEGIN GREAT WORK</button></div>${(lf.works||[]).map(w=>`<div class="intel-row"><b>${esc(w.name)} · ${esc(w.status.toUpperCase())}</b><span>${w.progress}/${w.required} cycles · ${esc(w.effect)}</span></div>`).join('')||'<div class="intel-empty">No megaprojects underway. The largest works require mature economies.</div>'}</section><section class="living-block"><b>📜 GALACTIC CHRONICLE & ANCIENT HISTORY</b><p>Milestones, first contacts, major events and discoveries persist in the campaign record.</p>${lf.ancient?.revealed?`<div class="intel-row rescue"><b>THE PREVIOUS CYCLE</b><span>${(lf.ancient.fragments||[]).map(esc).join(' · ')}</span></div>`:''}${(lf.corporations||[]).map(c=>`<div class="intel-row"><b>▣ ${esc(c.name)} · ${esc(c.sector.toUpperCase())}</b><span>Capital ${c.capital} · influence ${c.influence} · level ${c.level}</span></div>`).join('')}<div class="living-controls"><select id="lfMercenary">${(lf.mercenaryOffers||[]).map(m=>`<option value="${esc(m.id)}">${esc(m.name)} · ${m.cost} credits · ${m.upkeep}/cycle</option>`).join('')||'<option value="">No contracts available</option>'}</select><button id="lfHireMercenary" ${(lf.mercenaryOffers||[]).length?'':'disabled'}>HIRE MERCENARY</button></div>${(lf.planetary?Object.values(lf.planetary):[]).filter(p=>S.colonies.some(c=>c.id===p.colonyId&&c.ownerPid===me.id)).map(p=>`<div class="intel-row"><b>♧ ${esc(p.climate)} · ${esc(p.biome)}</b><span>Environment ${Math.round(p.environment)}% · stability ${Math.round(p.stability)}% · biodiversity ${Math.round(p.ecosystem?.biodiversity||0)}% · ${esc(p.ecosystem?.alienLife||'life unclassified')}${p.rebellion?' · CIVIL UNREST':''}</span></div>`).join('')}${(lf.events||[]).slice(0,3).map(e=>`<div class="intel-row"><b>${esc(e.title)}</b><span>Cycle ${e.turn} · ${esc(e.description)}</span></div>`).join('')}${(lf.history||[]).slice(0,5).map(h=>`<div class="intel-row"><b>${esc(h.text)}</b><span>Cycle ${h.turn} · ${esc(h.type)}</span></div>`).join('')||'<div class="intel-empty">Your civilization’s history begins with its first discoveries.</div>'}</section>`;
    el.querySelector('#lfContact')?.addEventListener('click',()=>socket.emit('frontier:contact',{civilizationId:el.querySelector('#lfContactCiv')?.value,approach:el.querySelector('#lfContactApproach')?.value},r=>{if(!r||!r.ok)toast(r&&r.error||'First contact failed.',true);else toast(`First contact advanced · language ${r.contact.language}% · trust ${r.contact.trust}%.`);}));
    el.querySelector('#lfHireMercenary')?.addEventListener('click',()=>socket.emit('frontier:mercenary',{offerId:el.querySelector('#lfMercenary')?.value},r=>{if(!r||!r.ok)toast(r&&r.error||'Mercenary contract failed.',true);else toast(`${r.fleet.name} has joined your forces until cycle ${r.contractUntil}.`);}));
    el.querySelector('#lfStartWork')?.addEventListener('click',()=>socket.emit('frontier:great-work',{workId:el.querySelector('#lfGreatWork')?.value},r=>{if(!r||!r.ok)toast(r&&r.error||'Great Work could not begin.',true);else toast(`${r.work.name} construction has begun.`);}));
    el.querySelector('#launchSpy')?.addEventListener('click',()=>socket.emit('espionage:launch',{target:el.querySelector('#spyTarget').value,kind:el.querySelector('#spyMission').value},r=>{if(!r||!r.ok)toast(r&&r.error||'Agent deployment failed.',true);else toast('Covert agent deployed. Results will arrive as the operation progresses.');}));
    el.querySelectorAll('[data-story-arc]').forEach(b=>b.addEventListener('click',()=>socket.emit('story:choose',{arc:b.dataset.storyArc,choice:b.dataset.storyChoice},r=>{if(!r||!r.ok)toast(r&&r.error||'Decision failed.',true);else toast(r.complete?'Story chapter completed.':'Decision recorded.');})));
  }

  function renderLivingWorlds(){
    const el=$('livingWorldsPanel');if(!el||!S||!me)return;const worlds=S.livingWorlds||{},planets=(worlds.planets||[]).filter(p=>p.ownerPid===me.id);
    const art={frontier:'⌂',city:'▦',metropolis:'▤',ecumenopolis:'✧'};
    el.innerHTML=`<div class="intel-head"><div><small>PLANETARY DEVELOPMENT DIRECTORATE</small><b>LIVING WORLDS</b></div><span>${planets.length} CONTROLLED WORLDS</span></div><p class="worlds-intro">Colonies are living environments, not static resource icons. Population, industry, conservation and research shape each planet's visible development, ecological health and stability.</p>${planets.map(p=>`<article class="world-card"><div class="world-visual world-${esc(p.stage)}"><div class="world-orbit"></div><div class="world-planet"></div><div class="world-city">${(p.districts||[]).slice(0,7).map((d,i)=>`<i class="district d${i%7}" title="${esc(d.kind)} district"></i>`).join('')}</div><span class="world-stage">${art[p.stage]||'⌂'} ${esc(String(p.stage||'frontier').toUpperCase())}</span></div><div class="world-info"><div class="world-title"><div><small>${esc(p.climate)} · ${esc(p.biome)}</small><b>${esc(p.name)}</b></div><span>POP ${p.population||1}</span></div><div class="world-metrics"><label>ENVIRONMENT <b>${Math.round(p.environment)}%</b><i><em style="width:${p.environment}%"></em></i></label><label>BIODIVERSITY <b>${Math.round(p.biodiversity)}%</b><i><em style="width:${p.biodiversity}%"></em></i></label><label>STABILITY <b>${Math.round(p.stability)}%</b><i><em style="width:${p.stability}%"></em></i></label></div><p>Native life: ${esc(p.wildlife)} · ${p.districts?.length||0} developed districts · pollution ${Math.round(p.pollution)}%</p><label class="world-policy-label">DEVELOPMENT POLICY<select data-world-policy="${esc(p.colonyId)}"><option value="balanced" ${p.policy==='balanced'?'selected':''}>Balanced development</option><option value="restore" ${p.policy==='restore'?'selected':''}>Ecological restoration</option><option value="industrialize" ${p.policy==='industrialize'?'selected':''}>Industrial acceleration</option><option value="conserve" ${p.policy==='conserve'?'selected':''}>Conservation priority</option></select></label>${p.unrest?'<b class="world-alert">CIVIL UNREST REPORTED</b>':''}${p.ecocrisis?'<b class="world-alert">ECOLOGICAL CRISIS</b>':''}</div></article>`).join('')||'<div class="intel-empty">Your first settlement will become a living world. Establish a colony to begin planetary development.</div>'}<div class="world-events">${(worlds.events||[]).slice(0,5).map(e=>`<div class="intel-row"><b>${esc(e.text)}</b><span>CYCLE ${e.turn} · ${esc(e.type)}</span></div>`).join('')}</div>`;
    el.querySelectorAll('[data-world-policy]').forEach(sel=>sel.addEventListener('change',()=>socket.emit('world:policy',{colonyId:sel.dataset.worldPolicy,policy:sel.value},r=>{if(!r||!r.ok)toast(r?.error||'Planetary policy failed.',true);else toast('Planetary development policy updated.');})));
  }
  function renderChronicle(){
    const el=$('chroniclePanel');if(!el||!S||!me)return;const c=S.chronicle||{},arc=c.arc||{},entries=c.entries||[];const echo=!!arc.flags?.echo,decided=!!arc.flags?.echoDecision;
    let decisionHtml='';
    if(echo&&!decided) decisionHtml='<div class="chronicle-decisions"><button data-chronicle-choice="preserve">PRESERVE THE SIGNAL<small>Archive it for scientific study · +15 research</small></button><button data-chronicle-choice="answer">TRANSMIT A RESPONSE<small>Send a reply into the dark · +8 influence</small></button><button data-chronicle-choice="silence">MAINTAIN RADIO SILENCE<small>Keep your civilization undisclosed · +10 credits</small></button></div>';
    else if(decided) decisionHtml=`<div class="intel-row"><b>DECISION RECORDED</b><span>${esc(arc.decisions?.slice(-1)[0]?.choice||'The council has chosen.')}</span></div>`;
    const rows=entries.map(e=>`<article class="chronicle-entry"><i class="chronicle-dot"></i><div><small>CYCLE ${e.turn} · ${esc(e.type).toUpperCase()}</small><b>${esc(e.text)}</b></div></article>`).join('');
    el.innerHTML=`<div class="intel-head"><div><small>CAMPAIGN NARRATIVE · PERSISTENT HISTORY</small><b>GALACTIC CHRONICLE</b></div><span>${entries.length} RECORDED EVENTS</span></div><section class="chronicle-arc"><div class="chronicle-kicker">ECHOES OF THE FIRST AGE · CHAPTER ${arc.chapter||1}</div><h3>${echo?'The Signal Beneath the Stars':'The Silent Frontier'}</h3><p>${echo?'A repeating signal has emerged from the cosmic background. Its source predates every civilization in the current star charts. Your council must decide how to respond.':'Build your first settlement, explore the frontier and investigate discoveries. The oldest mysteries reveal themselves through the history your civilization creates.'}</p>${decisionHtml}</section><div class="chronicle-timeline">${rows||'<div class="intel-empty">Your civilization history begins with its first actions.</div>'}</div>`;
    el.querySelectorAll('[data-chronicle-choice]').forEach(b=>b.addEventListener('click',()=>socket.emit('chronicle:decision',{choice:b.dataset.chronicleChoice},r=>{if(!r||!r.ok)toast(r?.error||'Decision unavailable.',true);else toast(`${r.choice}: ${r.effect}`);} )));
  }
  let cosmosState=null, cosmosFetchAt=0, cosmosBusy=false;
  const cosmosNames={main_sequence:'Main sequence',red_giant:'Red giant',white_dwarf:'White dwarf',neutron_star:'Neutron star',black_hole:'Black hole'};
  function loadCosmos(){
    if(!me||cosmosBusy||Date.now()-cosmosFetchAt<2500)return;cosmosBusy=true;cosmosFetchAt=Date.now();
    fetch('/api/universe?playerId='+encodeURIComponent(me.id),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Cosmos telemetry unavailable');return r.json();}).then(d=>{cosmosState=d;if(lastTab==='log')renderCosmos();}).catch(e=>console.warn('STARFALL cosmos telemetry:',e.message)).finally(()=>cosmosBusy=false);
  }
  function universeAction(type,extra={}){socket.emit('universe:action',{type,...extra},r=>{if(!r||!r.ok){toast(r?.error||'Cosmic operation failed.',true);return;}toast('Operation recorded in the Galactic Chronicle.');cosmosFetchAt=0;loadCosmos();});}
  function renderCosmos(){
    const el=$('livingCosmosPanel');if(!el||!me)return;loadCosmos();const u=cosmosState||{},stars=u.stars||[],levs=u.leviathans||[],eco=u.ecosystems||[],um=u.umbral||{},forces=u.forces||{},camp=u.campaign||{},crew=u.crew||{},entries=u.chronicle||[];
    const forceBar=(name,val,cls)=>`<div class="cosmos-force ${cls}"><div><b>${name}</b><strong>${Math.round(val||0)}%</strong></div><i><em style="width:${Math.max(0,Math.min(100,val||0))}%"></em></i></div>`;
    const starCards=stars.slice(0,12).map(st=>`<article class="cosmos-star"><div class="cosmos-star-art ${esc(st.stage||'main_sequence')}"><i></i><b>✦</b></div><div class="cosmos-star-info"><small>${esc(cosmosNames[st.stage]||st.stage||'Unknown star')} · ${esc(st.type||'stellar')}</small><b>${esc(st.name||'Unnamed Star')}</b><span>STABILITY ${Math.round(st.stability||0)}% · AGE ${st.age||0} cycles</span></div></article>`).join('');
    const leviathanCards=levs.slice(0,8).map(l=>`<article class="cosmos-life"><span class="leviathan-glyph">◉</span><div><b>${esc(l.name)}</b><small>${esc(l.temperament||'unclassified')} · ${l.discovered?'CONTACT CONFIRMED':'UNCONFIRMED SIGNAL'} · ${l.q}, ${l.r}</small></div><em>${l.health||100}%</em></article>`).join('');
    const crewCards=(crew.members||[]).map(m=>`<article class="cosmos-crew"><div class="crew-avatar">${esc((m.name||'?').slice(0,1))}</div><div><b>${esc(m.name)}</b><small>${esc(m.role)} · ${esc(m.trait)}</small><span>LEVEL ${m.level||1} · BOND ${m.bond||0} · LOYALTY ${m.loyalty||0}</span></div><div class="crew-buttons"><button data-crew-choice="support" data-crew-id="${esc(m.id)}">SUPPORT</button><button data-crew-choice="challenge" data-crew-id="${esc(m.id)}">CHALLENGE</button></div></article>`).join('');
    const resourceNames=Object.entries(u.resources||{}).map(([k,v])=>`<span class="cosmos-resource"><b>${esc(v)}</b><small>${esc(k)}</small></span>`).join('');
    const timeline=entries.slice(0,7).map(e=>`<article class="cosmos-event"><small>CYCLE ${e.turn} · ${esc(e.kind||'event').toUpperCase()}</small><b>${esc(e.text)}</b></article>`).join('');
    const colonies=(S.colonies||[]).filter(c=>c.ownerPid===me.id);const canGateway=!!um.unlocked;
    el.innerHTML=`<header class="cosmos-hero"><div class="cosmos-nebula"></div><div class="cosmos-hero-copy"><small>STARFALL · GALACTIC SCIENCE DIRECTORATE</small><h2>THE LIVING COSMOS</h2><p>The galaxy evolves beyond the edge of your sensors. Study its stars, respect its inhabitants, and decide what answers from the dark.</p><div class="cosmos-hero-stats"><span><b>${stars.length}</b> STAR RECORDS</span><span><b>${levs.length}</b> LEVIATHANS</span><span><b>${eco.length}</b> ECOSYSTEMS</span><span><b>${entries.length}</b> CHRONICLE EVENTS</span></div></div></header>
    <div class="cosmos-section-heading"><div><small>12.0 · GALACTIC FOUNDATIONS</small><h3>RESOURCE SPECTRUM</h3></div><span>LOGISTICS & DISCOVERY</span></div><div class="cosmos-resource-grid">${resourceNames||'<span class="cosmos-muted">Resource telemetry will populate as the frontier is explored.</span>'}</div>
    <div class="cosmos-two-col"><section class="cosmos-module"><div class="cosmos-section-heading"><div><small>12.1 · STELLAR EVOLUTION</small><h3>STAR ATLAS</h3></div><span>${stars.length} RECORDS</span></div><div class="cosmos-star-grid">${starCards||'<p class="cosmos-muted">No stellar records detected.</p>'}</div></section><section class="cosmos-module"><div class="cosmos-section-heading"><div><small>12.2 · LIVING ECOSYSTEMS</small><h3>THE GREAT MIGRATIONS</h3></div><span>${levs.length} LIFE SIGNS</span></div><div class="cosmos-life-list">${leviathanCards||'<p class="cosmos-muted">The deep field is quiet. For now.</p>'}</div><p class="cosmos-note">Leviathans are independent lifeforms. A contact is not automatically a hostile encounter.</p></section></div>
    <section class="cosmos-module umbral-module"><div class="umbral-art"><div class="umbral-rift"></div><span>THE UM­BRAL</span></div><div class="umbral-copy"><small>12.3 · DIMENSIONAL DISCOVERY</small><h3>${um.unlocked?'THE GATEWAY IS OPEN':'A SECOND TOPOLOGY'}</h3><p>${um.unlocked?'A separate dimension lies beyond the boundary. Its geometry and stability continue to change.':'This is not another region of space. Research the dimensional signal to map the first boundary.'}</p><div class="umbral-stats"><span>STABILITY <b>${Math.round(um.stability??100)}%</b></span><span>GATEWAYS <b>${(um.gateways||[]).length}</b></span><span>INCURSIONS <b>${(um.incursions||[]).length}</b></span></div><div class="cosmos-actions">${!um.unlocked?`<button data-cosmos-action="research_umbral" ${me.research<80?'disabled':''}>RESEARCH UMBRAL · 80 RP</button>`:`<button data-cosmos-action="build_gateway" ${(wallet().credits<250||wallet().crystals<30)?'disabled':''}>BUILD STABILIZER · 250 CREDITS / 30 CRYSTALS</button>`}</div></div></section>
    <div class="cosmos-two-col"><section class="cosmos-module"><div class="cosmos-section-heading"><div><small>12.4 · COSMIC MYTHOLOGY</small><h3>THE TWO FORCES</h3></div><span>INFLUENCE</span></div><p class="cosmos-note">Neither force is a simple moral alignment. Their gifts and consequences are still being understood.</p>${forceBar('THE DEVOURING',forces.devouring,'devouring')}${forceBar('THE RADIANCE',forces.radiance,'radiance')}<div class="cosmos-actions"><button data-cosmos-action="align" data-force="devouring">STUDY THE DEVOURING</button><button data-cosmos-action="align" data-force="radiance">STUDY THE RADIANCE</button></div></section><section class="cosmos-module"><div class="cosmos-section-heading"><div><small>12.5 · EMERGENT NARRATIVE</small><h3>CAMPAIGN CONVERGENCE</h3></div><span>ACT ${(camp.act||0)+1} / 5</span></div><div class="convergence-meter"><i style="width:${Math.min(100,camp.convergence||0)}%"></i></div><b class="convergence-name">${esc(['Silent Frontier','Age of Empires','Ancient Network','The Awakening','The Convergence'][camp.act||0]||'The Convergence')}</b><p class="cosmos-note">Campaign milestones emerge from discoveries, contact and the choices made by civilizations.</p><div class="cosmos-act-list">${['Silent Frontier','Age of Empires','Ancient Network','The Awakening','The Convergence'].map((a,i)=>`<span class="${i<=(camp.act||0)?'complete':''}"><i>${i<(camp.act||0)?'✓':i+1}</i>${a}</span>`).join('')}</div></section></div>
    <section class="cosmos-module crew-module"><div class="cosmos-section-heading"><div><small>12.6 · CHARACTERS & COMPANIONS</small><h3>YOUR CREW, YOUR FAMILY</h3></div><span>MORALE ${crew.morale||70}%</span></div><p class="cosmos-note">Your crew remembers how you treat them. Support builds trust; difficult challenges can sharpen experience but strain relationships.</p><div class="cosmos-crew-grid">${crewCards||'<p class="cosmos-muted">Crew manifest initializing.</p>'}</div></section>
    <section class="cosmos-module chronicle-module"><div class="cosmos-section-heading"><div><small>THE CONVERGENCE</small><h3>GALACTIC CHRONICLE</h3></div><span>SHARED HISTORY</span></div><div class="cosmos-timeline">${timeline||'<p class="cosmos-muted">The chronicle awaits your first discovery.</p>'}</div></section>`;
    el.querySelectorAll('[data-cosmos-action]').forEach(b=>b.onclick=()=>universeAction(b.dataset.cosmosAction,{force:b.dataset.force}));
    el.querySelectorAll('[data-crew-choice]').forEach(b=>b.onclick=()=>universeAction('crew_choice',{memberId:b.dataset.crewId,choice:b.dataset.crewChoice}));
  }

  // 12.26 phone command deck: one advisor action + idle cycling, thumb zone.
  let idleCycleIdx = 0;
  function renderCommandDeck(){
    const el=$('commandDeck'); if(!el||!me) return;
    el.classList.toggle('advisor-hidden',advisorHidden);
    if(advisorHidden){el.innerHTML='<button type="button" class="deck-reopen" id="deckReopen">✦ ADVISOR</button>';
      $('deckReopen').onclick=()=>{advisorHidden=false;renderCommandDeck();};return;}
    const top=(me.advisor||[])[0];
    const idle=(S.fleets||[]).filter(f=>f.owner==='terran'&&f.playerId===me.id&&f.hp>0&&(f.mp||0)>0&&!['auto_explore','fortify','alert','patrol','path','paused','engage'].includes(f.orders?.mode));
    const research=me.researching?`🔬 ${esc(me.techTree?.[me.researching]?.name||me.researching)}`:'🔬 No research chosen';
    el.innerHTML=`<button type="button" class="deck-hide" id="deckHide" aria-label="Hide advisor">✕</button><div class="deck-main"><small>✦ ADVISOR · NEXT ACTION</small><b>${top?esc(top.title):'All systems nominal'}</b><span>${top?esc(top.body):'Tap END TURN and watch the shared screen.'}</span><em>${research}</em></div><div class="deck-btns">${top&&top.action==='engage'?`<button id="deckEngage" class="deck-engage" type="button">⚔ ENGAGE</button>`:top?`<button id="deckGo" type="button">${top.unitId?'SELECT UNIT':top.tab==='research'?'OPEN TECH':top.tab==='cities'?'OPEN COLONIES':'VIEW'}</button>`:''}<button id="deckNext" type="button" ${idle.length?'':'disabled'}>⏭ NEXT IDLE (${idle.length})</button></div>`;
    $('deckHide').onclick=()=>{advisorHidden=true;renderCommandDeck();};
    const go=$('deckGo'); if(go)go.onclick=()=>{if(top.unitId){send('selectFleet',{id:top.unitId}).then(r=>{if(r&&r.ok){const u=(S.fleets||[]).find(x=>x.id===top.unitId);if(u){fleet=u;selectedUnitIds=new Set([u.id]);sel={q:u.q,r:u.r};centerOn(u.q,u.r);renderInspector();renderActions();renderUnitCommandDock();openDrawer('right','unitCommandDock');}}});}if(top.tab==='research'||top.tab==='cities'||top.tab==='diplomacy'){activateMainTab('empire');navigateEmpireSection(top.tab==='cities'?'cities':top.tab);}else activateMainTab('map');};
    const eng=$('deckEngage'); if(eng)eng.onclick=async()=>{const foe=(S.fleets||[]).find(f=>f.id===top.targetId);const r=await send('unitOrder',{id:top.unitId,order:'engage',targetId:top.targetId,...(foe?{q:foe.q,r:foe.r}:{})});toast(r?.ok?'⚔ ENGAGE order set — closing to attack.':'Could not set ENGAGE order.',!r?.ok);};
    const nxt=$('deckNext'); if(nxt)nxt.onclick=()=>{if(!idle.length)return;const u=idle[idleCycleIdx++%idle.length];send('selectFleet',{id:u.id}).then(r=>{if(r&&r.ok){fleet=u;selectedUnitIds=new Set([u.id]);sel={q:u.q,r:u.r};centerOn(u.q,u.r);activateMainTab('map');renderInspector();renderActions();renderUnitCommandDock();openDrawer('right','unitCommandDock');toast(`${u.name} · ${u.mp||0} movement left`);}});};
  }
  function render() {
    if (!S) return; renderClasses(); paintModeChoice(); paintLaterBadges();
    me = S.players.find(p => p.id === myId) || null;
    $('joinScreen').classList.toggle('hidden', !!me); $('ctl').classList.toggle('hidden', !me);
    if (!me) return;
    renderCaptainProgression();
    const op = S.campaign && S.campaign.active; const bonus = op && op.bonus; $('campaignMobile').innerHTML = op ? `<div class="optype">CHAPTER ${S.campaign.chapter||1} · ${String(op.type).toUpperCase()}</div><b>${esc(op.title)}</b><p>${esc(op.description)}</p><div class="bar"><i style="width:${Math.min(100,(op.progress||0)/Math.max(1,op.target)*100)}%"></i></div><small><span>${op.progress||0} / ${op.target}</span><span>${S.campaign.completed||0} completed</span></small>${bonus?`<div class="campaign-bonus">${bonus.complete?'✓ BONUS SECURED':'BONUS'} · ${bonus.progress||0} / ${bonus.target}</div>`:''}${S.campaign.saga?`<div class="campaign-bonus">${esc(S.campaign.saga.title)} · ${S.campaign.saga.status==='complete'?'COMPLETE':esc(S.campaign.saga.objective)}</div>`:''}` : 'Awaiting campaign operation…';
    fleet = S.fleets.find(f => f.id === lastActiveFleetId && f.hp > 0 && !f.embarkedOn) || S.fleets.find(f => f.id === me.fleetId && f.hp > 0 && !f.embarkedOn);
    if (fleet && fleet.id !== lastActiveFleetId) { lastActiveFleetId=fleet.id; sel={q:fleet.q,r:fleet.r}; if(CW>10&&CH>10) centerOn(fleet.q,fleet.r); }
    document.documentElement.style.setProperty('--pc', PCOL[me.color]);
    $('myName').textContent = me.name; $('myClass').textContent = me.class + ' · ' + (S.classes[me.class] || {}).ship; $('turn').textContent = S.turn;
    $('lvTxt').textContent = 'LV ' + me.level; $('xpBar').style.width = Math.min(100, me.xp / me.xpNext * 100) + '%';
    const E = wallet(), inc = (me.civ && me.civ.income) || {};
    $('resStrip').innerHTML = [['CREDITS', 'credits', '₡'], ['ALLOYS', 'alloys', ''], ['CRYSTAL', 'crystals', ''], ['FOOD', 'food', ''], ['YOUR RP', 'personalResearch', ''], ['INFLUENCE', 'influence', '']].map(([n, k, p]) => { const val = k === 'personalResearch' ? me.research : E[k], d = k === 'personalResearch' ? me.researchIncome : inc[k]; return `<div class="rc"><small>${n}</small><b>${p}${Math.floor(val)}</b>${d ? `<i class="${d < 0 ? 'neg' : ''}">${d > 0 ? '+' : ''}${Number(d.toFixed(1))}</i>` : ''}</div>`; }).join('');
    if (fleet) {
      if (lastHp !== null && fleet.hp < lastHp) navigator.vibrate && navigator.vibrate([120, 60, 120]); lastHp = fleet.hp;
      if (!view.centered && CW > 10) centerOn(fleet.q, fleet.r);
      $('fleetCard').innerHTML = `<div class="row">HULL<b>${fleet.hp} / ${fleet.maxHp}</b><div class="bar hp ${fleet.hp / fleet.maxHp < .35 ? 'low' : ''}"><i style="width:${Math.max(0, fleet.hp / fleet.maxHp * 100)}%"></i></div></div><div class="row">SHIELDS<b>${fleet.shield} / ${fleet.maxShield}</b><div class="bar sh"><i style="width:${fleet.maxShield ? fleet.shield / fleet.maxShield * 100 : 0}%"></i></div></div><div class="row">ENERGY<b>${me.energy} / ${me.maxEnergy}</b><div class="bar en"><i style="width:${me.energy / me.maxEnergy * 100}%"></i></div></div><div class="row">ATK <b>${fleet.atk} · RANGE ${fleet.range}</b></div><div class="pips">MOVE ${Array.from({ length: fleet.move }, (_, i) => `<span class="pip ${i < fleet.mp ? 'on' : ''}"></span>`).join('')}&nbsp;&nbsp;ACT ${[0, 1].map(i => `<span class="pip ap ${i < fleet.ap ? 'on' : ''}"></span>`).join('')}</div><div class="unit-cycle-controls"><button id="nextReadyUnit" type="button">NEXT UNIT WITH MOVEMENT</button><small>${S.fleets.filter(u=>u.owner==='terran'&&u.playerId===me.id&&u.hp>0&&!u.embarkedOn&&(u.mp||0)>0).length} units still have movement</small></div>${fleet.commander?`<div class="commander-ship"><b>COMMANDER · LEVEL ${fleet.commander.level}</b><small>${fleet.commander.xp} / ${fleet.commander.level*120} XP · ${fleet.commander.points||0} ability points</small><div class="commander-skills">${Object.entries(S.commanderSkills||{}).map(([id,sk])=>{const rank=(fleet.commander.skills||{})[id]||0;return `<button data-cmdskill="${id}" ${(fleet.commander.points||0)<1||rank>=sk.max||me.ready?'disabled':''}>${sk.name} ${rank}/${sk.max}</button>`}).join('')}</div></div>`:''}`;
      $('fleetCard').querySelectorAll('[data-cmdskill]').forEach(b=>b.onclick=()=>send('commanderUpgrade',{fleet:fleet.id,skill:b.dataset.cmdskill}));const nextReady=$('nextReadyUnit');if(nextReady)nextReady.onclick=async()=>{const units=S.fleets.filter(u=>u.owner==='terran'&&u.playerId===me.id&&u.hp>0&&!u.embarkedOn&&(u.mp||0)>0).sort((a,b)=>(a.id===fleet?.id?1:0)-(b.id===fleet?.id?1:0));if(!units.length){toast('No units have movement points remaining.');return;}const next=units[0];const r=await send('selectFleet',{id:next.id});if(r&&r.ok){lastActiveFleetId=next.id;fleet=next;sel={q:next.q,r:next.r};centerOn(next.q,next.r);render();}};
    }
    $('cycLbl').textContent = 'TURN';
    renderBridgeBrief(); renderCommandDeck(); try { renderDirectives(); renderTraining(); renderLoopExtras(); } catch (err) { console.error('Directives render failed:', err); }
    reactFx(); renderCouncil(); updateMapHud(); renderSecret(); renderRecap(); renderBattlePanel();
    /* 12.39.0 clearer first-turn guidance: one compact strip on the map */
    { const ft = $('firstTurnGuide'), cities = me?.civ?.cities || 0;
      if (ft) { const show = S.turn <= 3 || !cities;
        ft.classList.toggle('hidden', !show);
        if (show) ft.innerHTML = !cities
          ? `<b>FIRST TURN</b><span>1 Select Settler Convoy (UNIT CMD) · 2 Move to a ★ SETTLE hex · 3 FOUND SETTLEMENT · 4 END TURN</span><button class="panel-x" id="ftClose" type="button" aria-label="Dismiss first-turn guide">✕</button>`
          : `<b>FIRST TURN</b><span>Queue research + production in your city, move idle units, then END TURN. Advisor (top-right) always names the next action.</span><button class="panel-x" id="ftClose" type="button" aria-label="Dismiss first-turn guide">✕</button>`;
        const fc = $('ftClose'); if (fc) fc.onclick = () => ft.classList.add('hidden');
      } }
    const nr = (S.narr || [])[0]; $('narr').classList.toggle('hidden', !nr); if (nr) $('narrText').textContent = nr.text; const startGuide=$('expeditionStart'); if(startGuide) startGuide.classList.toggle('hidden', !!(me?.civ?.cities>0));
    pruneGroup(); computeReach(); renderInspector(); renderActions(); renderRadial(); renderUnitCommandDock(); renderCityDrawer();
    // Heavy command screens are rendered only while visible. Rebuilding the full
    // research tree and academy on every socket update starved the map's input loop.
    if (lastTab === 'empire') { try { renderResearchPanel(); } catch (err) { console.error('STARFALL research render failed:', err); } try { renderEmpire(); } catch (err) { console.error('STARFALL Empire render failed:', err); } try { renderExpansionPanels(); } catch(err) { console.error('STARFALL expansion render failed:',err); } }
    if (lastTab === 'log') {
      try { renderGalacticIntel(); } catch (err) { console.error('STARFALL Intel render failed:', err); }
      try { renderLivingSystems(); renderLivingWorlds(); renderChronicle(); renderCosmos(); } catch (err) { console.error('STARFALL living systems render failed:', err); }
      try { renderLog(); } catch (err) { console.error('STARFALL log render failed:', err); }
    }
    const end = $('endBtn');
    end.disabled = S.phase !== 'play' || !!me.ready || !!S.resolving;
    if (S.phase !== 'play') end.textContent = 'CAMPAIGN OVER';
    else if (S.resolving) end.textContent = 'RESOLVING…';
    else if (me.ready) { const waiting=(S.players||[]).filter(p=>!p.ready).map(p=>p.name); end.textContent = waiting.length ? `WAITING FOR ${waiting.join(', ')}` : 'RESOLVING…'; }
    else end.textContent = (me.readiness&&me.readiness.total>0&&!end.classList.contains('armed')) ? `END TURN · ${me.readiness.total} IDLE →` : (end.classList.contains('armed')?end.textContent:'END TURN →');
    end.classList.toggle('has-idle', !!(me.readiness&&me.readiness.total>0&&!me.ready));
    const mh = $('mhLive'); if (mh) mh.textContent = 'TURN-BASED · NO REAL-TIME ATTACKS';
    const over = S.phase === 'victory' || S.phase === 'defeat'; $('over').classList.toggle('hidden', !over);
    if (over && S.victory) { $('overSmall').textContent = S.phase === 'defeat' ? 'CAMPAIGN OVER' : 'VICTORY'; $('overTitle').textContent = S.victory.title; $('overText').textContent = S.victory.text; }
  }
  let knownDiplomaticContacts=new Set();
  function showDiplomacyNotice(names){let box=document.getElementById('diplomacyAlert');if(!box){box=document.createElement('aside');box.id='diplomacyAlert';box.className='diplomacy-alert';document.body.appendChild(box);}box.innerHTML=`<div class="da-kicker">✦ GALACTIC DIPLOMATIC CHANNEL</div><b>NEW CONTACT ESTABLISHED</b><p>${names.map(esc).join(' · ')} are now available for communications, negotiation and trade.</p><div><button id="openDiplomacyNow">OPEN DIPLOMACY & TRADE</button><button id="dismissDiplomacyNow" class="panel-x" aria-label="Dismiss diplomatic notification">✕</button></div>`;box.classList.add('visible');document.getElementById('openDiplomacyNow').onclick=()=>{box.classList.remove('visible');activateMainTab('empire');navigateEmpireSection('diplomacy');};document.getElementById('dismissDiplomacyNow').onclick=()=>box.classList.remove('visible');}
  socket.on('state', s => { const met=(s.factions||[]).filter(f=>f.met).map(f=>f.id); const fresh=met.filter(id=>!knownDiplomaticContacts.has(id)); knownDiplomaticContacts=new Set(met); S = s; skew = (s.serverTime || Date.now()) - Date.now(); render(); if(fresh.length&&me){const names=fresh.map(id=>(S.factions||[]).find(f=>f.id===id)?.name||id);showDiplomacyNotice(names);} updateSurge(); if (me && lastTurn !== null && S.turn > lastTurn) { navigator.vibrate && navigator.vibrate([40, 40, 40]); } lastTurn = S.turn; });
  requestAnimationFrame(draw);
  window.__play = { get state() { return S; }, view };
})();
