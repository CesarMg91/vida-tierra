import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DESC_MAX, DESC_MIN, seoDescription, seoTitle, shortenTitle, TITLE_MAX, TITLE_MIN } from "../lib/seo-text.ts";

const SITE = "¿Cómo sabemos lo que sabemos?";
const finalTitle = (t: string) => {
  const r = seoTitle(t, SITE);
  return r.withTemplate ? `${r.text} — ${SITE}` : r.text;
};

test("título corto lleva la marca; uno mediano va solo; uno largo se corta en pausa natural", () => {
  assert.equal(finalTitle("Pangea"), `Pangea — ${SITE}`);
  assert.deepEqual(seoTitle("¿Cómo ocurrió y cuánto duró la acreción terrestre?", SITE), {
    text: "¿Cómo ocurrió y cuánto duró la acreción terrestre?",
    withTemplate: false,
  });
  assert.equal(
    shortenTitle("¿Cómo sabemos que Homo sapiens surgió en África: una región única o poblaciones estructuradas?"),
    "¿Cómo sabemos que Homo sapiens surgió en África?",
  );
  assert.match(shortenTitle("Palabra ".repeat(20).trim()), /…$/);
});

test("description larga se corta en la última oración que cabe", () => {
  const d = "Primera oración con suficiente texto para pasar del mínimo de setenta caracteres. " + "Segunda oración larga ".repeat(10);
  assert.equal(seoDescription(d), "Primera oración con suficiente texto para pasar del mínimo de setenta caracteres.");
});

test("todo título del índice generado queda en 30–65 y todo summary del catálogo en ≤165", () => {
  let index: unknown;
  try {
    index = JSON.parse(readFileSync(".generated/content/index.json", "utf8"));
  } catch {
    return; // sin contenido generado (CI limpio): las pruebas puras de arriba bastan
  }
  const docs = (Array.isArray(index) ? index : Object.values(index as object).find(Array.isArray)) as { title?: string }[];
  const malos = docs
    .filter((d) => d.title)
    .map((d) => finalTitle(d.title!))
    .filter((t) => t.length < TITLE_MIN || t.length > TITLE_MAX);
  assert.deepEqual(malos, []);
  for (const d of docs) {
    const s = (d as { summary?: string }).summary;
    if (s && s.length >= DESC_MIN) assert.ok(seoDescription(s).length <= DESC_MAX);
  }
});
