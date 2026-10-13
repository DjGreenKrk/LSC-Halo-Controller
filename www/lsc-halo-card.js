/* LSC Halo Controller - experimental Lovelace card v0.8.0
 * The card intentionally does not claim to read the actual segment colors.
 * Its state is only a local working canvas and is not synchronized across browsers.
 */
class LSCHaloCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode:"open"});
    this.colors = Array(12).fill(null);
    this.selected = 0;
    this.paint = "#ff0000";
    this.brightness = 100;
    this.busy = false;
    this.mode = "colour";
    this.solid = "#ff0000";
    this.displayOverride = null;
    this.segmentDraft = null;
    this.presets = {};
    this.presetName = "";
    this.chosenPreset = "";
    this.selectedEffect = 0;
    this.selectedCombination = 0;
    this.message = "Stan segmentów nieznany. Kliknij segment, aby go pomalować.";
  }
  setConfig(config) {
    if (config.type !== "custom:lsc-halo-card") throw new Error("Invalid card type");
    this.config = config;
    this.render();
  }
  set hass(value) {
    const first = !this._hass;
    this._hass = value;
    if (first) this.refreshPresets();
  }
  async refreshPresets() {
    if (!this._hass) return;
    try {
      this.presets = await this._hass.callWS({type:"lsc_halo_controller/presets"});
      this.render();
    } catch(e) { this.message="Nie można pobrać projektów: "+(e.message||e); this.render(); }
  }
  async savePreset() {
    const name=this.presetName.trim();
    if(!name) {this.message="Podaj nazwę projektu.";this.render();return;}
    const segments=this.colors.map(entry=>{
      if(!entry)return null;
      const hsv=this.hsv(entry.color);
      return {...hsv,brightness:Math.round(entry.brightness*10)};
    });
    await this.command("save_preset",{name,segments},()=>{this.chosenPreset=name;});
    await this.refreshPresets();
  }
  async applyPreset() {
    const name=this.chosenPreset;
    if(!name||!this.presets[name])return;
    await this.command("apply_preset",{name},()=>{
      this.colors=this.presets[name].map(item=>{
        if(!item)return null;
        const h=item.hue/60,s=item.saturation/1000,v=1;
        const c=v*s,x=c*(1-Math.abs(h%2-1)),m=v-c;
        const rgb=h<1?[c,x,0]:h<2?[x,c,0]:h<3?[0,c,x]:h<4?[0,x,c]:h<5?[x,0,c]:[c,0,x];
        return {color:"#"+rgb.map(n=>Math.round((n+m)*255).toString(16).padStart(2,"0")).join(""),brightness:item.brightness/10};
      });
      this.displayOverride=null;
    });
  }
  async deletePreset() {
    if(!this.chosenPreset)return;
    await this.command("delete_preset",{name:this.chosenPreset},()=>{this.chosenPreset="";});
    await this.refreshPresets();
  }
  getCardSize() { return 5; }
  static getStubConfig() { return {type:"custom:lsc-halo-card",title:"Halo — 12 segmentów"}; }
  hsv(hex) {
    const r=parseInt(hex.slice(1,3),16)/255,g=parseInt(hex.slice(3,5),16)/255,b=parseInt(hex.slice(5,7),16)/255;
    const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
    let h=0;
    if(d){if(max===r)h=((g-b)/d)%6;else if(max===g)h=(b-r)/d+2;else h=(r-g)/d+4;h*=60;if(h<0)h+=360;}
    return {hue:Math.round(h),saturation:Math.round((max===0?0:d/max)*1000)};
  }
  path(i) {
    const a=(i*30-105)*Math.PI/180,b=((i+1)*30-105)*Math.PI/180;
    const p=(radius,ang)=>[120+radius*Math.cos(ang),120+radius*Math.sin(ang)];
    const o1=p(105,a),o2=p(105,b),i2=p(63,b),i1=p(63,a);
    return `M ${o1.join(" ")} A 105 105 0 0 1 ${o2.join(" ")} L ${i2.join(" ")} A 63 63 0 0 0 ${i1.join(" ")} Z`;
  }
  async paintSegment(i) {
    if(this.busy) return;
    if(!this._hass){this.message="Brak połączenia z Home Assistant.";this.render();return;}
    this.selected=i;
    this.busy=true;
    this.message=`Wysyłanie koloru do segmentu ${i+1}…`;
    this.render();
    try{
      const hsv=this.hsv(this.paint);
      await this._hass.callService("lsc_halo_controller","set_segment",{
        segment:i+1,hue:hsv.hue,saturation:hsv.saturation,brightness:Math.round(this.brightness*10)
      });
      this.colors[i]={color:this.paint,brightness:this.brightness};
      this.segmentDraft=null;
      this.displayOverride = null;
      this.message=`Segment ${i+1}: polecenie wysłane. Brak potwierdzenia stanu fizycznego.`;
    }catch(e){this.message=`Błąd segmentu ${i+1}: ${e.message||String(e)}`;}
    finally{this.busy=false;this.render();}
  }
  async command(service, data, success) {
    if (this.busy || !this._hass) return;
    this.busy = true;
    this.message = "Wysyłanie polecenia…";
    this.render();
    try {
      await this._hass.callService("lsc_halo_controller", service, data);
      if (success) success();
      this.message = "Polecenie wysłane; nie jest to potwierdzenie stanu lampy.";
    } catch(e) { this.message = "Błąd: " + (e.message || String(e)); }
    finally { this.busy = false; this.render(); }
  }
  render(){
    if(!this.config) return;
    const root=this.shadowRoot;
    root.innerHTML=`<style>
      :host{display:block}ha-card{padding:18px;display:block}
      h3{margin:0 0 8px;font-size:1.1rem}p{margin:6px 0;color:var(--secondary-text-color)}
      .layout{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:18px}
      svg{width:min(100%,310px);height:auto;touch-action:manipulation}
      path{stroke:var(--card-background-color,#fff);stroke-width:2;cursor:pointer;transition:opacity .1s}
      path:focus{outline:none;stroke:var(--primary-color,#03a9f4);stroke-width:4}
      path[aria-disabled="true"]{cursor:wait}
      .panel{min-width:180px;flex:1;max-width:300px}
      label{display:flex;justify-content:space-between;align-items:center;margin:14px 0;gap:12px}
      input[type=color]{width:72px;height:42px;border:0;background:transparent;cursor:pointer}
      input[type=range]{width:100%}
      .status{font-size:.85rem;min-height:2.5em}
      .hint{font-size:.78rem}
      select{padding:7px;border-radius:7px;background:var(--card-background-color);color:var(--primary-text-color)}
      button{padding:9px 12px;border-radius:9px;border:1px solid var(--divider-color,#aaa);background:var(--card-background-color);color:var(--primary-text-color);cursor:pointer}
      button:disabled{opacity:.5}
    </style>
    <ha-card>
      <h3></h3>
      <div class="layout">
        <svg viewBox="0 0 240 240" role="group" aria-label="12 segmentów Halo">
          ${this.colors.map((entry,i)=>`<path d="${this.path(i)}" data-index="${i}" tabindex="0" role="button" aria-label="Pomaluj segment ${i+1}" aria-disabled="${this.busy}" fill="${this.displayOverride?this.displayOverride.color:(entry?entry.color:"#777777")}" opacity="${this.displayOverride?Math.max(.15,this.displayOverride.brightness/100):(entry?Math.max(.15,entry.brightness/100):.35)}" stroke-width="${i===this.selected?4:2}"><title>Segment ${i+1}${entry?" — kolor ustawiony w tej karcie":" — stan nieznany"}</title></path>`).join("")}
          <text x="120" y="114" text-anchor="middle" fill="var(--primary-text-color)" font-size="15">HALO</text>
          <text x="120" y="134" text-anchor="middle" fill="var(--secondary-text-color)" font-size="12">12 segmentów</text>
        </svg>
        <div class="panel">
          <p><strong>Sterowanie Halo</strong> <small style="opacity:.7">v0.8.0</small></p>
          <p><button id="powerOn">Włącz</button> <button id="powerOff">Wyłącz</button></p>
          <label>Tryb <select id="mode"><option value="colour">Kolor</option><option value="scene">Sceny</option><option value="music">Muzyka</option></select></label>
          <label>Jednolity kolor <input id="solidColor" type="color"></label>
          <p><button id="solidApply">Ustaw cały pierścień</button> <button id="restoreDraft">Przywróć projekt w edytorze</button></p>
          <hr><p><strong>Fabryczne efekty Tuya (44)</strong></p>
          <label>Efekt <select id="effectSelect">${LSCHaloCard.effects.map((name,i)=>`<option value="${i}">${i+1}. ${name}</option>`).join("")}</select></label>
          <p><button id="applyEffect">Uruchom efekt</button></p><p class="hint">Eksperymentalne mapowanie 1:1: kolejność nazw Tuya odpowiada kolejności przechwyconych DP56. Podgląd pierścienia nie odwzorowuje animacji.</p>
          <hr><p><strong>Kombinacje statyczne Tuya (22)</strong></p>
          <label>Kombinacja <select id="combinationSelect">${Array.from({length:22},(_,i)=>`<option value="${i}">Kombinacja ${String(i+1).padStart(2,"0")}</option>`).join("")}</select></label>
          <p><button id="applyCombination">Ustaw kombinację</button></p>
          <p class="hint">Oryginalne dane DP61. Podgląd 12 segmentów nie odzwierciedla automatycznie kombinacji.</p>
          <hr><p><strong>Malowanie segmentów</strong></p>
          <p>Wybrany segment: <strong>${this.selected+1}</strong></p>
          <label>Kolor <input id="color" type="color" value="${this.paint}"></label>
          <label>Jasność: <output id="brightnessLabel">${this.brightness}%</output></label>
          <input id="brightness" type="range" min="0" max="100" value="${this.brightness}">
          <p><button id="paint" ${this.busy?"disabled":""}>Pomaluj wybrany segment</button></p>
          <hr><p><strong>Zapisane projekty</strong></p>
          <label>Nazwa <input id="presetName" type="text" maxlength="60"></label>
          <p><button id="savePreset">Zapisz projekt</button></p>
          <label>Projekt <select id="presetSelect"><option value="">Wybierz…</option>${Object.keys(this.presets).map((name,i)=>`<option value="${i}">${name.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;")}</option>`).join("")}</select></label>
          <p><button id="applyPreset">Przywróć na lampie</button> <button id="deletePreset">Usuń</button></p>
          <p class="status" aria-live="polite"></p>
          <p class="hint">Pierścień pokazuje roboczy stan edytora, nie odczyt fizycznego stanu lampy. Jednolity kolor aktualizuje wszystkie 12 segmentów w edytorze; poprzedni projekt można przywrócić lokalnie. Zmiany z innych aplikacji nie są synchronizowane.</p>
        </div>
      </div>
    </ha-card>`;
    root.querySelector("h3").textContent=this.config.title||"LSC Halo Controller";
    root.querySelector(".status").textContent=this.message;
    root.querySelector("#powerOn").disabled=this.busy;
    root.querySelector("#powerOff").disabled=this.busy;
    root.querySelector("#solidApply").disabled=this.busy;
    root.querySelector("#mode").disabled=this.busy;
    root.querySelector("#mode").value=this.mode;
    root.querySelector("#solidColor").value=this.solid;
    root.querySelector("#powerOn").addEventListener("click",()=>this.command("set_power",{"on":true}));
    root.querySelector("#powerOff").addEventListener("click",()=>this.command("set_power",{"on":false}));
    root.querySelector("#mode").addEventListener("change",e=>{
      const mode=e.target.value;
      this.command("set_mode",{mode},()=>{this.mode=mode;});
    });
    root.querySelector("#solidColor").addEventListener("input",e=>{this.solid=e.target.value;});
    root.querySelector("#solidApply").addEventListener("click",()=>{
      const hsv=this.hsv(this.solid);
      this.command("set_color",{...hsv,brightness:Math.round(this.brightness*10)},()=>{
        this.mode="colour";
        this.segmentDraft=this.colors.map(entry=>entry?{...entry}:null);
        this.colors=Array.from({length:12},()=>({color:this.solid,brightness:this.brightness}));
        this.displayOverride=null;
      });
    });
    root.querySelector("#restoreDraft").disabled=this.busy||!this.segmentDraft;
    root.querySelector("#restoreDraft").addEventListener("click",()=>{
      if(!this.segmentDraft)return;
      this.colors=this.segmentDraft.map(entry=>entry?{...entry}:null);
      this.segmentDraft=null;
      this.displayOverride=null;
      this.message="Przywrócono projekt w edytorze. Nie wysłano go do lampy.";
      this.render();
    });
    root.querySelector("#effectSelect").value=String(this.selectedEffect);
    root.querySelector("#applyEffect").disabled=this.busy;
    root.querySelector("#applyEffect").addEventListener("click",()=>this.command("set_dynamic_effect",{effect:this.selectedEffect+1},()=>{this.mode="scene";}));
    root.querySelector("#effectSelect").addEventListener("change",e=>{this.selectedEffect=Number(e.target.value);});
    root.querySelector("#combinationSelect").value=String(this.selectedCombination);
    root.querySelector("#combinationSelect").addEventListener("change",e=>{this.selectedCombination=Number(e.target.value);});
    root.querySelector("#applyCombination").disabled=this.busy;
    root.querySelector("#applyCombination").addEventListener("click",()=>this.command("set_static_combination",{combination:this.selectedCombination+1},()=>{this.mode="colour";this.displayOverride=null;}));
    root.querySelector("#presetName").value=this.presetName;
    root.querySelector("#presetName").addEventListener("input",e=>{this.presetName=e.target.value;});
    const names=Object.keys(this.presets);
    root.querySelector("#presetSelect").value=this.chosenPreset?String(names.indexOf(this.chosenPreset)):"";
    root.querySelector("#presetSelect").addEventListener("change",e=>{this.chosenPreset=e.target.value===""?"":(names[Number(e.target.value)]||"");});
    for(const id of ["savePreset","applyPreset","deletePreset"])root.querySelector("#"+id).disabled=this.busy;
    root.querySelector("#savePreset").addEventListener("click",()=>this.savePreset());
    root.querySelector("#applyPreset").addEventListener("click",()=>this.applyPreset());
    root.querySelector("#deletePreset").addEventListener("click",()=>this.deletePreset());
    root.querySelector("#color").addEventListener("input",e=>{this.paint=e.target.value;});
    root.querySelector("#brightness").addEventListener("input",e=>{this.brightness=Number(e.target.value);root.querySelector("#brightnessLabel").textContent=this.brightness+"%";});
    root.querySelector("#paint").addEventListener("click",()=>this.paintSegment(this.selected));
    root.querySelectorAll("path").forEach(path=>{
      const i=Number(path.dataset.index);
      path.addEventListener("click",()=>this.paintSegment(i));
      path.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();this.paintSegment(i);}});
    });
  }
}
LSCHaloCard.effects=["Islandzki niebieski","Ekspres Lodowcowy","Morze chmur","Fajerwerki na morzu","Chatka w śniegu","Noc świetlików","Northland","Trawa","Zorza polarna","Późna jesień","Meteor snów","Wczesna wiosna","Wiosenna wycieczka","Nocna obsługa","Dzwonek wietrzny","Światła miasta","Kolorowe kulki","Letni pociąg","Wigilia","Morze Snów","Gra","Wakacje","Praca","Impreza","Trend","Sport","Medytacja","Randki","Boże Narodzenie","Walentynki","Halloween","Dzień Dziękczynienia","Dzień Lasu","Dzień Matki","Dzień Ojca","Dzień Piłki Nożnej","Letnia idylla","Marzenie o morzu","Kochaj i śnij","Wiosenne wędkowanie","Neonowy świat","Kraina snów","Letni wiatr","Podróż po planetach"];
if(!customElements.get("lsc-halo-card")) customElements.define("lsc-halo-card",LSCHaloCard);
window.customCards=window.customCards||[];
window.customCards.push({type:"lsc-halo-card",name:"LSC Halo Controller",description:"Experimental 12-segment Halo painter"});
