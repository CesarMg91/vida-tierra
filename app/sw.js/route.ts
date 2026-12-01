import { construirServiceWorker } from "../../lib/pwa";

/**
 * Service worker de lectura sin conexión (ver lib/pwa.ts). Respuesta estática
 * generada en el build: la versión es el commit de Vercel, así cada despliegue
 * estrena caché y borra los anteriores. Local: marca de tiempo del build.
 */
const VERSION = (process.env.VERCEL_GIT_COMMIT_SHA ?? Date.now().toString(36)).slice(0, 12);

// Se genera una sola vez en el build (la versión es la del build, no la de cada petición).
export const dynamic = "force-static";

export function GET() {
  return new Response(construirServiceWorker(VERSION), {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Service-Worker-Allowed": "/",
    },
  });
}
