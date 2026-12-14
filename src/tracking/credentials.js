// Remove credentials that may have been saved by the previous form-based version.
export function clearLegacySessionCredentials(){try{sessionStorage.removeItem('wayline.credentials.v1');}catch{}}
// Partition local history by account and vehicle, without storing the API key there.
export async function historyKey(config){const bytes=new TextEncoder().encode(config.userId+'\0'+config.vehicleId);const hash=await crypto.subtle.digest('SHA-256',bytes);return 'wayline.history.v1.'+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');}
