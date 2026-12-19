// Generado para la v466. Pantallas guardadas en el teléfono para abrir sin señal.
// v342: con señal débil la app ya no espera a la red para abrir: a los 3 s usa lo guardado (y lo nuevo queda listo para la próxima vez).
// v344: al instalar una versión nueva y al pedir las pantallas se salta la copia del navegador (antes podía guardar la versión anterior hasta 10 min).
// Las letras de Google se guardan también, para que sin señal la app se vea igual.
const CACHE = 'aguamiel-v466', BASE = ['./', 'index.html', 'manifest.webmanifest', 'icono-192.png', 'icono-512.png'];
const FUENTES = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
const VERSION_AGUAMIEL = /^aguamiel-v\d+$/;
const RAIZ = new URL(self.registration.scope).pathname;
self.addEventListener('install', e=>{ e.waitUntil(caches.open(CACHE).then(c=>c.addAll(BASE.map(u=>new Request(u, { cache:'reload' })))).then(()=>self.skipWaiting())); });
// Cache Storage es común a todas las aplicaciones del dominio, incluso con ámbitos distintos.
self.addEventListener('activate', e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE && VERSION_AGUAMIEL.test(k)).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
function recuperar(clave, nav){
  return caches.open(CACHE).then(async c=>{
    const r = await c.match(clave, {ignoreSearch:nav});
    return r || (nav ? c.match('index.html') : null);
  }).catch(()=>null);
}
function conservar(clave, r){
  if(!r || (!r.ok && r.type!=='opaque') || r.status===206) return;
  const copia = r.clone();
  return caches.open(CACHE).then(c=>c.put(clave,copia));
}
self.addEventListener('fetch', e=>{
  if(e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if(FUENTES.test(e.request.url)){
    const fuente = recuperar(e.request, false).then(async anterior=>{
      if(anterior) return {respuesta:anterior};
      const respuesta = await fetch(e.request);
      return {respuesta, escritura:conservar(e.request,respuesta)};
    });
    e.respondWith(fuente.then(x=>x.respuesta));
    e.waitUntil(fuente.then(x=>x.escritura).catch(()=>{}));
    return;
  }
  if(u.origin !== self.location.origin || !u.pathname.startsWith(RAIZ)) return;
  const nav = e.request.mode === 'navigate';
  // El enlace de clientes necesita la oferta vigente. No recuperar de una caché
  // anterior el salto a Google ni sustituirlo por el acceso privado sin conexión.
  if(nav && ['reservar','reservar/','reservar/index.html'].some(p=>u.pathname===RAIZ+p)){
    e.respondWith(fetch(e.request,{cache:'no-store'}));
    return;
  }
  // La URL y sus parámetros siguen llegando al navegador y a la red. Solo se normaliza la clave de la pantalla de entrada.
  const entrada = nav && (u.pathname===RAIZ || u.pathname===RAIZ+'index.html');
  const clave = entrada ? u.origin+u.pathname : e.request;
  const red = fetch(nav ? new Request(e.request.url, { cache:'no-cache', credentials:'same-origin' }) : e.request);
  // Incluso si ya se respondió desde la copia local, dejar terminar la actualización en segundo plano.
  e.waitUntil(red.then(r=>conservar(clave,r)).catch(()=>{}));
  e.respondWith(new Promise(listo=>{
    let hecho = false;
    const dar = r=>{ if(!hecho && r){ hecho = true; listo(r); return true; } return false; };
    const guardado = ()=>recuperar(clave, nav);
    const t = setTimeout(()=>{ guardado().then(dar); }, 3000);
    red.then(r=>{ clearTimeout(t); dar(r); })
      .catch(()=>{ clearTimeout(t); guardado().then(r=>{ if(!dar(r)) dar(Response.error()); }); });
  }));
});

// 🔔 v368: avisos al teléfono. El aviso llega vacío; aquí se le pregunta al servidor qué dice (con la dirección secreta de este teléfono)
// y se muestra con el numerito en el ícono. Si no hay señal o el servidor tarda, sale un aviso general para no perderlo.
const API = 'https://script.google.com/macros/s/AKfycbyvzuGSC4rECcef_3-kZkhHm3rZdtuBx52qr-ZfBZwtpoJP1WwJOdFbfKpyV3_gULNB/exec';
const ICONO = 'icono-192.png';
self.addEventListener('push', e=>{
  e.waitUntil((async ()=>{
    let d = null;
    try{
      const sub = await self.registration.pushManager.getSubscription();
      const ctl = new AbortController(); setTimeout(()=>ctl.abort(), 20000);
      const r = await fetch(API, { method:'POST', body:JSON.stringify({ fn:'pushPendiente', args:[sub ? sub.endpoint : ''] }), signal:ctl.signal });
      const j = await r.json(); if(j && j.ok) d = j.r;
    }catch(err){}
    const n = d ? Number(d.n) || 0 : 0;
    try{ if(self.navigator.setAppBadge){ if(n > 0) await self.navigator.setAppBadge(n); else if(d) await self.navigator.clearAppBadge(); } }catch(err){}
    const nuevos = d && Array.isArray(d.nuevos) ? d.nuevos : [];
    if(!nuevos.length){
      return self.registration.showNotification('Aguamiel', { body:n > 1 ? 'Tienes ' + n + ' avisos sin ver.' : 'Tienes un aviso nuevo.', icon:ICONO, badge:ICONO, tag:'ag-resumen', data:{ tipo:'' } });
    }
    for(const a of nuevos.slice().reverse()){
      await self.registration.showNotification(a.titulo || 'Aguamiel', { body:a.cuerpo || '', icon:ICONO, badge:ICONO, tag:'ag-' + a.id, data:{ tipo:a.tipo || '' } });
    }
  })());
});
self.addEventListener('notificationclick', e=>{
  e.notification.close();
  const tipo = (e.notification.data && e.notification.data.tipo) || '';
  e.waitUntil((async ()=>{
    const ventanas = await self.clients.matchAll({ type:'window', includeUncontrolled:true });
    for(const c of ventanas){ if(c.url.indexOf(self.registration.scope) === 0 && 'focus' in c){ await c.focus(); c.postMessage({ agAviso:tipo || 'abrir' }); return; } }
    return self.clients.openWindow('./' + (tipo ? '#aviso=' + tipo : ''));
  })());
});
