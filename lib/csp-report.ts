/** Resumen compacto de reportes de CSP (lo usa /api/csp-report). */
type CspReport = {
  "violated-directive"?: string;
  "effective-directive"?: string;
  "blocked-uri"?: string;
  "document-uri"?: string;
};

const short = (v: unknown, n: number) =>
  typeof v === "string" ? v.replace(/[\r\n\t]/g, " ").slice(0, n) : "-";

/** Sólo origen + ruta: sin query (puede traer tokens) ni fragmento. */
function bare(uri: unknown): string {
  if (typeof uri !== "string") return "-";
  try {
    const u = new URL(uri);
    return short(`${u.origin}${u.pathname}`, 200);
  } catch {
    return short(uri, 40); // "inline", "eval", "data", …
  }
}

export function summarize(body: unknown): string[] {
  const items: CspReport[] = [];
  if (Array.isArray(body)) {
    // Reporting API: [{ type: "csp-violation", body: {...} }]
    for (const r of body.slice(0, 20)) {
      const b = (r as { body?: Record<string, unknown> })?.body;
      if (b)
        items.push({
          "effective-directive": b.effectiveDirective as string,
          "blocked-uri": b.blockedURL as string,
          "document-uri": b.documentURL as string,
        });
    }
  } else if (body && typeof body === "object" && "csp-report" in body) {
    items.push((body as { "csp-report": CspReport })["csp-report"]);
  }
  return items.map(
    (r) =>
      `[csp] ${short(r["effective-directive"] ?? r["violated-directive"], 40)} ${bare(
        r["blocked-uri"],
      )} ${bare(r["document-uri"])}`,
  );
}
