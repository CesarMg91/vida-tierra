/**
 * PWA de lectura sin conexión: decisiones puras y generador del service worker.
 *
 * Diseño (adaptado de la Guía del Carnaval, que ya corre en producción):
 * - El service worker lo sirve `app/sw.js/route.ts` como respuesta estática; su
 *   versión es el SHA del commit de Vercel, así cada despliegue estrena caché y
 *   al activarse borra los de versiones anteriores.
 * - A diferencia de la Guía (pocas páginas, se precargan todas), aquí hay ~450
 *   páginas y registros enormes (SOURCES, CLAIMS, TIMELINE): al instalar sólo se
 *   guarda lo indispensable (portada, página sin conexión, íconos y sus
 *   estáticos) y el resto se guarda conforme se lee, con tope.
 * - Las funciones de este archivo son autocontenidas (sin referencias a nada
 *   fuera de su cuerpo) porque `construirServiceWorker` las incrusta con
 *   `Function.prototype.toString`: así lo que se prueba es exactamente lo que
 *   corre en el navegador.
 */

export type Estrategia = "network-first" | "cache-first" | "swr" | "bypass";

export const PREFIJO_CACHE = "vt-";
/** Páginas HTML leídas que se conservan (las más recientes). Un documento pesa de decenas de KB a unos pocos MB. */
export const MAX_PAGINAS = 60;
/** Imágenes de /assets e imágenes optimizadas que se conservan (las más recientes). */
export const MAX_ASSETS = 80;
/** No se guarda ninguna respuesta que declare más de esto (evita videos y láminas enormes). */
export const MAX_BYTES_RECURSO = 3_000_000;
/** Con red lenta se prefiere la copia guardada tras esta espera (si no hay copia, se sigue esperando a la red). */
export const ESPERA_RED_MS = 4000;
export const PAGINA_SIN_CONEXION = "/sin-conexion";
export const PAGINAS_PRECARGA = ["/", PAGINA_SIN_CONEXION];
export const ICONOS_PRECARGA = ["/brand/icon-192.png", "/brand/icon-512.png", "/brand/icon-maskable-512.png"];

export type EntradaEstrategia = {
  url: string;
  method: string;
  /** Origen del service worker (`self.location.origin`). */
  origin: string;
  /** `request.mode` ("navigate" para documentos). */
  mode?: string;
  /** Petición de datos de React (RSC) de la navegación del cliente de Next. */
  rsc?: boolean;
  /** Petición con cabecera Range (audio/video): no se puede guardar. */
  range?: boolean;
};

/** Qué hacer con una petición. Autocontenida. */
export function decidirEstrategia(entrada: EntradaEstrategia): Estrategia {
  if (entrada.method !== "GET") return "bypass";
  let url: URL;
  try {
    url = new URL(entrada.url);
  } catch {
    return "bypass";
  }
  if (url.origin !== entrada.origin) return "bypass";
  const ruta = url.pathname;
  if (ruta === "/sw.js") return "bypass";
  if (ruta === "/api" || ruta.indexOf("/api/") === 0) return "bypass";
  if (ruta === "/_vercel" || ruta.indexOf("/_vercel/") === 0) return "bypass";
  if (entrada.rsc || url.searchParams.has("_rsc") || entrada.range) return "bypass";
  if (ruta.indexOf("/_next/static/") === 0) return "cache-first";
  if (ruta.indexOf("/_next/image") === 0) return "cache-first";
  if (ruta.indexOf("/brand/") === 0 || ruta.indexOf("/assets/") === 0) return "cache-first";
  if (/\.(woff2?|ttf|otf)$/i.test(ruta)) return "cache-first";
  if (ruta.indexOf("/data/") === 0) return "swr";
  if (entrada.mode === "navigate") return "network-first";
  return "bypass";
}

/** ¿Va al caché acotado de imágenes (/assets, /_next/image)? Autocontenida. */
export function esAsset(ruta: string): boolean {
  return ruta.indexOf("/assets/") === 0 || ruta.indexOf("/_next/image") === 0;
}

export type EntradaGuardable = {
  ok: boolean;
  status: number;
  redirected: boolean;
  type: string;
  contentLength: string | null;
};

/** ¿Se puede guardar esta respuesta? Sólo 200 propias, sin redirección y de tamaño razonable. Autocontenida. */
export function puedeGuardarse(res: EntradaGuardable, maxBytes: number): boolean {
  if (!res.ok || res.status !== 200 || res.redirected || res.type !== "basic") return false;
  if (res.contentLength) {
    const bytes = Number(res.contentLength);
    if (bytes > maxBytes) return false;
  }
  return true;
}

/** Claves a borrar para quedar con las `max` más recientes (el caché lista de la más vieja a la más nueva). Autocontenida. */
export function sobrantes(claves: string[], max: number): string[] {
  const exceso = claves.length - max;
  return exceso > 0 ? claves.slice(0, exceso) : [];
}

/** Caché de esta app que ya no es de la versión actual. Autocontenida. */
export function cachesViejos(claves: string[], vigentes: string[], prefijo: string): string[] {
  return claves.filter((clave) => clave.indexOf(prefijo) === 0 && vigentes.indexOf(clave) === -1);
}

/** Rutas `/_next/static/...` que menciona un HTML (JS, CSS, fuentes), sin repetir. Autocontenida. */
export function extraerEstaticos(html: string): string[] {
  const hallados: string[] = [];
  const patron = /\/_next\/static\/[^"'\s\\)<>]+/g;
  let m: RegExpExecArray | null;
  while ((m = patron.exec(html)) !== null) {
    const ruta = m[0].replace(/&amp;/g, "&");
    if (hallados.indexOf(ruta) === -1) hallados.push(ruta);
  }
  return hallados;
}

/** Rutas absolutas (mismo origen) de los `url(...)` de un CSS, resueltas contra la ruta del propio CSS. Autocontenida. */
export function extraerUrlsCss(css: string, rutaCss: string, origen: string): string[] {
  const hallados: string[] = [];
  const patron = /url\(([^)]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = patron.exec(css)) !== null) {
    const bruta = m[1].replace(/["']/g, "").trim();
    if (!bruta || bruta.indexOf("data:") === 0) continue;
    try {
      const abs = new URL(bruta, origen + rutaCss);
      if (abs.origin === origen && hallados.indexOf(abs.pathname) === -1) hallados.push(abs.pathname);
    } catch {
      /* url ilegible: se ignora */
    }
  }
  return hallados;
}

export function nombresCache(version: string) {
  return {
    base: `${PREFIJO_CACHE}${version}-base`,
    paginas: `${PREFIJO_CACHE}${version}-paginas`,
    assets: `${PREFIJO_CACHE}${version}-assets`,
  };
}

/** Título legible de un HTML guardado (para la lista de la página sin conexión); null si no tiene. */
export function tituloDeHtml(html: string): string | null {
  const m = /<title[^>]*>([^<]*)<\/title>/i.exec(html);
  if (!m) return null;
  const titulo = m[1]
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .trim();
  return titulo || null;
}

/** Etiqueta de respaldo cuando no hay título: «01_cosmos/big-bang» -> «01 cosmos / big bang». */
export function etiquetaDeRuta(ruta: string): string {
  const limpia = ruta.replace(/^\/+|\/+$/g, "");
  if (!limpia) return "Portada";
  let decodificada = limpia;
  try {
    decodificada = decodeURIComponent(limpia);
  } catch {
    /* %-secuencia inválida: se deja tal cual */
  }
  return decodificada.replace(/[_-]+/g, " ").split("/").join(" / ");
}

/** Código del service worker de esta versión. */
export function construirServiceWorker(version: string): string {
  const nombres = nombresCache(version);
  return `/* ¿Cómo sabemos lo que sabemos? · service worker · ${version} */
"use strict";
const PREFIJO = ${JSON.stringify(PREFIJO_CACHE)};
const CACHES = ${JSON.stringify(nombres)};
const PAGINAS_PRECARGA = ${JSON.stringify(PAGINAS_PRECARGA)};
const ICONOS_PRECARGA = ${JSON.stringify(ICONOS_PRECARGA)};
const PAGINA_SIN_CONEXION = ${JSON.stringify(PAGINA_SIN_CONEXION)};
const MAX_PAGINAS = ${MAX_PAGINAS};
const MAX_ASSETS = ${MAX_ASSETS};
const MAX_BYTES_RECURSO = ${MAX_BYTES_RECURSO};
const ESPERA_RED_MS = ${ESPERA_RED_MS};

const decidirEstrategia = ${decidirEstrategia.toString()};
const esAsset = ${esAsset.toString()};
const puedeGuardarse = ${puedeGuardarse.toString()};
const sobrantes = ${sobrantes.toString()};
const cachesViejos = ${cachesViejos.toString()};
const extraerEstaticos = ${extraerEstaticos.toString()};
const extraerUrlsCss = ${extraerUrlsCss.toString()};

function guardable(res) {
  return puedeGuardarse(
    { ok: res.ok, status: res.status, redirected: res.redirected, type: res.type, contentLength: res.headers.get("content-length") },
    MAX_BYTES_RECURSO,
  );
}

function absoluta(ruta) {
  return new URL(ruta, self.location.origin).href;
}

async function podar(nombre, max) {
  const cache = await caches.open(nombre);
  const claves = (await cache.keys()).map((r) => r.url);
  await Promise.all(sobrantes(claves, max).map((u) => cache.delete(u)));
}

async function guardarEstatico(cache, ruta, pendientes) {
  try {
    if (await cache.match(absoluta(ruta))) return;
    const res = await fetch(ruta, { credentials: "same-origin" });
    if (!res.ok) return;
    if (ruta.slice(-4) === ".css") {
      const css = await res.clone().text();
      extraerUrlsCss(css, ruta, self.location.origin).forEach((u) => pendientes.add(u));
    }
    await cache.put(absoluta(ruta), res);
  } catch (e) {}
}

async function precargar() {
  const cache = await caches.open(CACHES.base);
  const pendientes = new Set(ICONOS_PRECARGA);
  for (const ruta of PAGINAS_PRECARGA) {
    // Sin estas dos páginas no hay modo sin conexión: si fallan, la instalación se reintenta.
    const res = await fetch(ruta, { cache: "reload", credentials: "same-origin" });
    if (!res.ok) throw new Error("precarga " + ruta + ": " + res.status);
    const html = await res.clone().text();
    await cache.put(absoluta(ruta), res);
    extraerEstaticos(html).forEach((u) => pendientes.add(u));
  }
  // Dos pasadas: la 1.ª descubre las fuentes que cita el CSS.
  for (let i = 0; i < 2; i++) {
    const lote = Array.from(pendientes);
    await Promise.all(lote.map((u) => guardarEstatico(cache, u, pendientes)));
  }
}

self.addEventListener("install", (e) => {
  e.waitUntil(precargar().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      const llaves = await caches.keys();
      const vigentes = [CACHES.base, CACHES.paginas, CACHES.assets];
      await Promise.all(cachesViejos(llaves, vigentes, PREFIJO).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

function conTiempoLimite(promesa, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("tiempo")), ms);
    promesa.then((r) => { clearTimeout(t); resolve(r); }, (err) => { clearTimeout(t); reject(err); });
  });
}

async function buscarPagina(ruta) {
  const href = absoluta(ruta);
  const paginas = await caches.open(CACHES.paginas);
  const leida = await paginas.match(href);
  if (leida) return leida;
  const base = await caches.open(CACHES.base);
  return base.match(href);
}

async function guardarPagina(url, res) {
  const cache = await caches.open(CACHES.paginas);
  const clave = url.origin + url.pathname;
  await cache.delete(clave);
  await cache.put(clave, res);
  await podar(CACHES.paginas, MAX_PAGINAS);
}

async function redPrimero(req, evento) {
  const url = new URL(req.url);
  const red = fetch(req);
  red.then(
    (res) => {
      try {
        if (guardable(res)) evento.waitUntil(guardarPagina(url, res.clone()).catch(() => {}));
      } catch (e) {}
    },
    () => {},
  );
  try {
    const res = await conTiempoLimite(red, ESPERA_RED_MS);
    if (res.status < 500) return res;
    // Servidor caído: mejor la copia guardada; sin copia, la respuesta real del servidor.
    return (await buscarPagina(url.pathname)) || res;
  } catch (e) {
    const copia = await buscarPagina(url.pathname);
    if (copia) return copia;
    try { return await red; } catch (e2) {}
    return (await buscarPagina(PAGINA_SIN_CONEXION)) || Response.error();
  }
}

async function cachePrimero(req, evento) {
  const url = new URL(req.url);
  const nombre = esAsset(url.pathname) ? CACHES.assets : CACHES.base;
  const cache = await caches.open(nombre);
  const copia = await cache.match(req.url);
  if (copia) return copia;
  const res = await fetch(req);
  if (guardable(res)) {
    evento.waitUntil(
      cache.put(req.url, res.clone()).then(() => (nombre === CACHES.assets ? podar(nombre, MAX_ASSETS) : undefined)).catch(() => {}),
    );
  }
  return res;
}

async function copiaYActualiza(req, evento) {
  const cache = await caches.open(CACHES.base);
  const copia = await cache.match(req.url);
  const red = fetch(req).then((res) => {
    if (guardable(res)) cache.put(req.url, res.clone()).catch(() => {});
    return res;
  });
  if (copia) {
    evento.waitUntil(red.catch(() => {}));
    return copia;
  }
  return red;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const estrategia = decidirEstrategia({
    url: req.url,
    method: req.method,
    origin: self.location.origin,
    mode: req.mode,
    rsc: req.headers.has("RSC") || req.headers.has("Next-Router-State-Tree"),
    range: req.headers.has("Range"),
  });
  if (estrategia === "bypass") return;
  if (estrategia === "network-first") return e.respondWith(redPrimero(req, e));
  if (estrategia === "cache-first") return e.respondWith(cachePrimero(req, e));
  e.respondWith(copiaYActualiza(req, e));
});
`;
}
