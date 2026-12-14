import {DateTime} from 'luxon';
const DETAILS='https://jtrack.in/mybus/live_tracking_api.php';
const VEHICLE='https://jtrack.in/jtrack_customer_app/vehicle_list.php';
export const INTERVAL=5000;
export function parseApiTime(value,zone='Asia/Kolkata'){
 if(!value)return null;const str=String(value).trim();let dt=DateTime.fromISO(str.replace(' ','T'),{zone});
 if(!dt.isValid)for(const fmt of ['dd-MM-yyyy HH:mm:ss','dd-MM-yyyy HH:mm','dd/MM/yyyy HH:mm:ss','dd/MM/yyyy HH:mm']){dt=DateTime.fromFormat(str,fmt,{zone});if(dt.isValid)break;}
 return dt.isValid?dt.toMillis():null;
}
async function jsonRequest(endpoint,params,signal){
 const url=new URL(endpoint);url.search=new URLSearchParams(params).toString();
 let r;try{r=await fetch(url,{signal,cache:'no-store',credentials:'omit'});}catch(e){if(e.name==='AbortError')throw e;throw new Error('Cannot reach JTrack. Check your connection or browser CORS settings.');}
 if(!r.ok)throw new Error(`JTrack returned HTTP ${r.status}.`);
 try{return await r.json();}catch{throw new Error('JTrack returned an invalid response.');}
}
export class Tracker {
 constructor(config,{snapshot,error,expired}){this.config=config;this.handlers={snapshot,error,expired};this.stopped=false;this.timer=null;this.abort=null;this.interval=INTERVAL;}
 start(){if(!this.started&&!this.stopped){this.started=true;this.poll();}}
 stop(){this.stopped=true;clearTimeout(this.timer);this.abort?.abort();}
 async poll(){if(this.stopped)return;const controller=new AbortController();this.abort=controller;const timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const c=this.config;
  const tracking=await jsonRequest(DETAILS,{api_key:c.apiKey,user_id:c.userId,vehicle_number:c.vehicleId,map_api:c.mapApi,request_for:'1'},controller.signal);
  if(Number(tracking?.status)!==1)throw new Error('Tracking details unavailable or request rejected.');
  if(!Array.isArray(tracking.data)||!tracking.data[0])throw new Error('Tracking details are empty.');
  const info=tracking.data[0];const expiresAt=parseApiTime(info.allowed_tracking_till);
  if(Number(info.tracking_status)===0||(expiresAt!==null&&expiresAt<=Date.now())){this.handlers.expired();this.stop();return;}
  if(Number(info.tracking_status)!==1)throw new Error('Tracking status is unknown.');
  const result=await jsonRequest(VEHICLE,{api_key:c.apiKey,user_id:c.userId,vehicle_id:c.vehicleId},controller.signal);
  if(result.status!=null&&Number(result.status)!==1)throw new Error('Vehicle location request rejected.');
  if(!Array.isArray(result.data)||!result.data[0])throw new Error('No vehicle location received.');
  if(expiresAt!==null&&expiresAt<=Date.now()){this.handlers.expired();this.stop();return;}
  if(!this.stopped)this.handlers.snapshot({tracking:info,vehicle:result.data[0],expiresAt});
 }catch(e){if(!this.stopped)this.handlers.error(e.name==='AbortError'?'JTrack request timed out.':e.message||'Tracking connection failed.');}
 finally{clearTimeout(timeout);this.abort=null;if(!this.stopped)this.timer=setTimeout(()=>this.poll(),this.interval);}
 }
}
