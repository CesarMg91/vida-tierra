/**
 * Buzón de reportes de la CSP en modo Report-Only (next.config.mjs).
 *
 * Los navegadores mandan aquí lo que la política bloquearía. Sólo se registra
 * una línea compacta en los logs de Vercel ([csp] directiva bloqueado página)
 * para decidir con datos reales qué falta antes de volverla obligatoria. No se
 * guarda nada ni se devuelve nada: cualquiera puede llamar a esta ruta, así que
 * se acota el tamaño y se ignora lo que no tenga la forma de un reporte.
 */
import { NextResponse } from "next/server";

import { summarize } from "../../../lib/csp-report";

const MAX_BYTES = 16 * 1024;

export async function POST(req: Request) {
  const text = await req.text().catch(() => "");
  if (text.length > MAX_BYTES) return new NextResponse(null, { status: 413 });
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    return new NextResponse(null, { status: 204 });
  }
  for (const line of summarize(body)) console.warn(line);
  return new NextResponse(null, { status: 204 });
}
