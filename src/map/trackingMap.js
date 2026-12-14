import {GOOGLE_MAPS_KEY} from './googleConfig.js';
import {STATE_COLORS,bearing,distance,shortest} from '../tracking/geo.js';
import {formatDuration} from '../tracking/history.js';
const fmt=n=>new Date(n).toLocaleString();
const el=(tag,cls,text)=>{let n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
export function historyPopup(record){const box=el('div','popup');const heading=el('strong','popup-heading');heading.append(el('i','key '+record.state.toLowerCase()),document.createTextNode(`${record.state} interval`));box.append(heading);for(const t of [`First observed: ${fmt(record.start)}`,`Change observed: ${fmt(record.end)}`,`Elapsed between observations: ${formatDuration(record.duration)}`,record.position?`Location: ${record.position.lat.toFixed(5)}, ${record.position.lng.toFixed(5)}`:'Location unavailable'])box.append(el('p','',t));box.append(el('em','',record.uncertain?'Observation interval includes a connection or page gap; actual transition times and duration are unknown.':'Times are first observations, not exact state transition times.'));return box;}
function loadGoogle(onAuthError){
 return new Promise((resolve,reject)=>{
  if(window.google?.maps?.Map){resolve(window.google.maps);return;}
  if(!GOOGLE_MAPS_KEY){reject(new Error('Google Maps browser key is missing.'));return;}
  let settled=false;
  window.gm_authFailure=()=>{onAuthError('Google Maps authorization failed. Check Maps JavaScript API, billing, and allowed website origins for your key.');if(!settled){settled=true;reject(new Error('Google Maps authorization failed.'));}};
  window.__waylineGoogleReady=()=>{if(!settled){settled=true;resolve(window.google.maps);}};
  const script=document.createElement('script');const params=new URLSearchParams({key:GOOGLE_MAPS_KEY,loading:'async',callback:'__waylineGoogleReady',v:'weekly'});script.src='https://maps.googleapis.com/maps/api/js?'+params;script.async=true;script.onerror=()=>{if(!settled){settled=true;reject(new Error('Google Maps could not load. Check your connection and browser key.'));}};document.head.appendChild(script);
 });
}
export class TrackingMap {
 constructor({error}){
  this.error=error;this.follow=true;this.points=[];this.historical=new Map();this.groups=new Map();this.pendingHistory=new Map();this.position=null;this.heading=0;this.targetHeading=0;this.headingAnchor=null;this.first=true;this.state=null;this.ready=false;
  this.loading=loadGoogle(error).then(g=>this.init(g)).catch(e=>error(e.message));
 }
 init(g){
  this.google=g;this.map=new g.Map(document.getElementById('map'),{center:{lat:15,lng:0},zoom:2,mapTypeId:'roadmap',disableDefaultUI:true,gestureHandling:'greedy',clickableIcons:false,backgroundColor:'#e7ede6'});
  this.trailOutline=new g.Polyline({map:this.map,path:[],strokeColor:'#ffffff',strokeOpacity:.9,strokeWeight:6,zIndex:1});this.trail=new g.Polyline({map:this.map,path:[],strokeColor:STATE_COLORS.Moving,strokeOpacity:1,strokeWeight:4,zIndex:2});
  this.map.addListener('dragstart',()=>{this.dragging=true;});this.map.addListener('dragend',()=>{this.dragging=false;this.followCurrent();});this.map.addListener('heading_changed',()=>this.updateRotation());
  const mapElement=this.map.getDiv();for(const name of ['wheel','touchstart','dblclick'])mapElement.addEventListener(name,()=>this.holdFollowForZoom(),{passive:true});this.map.addListener('zoom_changed',()=>{if(this.zoomHoldUntil&&performance.now()<this.zoomHoldUntil)this.holdFollowForZoom();});
  const self=this;
  this.Overlay=class extends g.OverlayView {
   constructor(node,position,offset=[0,0]){super();this.node=node;this.position=position;this.offset=offset;this.setMap(self.map);}
   onAdd(){this.node.style.position='absolute';this.getPanes().overlayMouseTarget.appendChild(this.node);}
   draw(){const projection=this.getProjection();if(!projection)return;const pt=projection.fromLatLngToDivPixel(new g.LatLng(this.position.lat,this.position.lng));if(pt){this.node.style.left=`${pt.x+this.offset[0]}px`;this.node.style.top=`${pt.y+this.offset[1]}px`;this.node.style.transform='translate(-50%, -50%)';}}
   onRemove(){this.node.remove();}
   setPosition(p){this.position={...p};this.draw();}
  };
  this.ready=true;this.refreshTrail();if(this.position){this.createBus();this.marker.setPosition(this.position);this.setStatus(this.state);if(this.follow){this.map.setCenter(this.position);if(!this.userZoomed)this.map.setZoom(16);}if(this.pendingWatch!==undefined)this.setWatch(this.pendingWatch);}for(const record of this.pendingHistory.values())this.addHistory(record);this.pendingHistory.clear();
 }
 refreshTrail(){if(this.trail){const path=this.points.map(([lng,lat])=>({lat,lng}));this.trail.setPath(path);this.trailOutline.setPath(path);}}
 addPoint(p){const last=this.points.at(-1);if(!last||last[0]!==p.lng||last[1]!==p.lat){this.points.push([p.lng,p.lat]);this.refreshTrail();}}
 setFollow(on){this.follow=on;if(on)this.followCurrent(true);}
 followCurrent(force=false){if(this.map&&this.follow&&this.position&&!this.dragging&&(force||performance.now()>=(this.zoomHoldUntil||0))){const center=this.map.getCenter();if(!center||force||Math.abs(center.lat()-this.position.lat)>1e-8||Math.abs(center.lng()-this.position.lng)>1e-8)this.map.setCenter(this.position);}}
 holdFollowForZoom(){this.userZoomed=true;this.zoomHoldUntil=performance.now()+500;clearTimeout(this.zoomTimer);this.zoomTimer=setTimeout(()=>this.followCurrent(),510);}
 zoomIn(){if(this.map){this.holdFollowForZoom();this.map.setZoom((this.map.getZoom()??2)+1);}}
 zoomOut(){if(this.map){this.holdFollowForZoom();this.map.setZoom((this.map.getZoom()??2)-1);}}
 createBus(){const node=el('div','live-marker');node.setAttribute('aria-label','Live bus position');
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 50 50');svg.setAttribute('class','bus-arrow');svg.setAttribute('aria-hidden','true');
 svg.innerHTML='<path d="M25 1 31 8H19Z" fill="#fff" stroke="#204c36" stroke-width="1"/><rect x="12" y="7" width="26" height="40" rx="7" fill="white"/><rect class="bus-body" x="14" y="9" width="22" height="36" rx="5" fill="#87998d"/><path d="M17 15Q25 12 33 15v7H17z" fill="#dcebf0"/><rect x="17" y="25" width="16" height="11" rx="2" fill="#dcebf0"/><path d="M17 39h16" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M11 18v6M39 18v6M11 34v5M39 34v5" stroke="#25362c" stroke-width="2" stroke-linecap="round"/>';
 node.append(svg);const state=el('span','bus-marker-status');node.append(state);const watch=el('span','idle-watch');watch.hidden=true;node.append(watch);this.node=node;this.svg=svg;this.watch=watch;this.marker=new this.Overlay(node,this.position);this.updateRotation();}
 setStatus(state){this.state=state;if(!this.node)return;this.node.className='live-marker '+(state||'unknown').toLowerCase();this.node.style.setProperty('--status',STATE_COLORS[state]||'#87998d');this.svg.querySelector('.bus-body').setAttribute('fill',STATE_COLORS[state]||'#87998d');this.node.setAttribute('aria-label',`Bus ${state||'status unknown'}`);}
 setWatch(text){this.pendingWatch=text;if(!this.watch)return;this.watch.hidden=!text;this.watch.textContent=text||'';}
 updateRotation(){if(this.svg)this.svg.style.transform=`rotate(${this.heading-(this.map?.getHeading()||0)}deg)`;}
 setPosition(p,state){this.addPoint(p);
  if(!this.position){this.position={...p};this.headingAnchor={...p};this.state=state;if(this.ready){this.createBus();this.setStatus(state);if(this.follow){this.map.setCenter(p);if(!this.userZoomed)this.map.setZoom(16);}}return;}
  this.setStatus(state);if(state==='Moving'&&this.headingAnchor&&distance(this.headingAnchor,p)>=8){this.targetHeading=bearing(this.headingAnchor,p);this.headingAnchor={...p};}else if(state!=='Moving')this.headingAnchor={...p};
  this.start={...this.position};this.target={...p};this.startHeading=this.heading;this.animStart=performance.now();this.animDuration=4200;if(this.frame==null)this.frame=requestAnimationFrame(t=>this.tick(t));
 }
 tick(now){this.frame=null;if(!this.start||!this.target)return;let t=Math.min(1,Math.max(0,(now-this.animStart)/this.animDuration));let v=t*t*(3-2*t);let dl=((this.target.lng-this.start.lng+540)%360)-180;this.position={lat:this.start.lat+(this.target.lat-this.start.lat)*v,lng:((this.start.lng+dl*v+540)%360)-180};this.heading=(this.startHeading+shortest(this.startHeading,this.targetHeading)*v+360)%360;this.marker?.setPosition(this.position);this.updateRotation();this.followCurrent();if(t<1)this.frame=requestAnimationFrame(x=>this.tick(x));}
 addHistory(record){if(!this.ready){this.pendingHistory.set(record.id,record);return;}if(this.historical.has(record.id)||!record.position)return;const p=record.position,key=`${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;const i=this.groups.get(key)||0;this.groups.set(key,i+1);let ring=Math.ceil(Math.sqrt(i)),angle=i*2.39996;const offset=i?[Math.round(Math.cos(angle)*ring*10),Math.round(Math.sin(angle)*ring*10)]:[0,0];
  const node=el('button','history-marker '+record.state.toLowerCase(),record.state==='Idle'?'I':record.state==='Parking'?'P':'O');node.type='button';node.style.setProperty('--status',STATE_COLORS[record.state]);node.setAttribute('aria-label',`${record.state} history, ${fmt(record.start)}`);
  const popup=new this.google.InfoWindow({content:historyPopup(record),position:p,disableAutoPan:true});const marker=new this.Overlay(node,p,offset);let pinned=false;
  const open=()=>popup.open({map:this.map,shouldFocus:false});const close=()=>popup.close();node.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')open();});node.addEventListener('pointerleave',()=>{if(!pinned&&!node.matches(':focus'))close();});node.addEventListener('focus',open);node.addEventListener('blur',()=>{if(!pinned)close();});node.addEventListener('click',()=>{pinned=!pinned;if(pinned)open();else close();});popup.addListener('closeclick',()=>{pinned=false;});
  this.historical.set(record.id,{marker,popup});
 }
 showHistory(record){if(!record.position||!this.map)return;this.map.panTo(record.position);if(this.map.getZoom()<15)this.map.setZoom(15);this.historical.get(record.id)?.popup.open({map:this.map,shouldFocus:false});}
 clear(){if(this.frame!=null)cancelAnimationFrame(this.frame);this.frame=null;this.marker?.setMap(null);this.marker=null;this.node=null;this.svg=null;this.position=null;this.heading=0;this.targetHeading=0;this.headingAnchor=null;this.points=[];this.start=null;this.target=null;this.first=true;this.pendingHistory.clear();this.refreshTrail();for(const {marker,popup} of this.historical.values()){popup.close();marker.setMap(null);}this.historical.clear();this.groups.clear();}
}
