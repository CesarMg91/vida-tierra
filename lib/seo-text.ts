// Título y meta description para buscadores, dentro de los rangos del auditor SEO
// de Méndez Labs (título 30–65, description 70–165). Puro, sin imports.
//
// Por qué (28-nov-2026): el template «%s — ¿Cómo sabemos lo que sabemos?» suma 32
// caracteres, los títulos de las investigaciones llegan a 355 y el `summary` del
// catálogo a 877: 174 hallazgos. El H1 y el texto de cada página NO cambian; esto
// sólo decide lo que se manda en <title> y <meta name="description">.

export const TITLE_MIN = 30;
export const TITLE_MAX = 65;
export const DESC_MIN = 70;
export const DESC_MAX = 165;

/** Decide el <title>: con marca si cabe; si no, el título solo; si no, recortado. */
export function seoTitle(title: string, siteName: string): { text: string; withTemplate: boolean } {
  const t = title.replace(/\s+/g, " ").trim();
  if ((t + " — " + siteName).length <= TITLE_MAX) return { text: t, withTemplate: true };
  if (t.length <= TITLE_MAX) return { text: t, withTemplate: false };
  return { text: shortenTitle(t), withTemplate: false };
}

/** Corta en la última pausa natural (dos puntos, raya, punto y coma, coma) que deje ≥30; si no, en palabra con «…». */
export function shortenTitle(t: string): string {
  const limit = TITLE_MAX - 1;
  let best = -1;
  for (const sep of [": ", " — ", "; ", ", "]) {
    let i = t.lastIndexOf(sep, limit);
    while (i > limit) i = t.lastIndexOf(sep, i - 1);
    if (i >= TITLE_MIN && i > best) best = i;
  }
  if (best > 0) {
    let cut = t.slice(0, best).trim();
    // Una pregunta cortada sigue siendo pregunta.
    if (cut.startsWith("¿") && !cut.includes("?")) cut += "?";
    return cut;
  }
  const slice = t.slice(0, limit);
  const space = slice.lastIndexOf(" ");
  return `${(space >= TITLE_MIN ? slice.slice(0, space) : slice).replace(/[\s,;:.—-]+$/, "")}…`;
}

/** Description de 70–165: hasta la última oración completa que quepa; si no, en palabra con «…». */
export function seoDescription(desc: string): string {
  const d = desc.replace(/\s+/g, " ").trim();
  if (d.length <= DESC_MAX) return d;
  const head = d.slice(0, DESC_MAX);
  const end = Math.max(head.lastIndexOf(". "), head.lastIndexOf("? "), head.lastIndexOf("! "));
  if (end + 1 >= DESC_MIN) return d.slice(0, end + 1);
  const slice = d.slice(0, DESC_MAX - 1);
  const space = slice.lastIndexOf(" ");
  return `${slice.slice(0, space).replace(/[\s,;:.—-]+$/, "")}…`;
}
