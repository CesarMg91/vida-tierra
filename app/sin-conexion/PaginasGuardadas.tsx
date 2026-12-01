"use client";

import { useEffect, useState } from "react";
import { etiquetaDeRuta, PAGINA_SIN_CONEXION, PREFIJO_CACHE, tituloDeHtml } from "../../lib/pwa";
import estilos from "./sin-conexion.module.css";

type Guardada = { ruta: string; titulo: string };

/** Lo primero del HTML basta para el <title>: se lee un trozo y se cancela el resto. */
async function leerTitulo(res: Response, ruta: string): Promise<string> {
  try {
    const lector = res.body?.getReader();
    if (lector) {
      const decodificador = new TextDecoder();
      let texto = "";
      while (texto.length < 32_000) {
        const { done, value } = await lector.read();
        if (done) break;
        texto += decodificador.decode(value, { stream: true });
        const titulo = tituloDeHtml(texto);
        if (titulo) {
          await lector.cancel();
          return titulo;
        }
      }
      await lector.cancel();
    }
  } catch {
    /* sin título: se usa la ruta */
  }
  return etiquetaDeRuta(ruta);
}

async function listarGuardadas(): Promise<Guardada[]> {
  const nombres = (await caches.keys()).filter((n) => n.startsWith(PREFIJO_CACHE) && n.endsWith("-paginas"));
  // Esta misma página no se ofrece como lectura guardada.
  const vistas = new Set<string>([PAGINA_SIN_CONEXION]);
  const resultado: Guardada[] = [];
  // La portada se guarda al instalar (caché base), no entre las leídas.
  if (await caches.match(new URL("/", location.origin).href)) {
    resultado.push({ ruta: "/", titulo: "Portada" });
    vistas.add("/");
  }
  for (const nombre of nombres) {
    const cache = await caches.open(nombre);
    for (const req of await cache.keys()) {
      const ruta = new URL(req.url).pathname;
      if (vistas.has(ruta)) continue;
      vistas.add(ruta);
      const res = await cache.match(req);
      resultado.push({ ruta, titulo: res ? await leerTitulo(res, ruta) : etiquetaDeRuta(ruta) });
    }
  }
  return resultado.sort((x, y) => x.titulo.localeCompare(y.titulo, "es"));
}

export default function PaginasGuardadas() {
  const [estado, setEstado] = useState<"cargando" | "listo">("cargando");
  const [paginas, setPaginas] = useState<Guardada[]>([]);

  useEffect(() => {
    let vigente = true;
    const cargar = typeof caches === "undefined" ? Promise.resolve([]) : listarGuardadas();
    cargar
      .catch(() => [] as Guardada[])
      .then((lista) => {
        if (!vigente) return;
        setPaginas(lista);
        setEstado("listo");
      });
    return () => {
      vigente = false;
    };
  }, []);

  return (
    <section className={estilos.guardadas} aria-labelledby="guardadas-titulo" aria-live="polite">
      <h2 id="guardadas-titulo">Páginas guardadas en este dispositivo</h2>
      {estado === "cargando" ? <p className={estilos.nota}>Buscando lo que ya leíste…</p> : null}
      {estado === "listo" && paginas.length === 0 ? (
        <p className={estilos.nota}>Todavía no hay páginas guardadas. Se guardan solas conforme las lees con conexión.</p>
      ) : null}
      {paginas.length > 0 ? (
        <>
          <p className={estilos.nota}>Se conservan las últimas páginas que leíste.</p>
          <ul className={estilos.lista}>
            {paginas.map((p) => (
              <li key={p.ruta}>
                <a href={p.ruta}>
                  {p.titulo}
                  <span className={estilos.ruta}>{p.ruta}</span>
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
