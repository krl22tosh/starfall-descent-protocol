const style = `
:host{display:block;width:100%;min-width:0;max-width:100%;min-height:100%;box-sizing:border-box;color:var(--primary-text-color);font-family:var(--paper-font-body1_-_font-family,Arial,sans-serif)}
*{box-sizing:border-box}
.page{width:100%;min-width:0;max-width:1120px;margin:0 auto;padding:clamp(14px,3vw,30px)}
.hero{display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap;padding:clamp(18px,3vw,30px);border:1px solid var(--divider-color);border-radius:18px;background:linear-gradient(135deg,#0b2038,#102c45 58%,#192747);color:#f3f8ff;box-shadow:0 12px 32px #0002}
.brand{min-width:0}.eyebrow{font-size:11px;letter-spacing:.18em;color:#85dff4;font-weight:800}.hero h1{font-size:clamp(22px,4vw,34px);line-height:1.1;margin:8px 0}.hero p{margin:0;color:#c4d7e6;font-size:14px;line-height:1.5;max-width:620px}.launch{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:50px;padding:12px 20px;border:0;border-radius:12px;background:#5bd9ef;color:#062033;font-weight:900;font-size:14px;text-decoration:none;white-space:normal;cursor:pointer;touch-action:manipulation}.launch[aria-disabled="true"]{opacity:.5;pointer-events:none}.status{display:flex;align-items:center;gap:9px;margin-top:18px;padding:14px 16px;border:1px solid var(--divider-color);border-radius:12px;background:var(--card-background-color);font-size:13px;min-width:0}.dot{width:9px;height:9px;flex:none;border-radius:50%;background:var(--success-color,#35bd83)}.dot.offline{background:var(--error-color,#d9534f)}.hint{margin:14px 2px 0;color:var(--secondary-text-color);font-size:12px;line-height:1.55}.tools{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}.tools button{min-height:42px;padding:9px 14px;border:1px solid var(--divider-color);border-radius:10px;background:var(--card-background-color);color:var(--primary-text-color);font-weight:700;cursor:pointer;max-width:100%}
@media(max-width:520px){.page{padding:10px}.hero{align-items:stretch}.launch{width:100%}.status{align-items:flex-start}}
`;

class StarfallPlayerPanel extends HTMLElement {
  constructor(){
    super();
    this.attachShadow({mode:'open'});
    this._url='';
    this._state='unknown';
    this._name='STARFALL';
  }
  set hass(hass){
    const entry=Object.entries(hass?.states||{}).find(([id,s])=>id==='sensor.starfall_game'||id.startsWith('sensor.starfall_game')||s.attributes?.player_url);
    const state=entry?.[1];
    const nextUrl=state?.attributes?.player_url||'';
    const nextState=state?.state||'unknown';
    if(nextUrl!==this._url||nextState!==this._state){this._url=nextUrl;this._state=nextState;this.render();}
  }
  connectedCallback(){this.render();}
  render(){
    const valid=this.safeUrl(this._url);
    const online=valid&& !['unavailable','unknown'].includes(String(this._state));
    this.shadowRoot.innerHTML=`<style>${style}</style>
      <main class="page">
        <section class="hero">
          <div class="brand"><div class="eyebrow">STARFALL · DESCENT PROTOCOL</div><h1>Captain's Console</h1><p>Launch the full STARFALL player interface in its own browser tab. This avoids the Home Assistant embedded-frame sizing issue and gives the galaxy map the full available screen width.</p></div>
          <a class="launch" id="launch" href="${valid?this.escape(valid):'#'}" target="_blank" rel="noopener noreferrer" ${online?'':'aria-disabled="true"'}>✦ OPEN CAPTAIN CONSOLE ↗</a>
        </section>
        <div class="status"><span class="dot ${online?'':'offline'}"></span><span>${online?'Game server connected':'Waiting for STARFALL server connection'}</span></div>
        <p class="hint">Your captain profile and saved progress remain on the STARFALL server. No separate STARFALL application token is required. If the game is offline, check the STARFALL integration connection under Settings → Devices & services.</p>
        <div class="tools"><button id="refresh" type="button">↻ Refresh connection status</button><button id="copy" type="button">Copy player address</button></div>
      </main>`;
    this.shadowRoot.getElementById('refresh')?.addEventListener('click',()=>this.dispatchEvent(new CustomEvent('hass-more-info',{bubbles:true,composed:true,detail:{entityId:'sensor.starfall_game'}})));
    this.shadowRoot.getElementById('copy')?.addEventListener('click',async()=>{
      if(!valid)return;
      try{await navigator.clipboard.writeText(valid);this.shadowRoot.getElementById('copy').textContent='Copied';}
      catch(_){this.shadowRoot.getElementById('copy').textContent='Copy unavailable';}
    });
  }
  safeUrl(value){
    try{const u=new URL(String(value||''));return ['http:','https:'].includes(u.protocol)?u.href:'';}
    catch(_){return '';}
  }
  escape(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
}
if(!customElements.get('starfall-player-panel'))customElements.define('starfall-player-panel',StarfallPlayerPanel);
