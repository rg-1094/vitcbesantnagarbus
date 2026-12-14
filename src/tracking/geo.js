export function number(value){return value==null||String(value).trim()===''?NaN:Number(value);}
export function validPosition(lat,lng){return Number.isFinite(lat)&&Number.isFinite(lng)&&lat>=-85&&lat<=85&&lng>=-180&&lng<=180&&!(lat===0&&lng===0);}
export function distance(a,b){let r=Math.PI/180,p1=a.lat*r,p2=b.lat*r,dp=(b.lat-a.lat)*r,dl=(b.lng-a.lng)*r;return 2*6371000*Math.asin(Math.min(1,Math.sqrt(Math.sin(dp/2)**2+Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2)));}
export function bearing(a,b){let r=Math.PI/180,p1=a.lat*r,p2=b.lat*r,dl=(b.lng-a.lng)*r;return (Math.atan2(Math.sin(dl)*Math.cos(p2),Math.cos(p1)*Math.sin(p2)-Math.sin(p1)*Math.cos(p2)*Math.cos(dl))/r+360)%360;}
export function shortest(a,b){return ((b-a+540)%360)-180;}
export const STATE_COLORS=Object.freeze({Idle:'#2675e8',Moving:'#20a95b',Parking:'#e8c124',Offline:'#000000'});
export function normalizeState(value){const s=String(value||'').trim().toLowerCase();return ({idle:'Idle',moving:'Moving',parking:'Parking',offline:'Offline'})[s]||null;}
