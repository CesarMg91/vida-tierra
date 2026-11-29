import { absoluteUrl, AUTHOR_NAME, REPOSITORY_URL, SITE_DESCRIPTION, SITE_NAME } from "./site.ts";

// Secciones públicas con la misma descripción que declaran en su metadata
// (app/<ruta>/page.tsx). Si una página cambia su descripción, cambia aquí.
const SECTIONS: { path: string; title: string; description: string }[] = [
  { path: "/viaje", title: "Iniciar viaje", description: "recorrido guiado por las investigaciones, del cosmos a las primeras civilizaciones." },
  { path: "/explorar", title: "Explorar investigaciones", description: "biblioteca filtrable de investigaciones sobre el cosmos, la Tierra, la vida, la humanidad y las civilizaciones." },
  { path: "/cronologia", title: "Cronología", description: "historia profunda organizada por escalas, regiones y márgenes de incertidumbre." },
  { path: "/civilizaciones", title: "Civilizaciones", description: "viaje comparativo por las primeras civilizaciones: archivos, inferencias, límites y fuentes." },
  { path: "/civilizaciones/comparar", title: "Comparar civilizaciones", description: "comparador epistemológico de hasta tres casos por dimensiones independientes." },
  { path: "/medicina", title: "Historia de la medicina", description: "cómo se reconstruye la historia mundial de la medicina desde huesos, manuscritos, instituciones y resultados." },
  { path: "/conciencia", title: "Conciencia y percepción", description: "qué garantiza la observación y qué miden los estudios sobre conciencia, sueños y meditación, sin recomendaciones de uso ni de práctica." },
  { path: "/evidencia", title: "Evidencia", description: "explorador público de claims, evidencias, fuentes, controversias y errores con sus relaciones trazables." },
  { path: "/como-sabemos", title: "Cómo sabemos", description: "metodología, niveles de confianza, autoría, privacidad y licencias." },
  { path: "/privacidad", title: "Privacidad", description: "qué se guarda en tu dispositivo y qué métricas agregadas se reciben." },
];

/** Cuerpo de /llms.txt (formato llmstxt.org). Todo sale de lib/site.ts y de la metadata de las páginas. */
export function buildLlmsTxt(): string {
  return [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    "Proyecto abierto en español de investigación en Markdown: cada afirmación importante se puede recorrer en ambos sentidos, de la conclusión a la evidencia, la fuente, el método y el dato original, con las alternativas y el grado de confianza a la vista. Distingue lo observado, lo medido, lo modelado y lo inferido. El contenido se publica con licencia Creative Commons Atribución 4.0.",
    "",
    "## Secciones",
    "",
    ...SECTIONS.map((s) => `- [${s.title}](${absoluteUrl(s.path)}): ${s.description}`),
    "",
    "## Para citar y reutilizar",
    "",
    `- [Repositorio](${REPOSITORY_URL}): investigaciones, registros maestros (fuentes, claims, controversias, errores) y metodología, con autoría de ${AUTHOR_NAME}.`,
    `- [Mapa del sitio](${absoluteUrl("/sitemap.xml")}): todas las investigaciones publicadas.`,
    "",
  ].join("\n");
}
