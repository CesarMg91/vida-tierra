import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import nextConfig from "../next.config.mjs";
import {
  cachesViejos,
  construirServiceWorker,
  decidirEstrategia,
  esAsset,
  etiquetaDeRuta,
  extraerEstaticos,
  extraerUrlsCss,
  MAX_BYTES_RECURSO,
  nombresCache,
  puedeGuardarse,
  sobrantes,
  tituloDeHtml,
} from "../lib/pwa.ts";

const ORIGEN = "https://vida-tierra.vercel.app";
const decidir = (ruta: string, extra: Partial<Parameters<typeof decidirEstrategia>[0]> = {}) =>
  decidirEstrategia({ url: ruta.startsWith("http") ? ruta : `${ORIGEN}${ruta}`, method: "GET", origin: ORIGEN, ...extra });

test("las páginas HTML van red primero y las demás rutas propias no se interceptan", () => {
  assert.equal(decidir("/", { mode: "navigate" }), "network-first");
  assert.equal(decidir("/01_cosmos/big-bang?x=1", { mode: "navigate" }), "network-first");
  assert.equal(decidir("/privacidad"), "bypass");
  assert.equal(decidir("/llms.txt", { mode: "cors" }), "bypass");
});

test("los estáticos van caché primero y los datos stale-while-revalidate", () => {
  assert.equal(decidir("/_next/static/chunks/a.js"), "cache-first");
  assert.equal(decidir("/_next/image?url=%2Fassets%2Fa.png&w=640&q=75"), "cache-first");
  assert.equal(decidir("/brand/icon-192.png"), "cache-first");
  assert.equal(decidir("/assets/visuales/hero.png"), "cache-first");
  assert.equal(decidir("/fuentes/x.woff2"), "cache-first");
  assert.equal(decidir("/fuentes/x.TTF"), "cache-first");
  assert.equal(decidir("/data/search-index.json"), "swr");
  assert.equal(decidir("/data/knowledge/claims.json"), "swr");
});

test("nunca se interceptan /api, /_vercel, el propio sw, no GET, otros orígenes, RSC ni Range", () => {
  assert.equal(decidir("/api/csp-report", { mode: "navigate" }), "bypass");
  assert.equal(decidir("/api"), "bypass");
  assert.equal(decidir("/_vercel/insights/script.js"), "bypass");
  assert.equal(decidir("/_vercel"), "bypass");
  assert.equal(decidir("/sw.js"), "bypass");
  assert.equal(decidir("/", { method: "POST", mode: "navigate" }), "bypass");
  assert.equal(decidir("/_next/static/a.js", { method: "HEAD" }), "bypass");
  assert.equal(decidir("https://doi.org/10.1/x", { mode: "navigate" }), "bypass");
  assert.equal(decidir("https://cdn.example.com/_next/static/a.js"), "bypass");
  assert.equal(decidir("/explorar", { mode: "navigate", rsc: true }), "bypass");
  assert.equal(decidir("/explorar?_rsc=abc", { mode: "navigate" }), "bypass");
  assert.equal(decidir("/assets/video.mp4", { range: true }), "bypass");
  assert.equal(decidirEstrategia({ url: "no es una url", method: "GET", origin: ORIGEN }), "bypass");
});

test("esAsset separa imágenes (caché acotado) de lo demás", () => {
  assert.equal(esAsset("/assets/a.png"), true);
  assert.equal(esAsset("/_next/image"), true);
  assert.equal(esAsset("/_next/static/a.js"), false);
  assert.equal(esAsset("/brand/icon-192.png"), false);
});

test("puedeGuardarse sólo acepta 200 propias, sin redirección y de tamaño razonable", () => {
  const buena = { ok: true, status: 200, redirected: false, type: "basic", contentLength: null };
  assert.equal(puedeGuardarse(buena, MAX_BYTES_RECURSO), true);
  assert.equal(puedeGuardarse({ ...buena, contentLength: "1200" }, MAX_BYTES_RECURSO), true);
  assert.equal(puedeGuardarse({ ...buena, contentLength: String(MAX_BYTES_RECURSO + 1) }, MAX_BYTES_RECURSO), false);
  assert.equal(puedeGuardarse({ ...buena, ok: false, status: 404 }, MAX_BYTES_RECURSO), false);
  assert.equal(puedeGuardarse({ ...buena, status: 206 }, MAX_BYTES_RECURSO), false);
  assert.equal(puedeGuardarse({ ...buena, redirected: true }, MAX_BYTES_RECURSO), false);
  assert.equal(puedeGuardarse({ ...buena, type: "opaque" }, MAX_BYTES_RECURSO), false);
});

test("sobrantes deja las más recientes y cachesViejos sólo toca lo de esta app", () => {
  assert.deepEqual(sobrantes(["a", "b", "c", "d"], 3), ["a"]);
  assert.deepEqual(sobrantes(["a", "b", "c", "d"], 1), ["a", "b", "c"]);
  assert.deepEqual(sobrantes(["a", "b"], 2), []);
  assert.deepEqual(sobrantes([], 5), []);

  const n = nombresCache("abc123");
  const vigentes = [n.base, n.paginas, n.assets];
  assert.deepEqual(cachesViejos(["vt-old-base", "vt-old-paginas", n.base, n.paginas, n.assets, "otra-app-v1"], vigentes, "vt-"), [
    "vt-old-base",
    "vt-old-paginas",
  ]);
  assert.deepEqual(cachesViejos(vigentes, vigentes, "vt-"), []);
});

test("extraerEstaticos encuentra JS, CSS y fuentes sin repetir", () => {
  const html = `<link rel="stylesheet" href="/_next/static/chunks/a.css?dpl=1&amp;x=2"/>
    <script src="/_next/static/chunks/b.js"></script><link href="/_next/static/media/f.woff2" as="font"/>
    <script src="/_next/static/chunks/b.js"></script>`;
  assert.deepEqual(extraerEstaticos(html), [
    "/_next/static/chunks/a.css?dpl=1&x=2",
    "/_next/static/chunks/b.js",
    "/_next/static/media/f.woff2",
  ]);
  assert.deepEqual(extraerEstaticos("<p>nada</p>"), []);
});

test("extraerUrlsCss resuelve relativas, descarta data: y externas, sin repetir", () => {
  const css = `@font-face{src:url(../media/a.woff2)}@font-face{src:url("/_next/static/media/b.woff2")}
    .x{background:url(data:image/png;base64,AAA)}.y{background:url('../media/a.woff2')}
    .z{background:url(https://fonts.example.com/f.woff2)}.w{background:url()}.v{background:url(http://[bad)}`;
  assert.deepEqual(extraerUrlsCss(css, "/_next/static/chunks/a.css", ORIGEN), [
    "/_next/static/media/a.woff2",
    "/_next/static/media/b.woff2",
  ]);
});

test("tituloDeHtml y etiquetaDeRuta alimentan la lista de la página sin conexión", () => {
  assert.equal(tituloDeHtml("<head><title>El Big Bang &amp; más &quot;hoy&quot; &#x27;x&#39;</title></head>"), "El Big Bang & más \"hoy\" 'x'");
  assert.equal(tituloDeHtml("<title>a &lt;b&gt;</title>"), "a <b>");
  assert.equal(tituloDeHtml("<title>   </title>"), null);
  assert.equal(tituloDeHtml("<p>sin título</p>"), null);
  assert.equal(etiquetaDeRuta("/"), "Portada");
  assert.equal(etiquetaDeRuta("/01_cosmos/big-bang/"), "01 cosmos / big bang");
  assert.equal(etiquetaDeRuta("/civilizaci%C3%B3n/mesopotamia"), "civilización / mesopotamia");
  assert.equal(etiquetaDeRuta("/mal%E0%A4%A"), "mal%E0%A4%A");
});

test("el service worker generado es JavaScript válido, versionado y sin rutas externas", () => {
  const codigo = construirServiceWorker("abc123");
  assert.doesNotThrow(() => new vm.Script(codigo));
  assert.match(codigo, /"vt-abc123-base"/);
  assert.match(codigo, /"vt-abc123-paginas"/);
  assert.match(codigo, /"vt-abc123-assets"/);
  assert.doesNotMatch(codigo, /https?:\/\//);
  assert.notEqual(construirServiceWorker("otra"), codigo);
});

type Evento = {
  request?: { url: string; method: string; mode: string; headers: Headers };
  respondWith?: (p: Promise<Response>) => void;
  waitUntil?: (p: Promise<unknown>) => void;
};

/** Ejecuta el service worker con un navegador simulado mínimo y devuelve sus manejadores. */
function arrancarSw(red: (url: string) => Response | Error) {
  const almacenes = new Map<string, Map<string, Response>>();
  const manejadores = new Map<string, (e: Evento) => void>();
  const llamadasRed: string[] = [];
  const abrir = async (nombre: string) => {
    if (!almacenes.has(nombre)) almacenes.set(nombre, new Map());
    const m = almacenes.get(nombre)!;
    return {
      match: async (k: string | { url: string }) => m.get(typeof k === "string" ? k : k.url)?.clone(),
      put: async (k: string, r: Response) => void m.set(k, r),
      delete: async (k: string) => m.delete(k),
      keys: async () => [...m.keys()].map((url) => ({ url })),
    };
  };
  const sandbox = {
    self: {
      location: { origin: ORIGEN },
      addEventListener: (tipo: string, fn: (e: Evento) => void) => manejadores.set(tipo, fn),
      skipWaiting: async () => undefined,
      clients: { claim: async () => undefined },
    },
    caches: { open: abrir, keys: async () => [...almacenes.keys()], delete: async (n: string) => almacenes.delete(n) },
    fetch: async (r: string | { url: string }) => {
      const url = typeof r === "string" ? new URL(r, ORIGEN).href : r.url;
      llamadasRed.push(url);
      const res = red(url);
      if (res instanceof Error) throw res;
      return res;
    },
    Response,
    URL,
    Set,
    Promise,
    setTimeout,
    clearTimeout,
    Error,
    Array,
  };
  vm.runInNewContext(construirServiceWorker("t1"), sandbox);
  return { manejadores, almacenes, llamadasRed };
}

type Sw = ReturnType<typeof arrancarSw>;

/** Respuesta como la entrega fetch() del mismo origen. */
function basica(cuerpo: string, status = 200) {
  const res = new Response(cuerpo, { status });
  Object.defineProperty(res, "type", { value: "basic" });
  return res;
}

function html(titulo: string, extra = "") {
  const res = new Response(`<html><head><title>${titulo}</title>${extra}</head></html>`, { status: 200, headers: { "content-type": "text/html" } });
  Object.defineProperty(res, "type", { value: "basic" });
  return res;
}

function almacen(sw: Sw, nombre: string) {
  if (!sw.almacenes.has(nombre)) sw.almacenes.set(nombre, new Map());
  return sw.almacenes.get(nombre)!;
}

async function ejecutar(sw: Sw, tipo: "install" | "activate") {
  const pendientes: Promise<unknown>[] = [];
  sw.manejadores.get(tipo)!({ waitUntil: (p) => void pendientes.push(p) });
  await Promise.all(pendientes);
}

async function pedir(sw: Sw, ruta: string, mode = "navigate", headers = new Headers()) {
  let respuesta: Promise<Response> | undefined;
  const pendientes: Promise<unknown>[] = [];
  sw.manejadores.get("fetch")!({
    request: { url: `${ORIGEN}${ruta}`, method: "GET", mode, headers },
    respondWith: (p) => void (respuesta = p),
    waitUntil: (p) => void pendientes.push(p),
  });
  assert.ok(respuesta, `${ruta} debe responderse desde el service worker`);
  const res = await respuesta;
  await Promise.all(pendientes);
  return res;
}

test("service worker: instala sólo lo indispensable, lee con red, cae a la copia y luego a la página sin conexión", async () => {
  let enLinea = true;
  const sw = arrancarSw((url) => {
    if (!enLinea) return new Error("sin red");
    const ruta = new URL(url).pathname;
    if (ruta === "/") return html("Portada", '<script src="/_next/static/chunks/p.js"></script><link rel="stylesheet" href="/_next/static/chunks/p.css"/>');
    if (ruta === "/sin-conexion") return html("Sin conexión");
    if (ruta === "/_next/static/chunks/p.css") return new Response("a{background:url(../media/f.woff2)}");
    if (ruta === "/privacidad") return html("Privacidad");
    if (ruta === "/redirigida") return Object.defineProperty(html("r"), "redirected", { value: true });
    if (ruta === "/caida") return new Response("error", { status: 503 });
    return new Response("x", { status: 200 });
  });

  // Instalación: las dos páginas + íconos + estáticos de esas páginas, nada más.
  await ejecutar(sw, "install");
  assert.deepEqual(
    [...almacen(sw, "vt-t1-base").keys()].map((u) => new URL(u).pathname).sort(),
    [
      "/",
      "/_next/static/chunks/p.css",
      "/_next/static/chunks/p.js",
      "/_next/static/media/f.woff2",
      "/brand/icon-192.png",
      "/brand/icon-512.png",
      "/brand/icon-maskable-512.png",
      "/sin-conexion",
    ].sort(),
  );

  // Activación: borra cachés viejos de la app y respeta los ajenos.
  almacen(sw, "vt-viejo-paginas").set("x", new Response("v"));
  almacen(sw, "ajeno").set("x", new Response("v"));
  await ejecutar(sw, "activate");
  assert.equal(sw.almacenes.has("vt-viejo-paginas"), false);
  assert.equal(sw.almacenes.has("ajeno"), true);

  // Con red: responde en línea y guarda la página leída (no la 503 ni la redirigida).
  assert.match(await (await pedir(sw, "/privacidad")).text(), /Privacidad/);
  assert.equal(almacen(sw, "vt-t1-paginas").size, 1);
  assert.equal((await pedir(sw, "/caida")).status, 503);
  await pedir(sw, "/redirigida");
  assert.equal(almacen(sw, "vt-t1-paginas").size, 1);

  // Sin red: la leída sale de la copia, la portada del caché base y una no visitada cae a la página sin conexión.
  enLinea = false;
  assert.match(await (await pedir(sw, "/privacidad")).text(), /Privacidad/);
  assert.match(await (await pedir(sw, "/")).text(), /Portada/);
  assert.match(await (await pedir(sw, "/01_cosmos/nunca-visitada")).text(), /Sin conexión/);

  // Un 503 con copia guardada se sirve desde la copia.
  const sw2 = arrancarSw((u) => (new URL(u).pathname === "/privacidad" ? new Response("err", { status: 503 }) : html("x")));
  almacen(sw2, "vt-t1-paginas").set(`${ORIGEN}/privacidad`, html("Copia"));
  assert.match(await (await pedir(sw2, "/privacidad")).text(), /Copia/);

  // Sin red y sin ninguna copia (ni sin-conexion): error de red.
  const sw3 = arrancarSw(() => new Error("sin red"));
  assert.equal((await pedir(sw3, "/lo-que-sea")).type, "error");

  // La instalación falla (se reintentará) si la página sin conexión no se puede guardar.
  const sw4 = arrancarSw((u) => (new URL(u).pathname === "/sin-conexion" ? new Response("x", { status: 500 }) : html("P")));
  await assert.rejects(ejecutar(sw4, "install"), /precarga \/sin-conexion: 500/);
});

test("service worker: ignora /api, /_vercel y lo que no es GET; los estáticos salen del caché la 2.ª vez", async () => {
  const sw = arrancarSw(() => basica("contenido"));
  const f = sw.manejadores.get("fetch")!;
  let intercepto = false;
  const marca = () => void (intercepto = true);
  for (const [ruta, method] of [["/api/csp-report", "GET"], ["/_vercel/insights/script.js", "GET"], ["/privacidad", "POST"]] as const) {
    f({ request: { url: `${ORIGEN}${ruta}`, method, mode: "navigate", headers: new Headers() }, respondWith: marca, waitUntil: () => undefined });
  }
  f({ request: { url: `${ORIGEN}/explorar`, method: "GET", mode: "cors", headers: new Headers({ RSC: "1" }) }, respondWith: marca, waitUntil: () => undefined });
  assert.equal(intercepto, false);

  await pedir(sw, "/_next/static/chunks/a.js", "no-cors");
  const antes = sw.llamadasRed.length;
  assert.equal(await (await pedir(sw, "/_next/static/chunks/a.js", "no-cors")).text(), "contenido");
  assert.equal(sw.llamadasRed.length, antes, "la 2.ª vez no toca la red");

  // Imágenes: caché acotado; datos: copia al instante y se actualizan en segundo plano.
  await pedir(sw, "/assets/visuales/a.png", "no-cors");
  assert.equal(almacen(sw, "vt-t1-assets").size, 1);
  await pedir(sw, "/data/search-index.json", "cors");
  const conRed = sw.llamadasRed.length;
  assert.equal(await (await pedir(sw, "/data/search-index.json", "cors")).text(), "contenido");
  assert.equal(sw.llamadasRed.length, conRed + 1, "swr revalida en segundo plano");
});

test("las cabeceras de /sw.js no admiten caché y dan alcance a todo el sitio", async () => {
  type Regla = { source: string; headers: { key: string; value: string }[] };
  const reglas = (await nextConfig.headers!()) as Regla[];
  const sw = reglas.find((r) => r.source === "/sw.js");
  assert.ok(sw, "falta la regla de /sw.js");
  const valor = (k: string) => sw.headers.find((h) => h.key === k)?.value;
  assert.equal(valor("Cache-Control"), "no-cache, no-store, must-revalidate");
  assert.equal(valor("Service-Worker-Allowed"), "/");
  const cabeceras = reglas.flatMap((r) => r.headers);
  assert.equal(cabeceras.some((h) => h.key === "Content-Security-Policy-Report-Only"), false);
  const csp = cabeceras.find((h) => h.key === "Content-Security-Policy");
  assert.doesNotMatch(csp!.value, /unsafe-eval/);
  assert.match(csp!.value, /report-uri \/api\/csp-report/);
  assert.match(csp!.value, /worker-src 'self' blob:/);
  assert.match(csp!.value, /connect-src 'self'/);
});

test("las funciones incrustadas en el sw son autocontenidas (sobreviven a la minificación)", () => {
  // construirServiceWorker las copia con toString(). En el build de producción
  // se minifican y sus nombres internos cambian: si una llama a otra por
  // nombre, en el navegador quedaría una referencia rota.
  const incrustadas = { decidirEstrategia, esAsset, puedeGuardarse, sobrantes, cachesViejos, extraerEstaticos, extraerUrlsCss };
  const nombres = [...Object.keys(incrustadas), "nombresCache", "tituloDeHtml", "etiquetaDeRuta", "construirServiceWorker"];
  for (const [nombre, fn] of Object.entries(incrustadas)) {
    const cuerpo = fn.toString().replace(/^function\s+\w+/, "function");
    for (const otro of nombres) {
      assert.ok(!new RegExp(`\b${otro}\b`).test(cuerpo), `${nombre} no debe nombrar a ${otro}`);
    }
    assert.doesNotMatch(cuerpo, /\b(PREFIJO_CACHE|MAX_PAGINAS|MAX_ASSETS|MAX_BYTES_RECURSO|ESPERA_RED_MS|PAGINA_SIN_CONEXION)\b/, `${nombre} no debe leer constantes del módulo`);
  }
});
