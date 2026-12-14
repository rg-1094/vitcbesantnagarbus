// Intervals are observations by this browser, not inferred exact state transitions.
const HISTORICAL=new Set(['Idle','Parking','Offline']);
export class HistoryStore {
 constructor(key,{storage=localStorage,onError=()=>{}}={}){this.key=key;this.storage=storage;this.onError=onError;this.records=[];this.active=null;try{const saved=JSON.parse(storage.getItem(key)||'null');if(saved?.version===1&&Array.isArray(saved.records)){this.records=saved.records.filter(x=>HISTORICAL.has(x.state)&&Number.isFinite(x.start)&&Number.isFinite(x.end)&&x.end>=x.start);this.active=saved.active&&HISTORICAL.has(saved.active.state)?saved.active:null;if(this.active)this.active.uncertain=true;}}catch{this.onError('History storage is unavailable or invalid.');}}
 save(){try{this.storage.setItem(this.key,JSON.stringify({version:1,records:this.records,active:this.active}));}catch{this.onError('Unable to save state history in this browser.');}}
 gap(){if(this.active&&!this.active.uncertain){this.active.uncertain=true;this.save();}}
 observe(state,position,at=Date.now()){
  if(!state)return null;let completed=null;
  if(this.active&&state!==this.active.state){completed={...this.active,end:at,duration:at-this.active.start,id:globalThis.crypto?.randomUUID?.()||`${at}-${Math.random().toString(36).slice(2)}`};this.records.push(completed);this.active=null;}
  if(HISTORICAL.has(state)){
   if(!this.active)this.active={state,start:at,lastConfirmed:at,position:position?{...position}:null,uncertain:false};
   else {this.active.lastConfirmed=at;if(!this.active.position&&position)this.active.position={...position};}
  }
  this.save();return completed;
 }
}
export function formatDuration(ms){let s=Math.max(0,Math.floor(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;}
