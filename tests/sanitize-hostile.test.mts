// Markdown hostil: el saneado (remarkRehype → rehypeRaw → rehypeSanitize) debe
// quitar scripts, manejadores y URLs peligrosas antes de que el HTML llegue a
// dangerouslySetInnerHTML (auditoría 1-dic, B3). Y el buzón de CSP no debe
// dejar pasar query strings ni saltos de línea a los logs.
import assert from "node:assert/strict";
import test from "node:test";

import { renderMarkdownForTest } from "../lib/content.ts";
import { summarize } from "../lib/csp-report.ts";

test("quita <script>, <iframe>, <object> y <style>", async () => {
  const html = await renderMarkdownForTest(
    `Texto\n\n<script>alert(1)</script>\n\n<iframe src="https://evil.example"></iframe>\n\n<object data="x.swf"></object>\n\n<style>body{display:none}</style>\n`,
  );
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /<iframe/i);
  assert.doesNotMatch(html, /<object/i);
  assert.doesNotMatch(html, /<style/i);
  assert.match(html, /Texto/);
});

test("quita manejadores on* y URLs javascript:/data: en enlaces e imágenes", async () => {
  const html = await renderMarkdownForTest(
    `<img src="x.png" onerror="alert(1)">\n\n<a href="javascript:alert(1)" onclick="alert(2)">a</a>\n\n[b](javascript:alert(3))\n\n<a href="data:text/html,<script>alert(4)</script>">c</a>\n`,
  );
  assert.doesNotMatch(html, /onerror|onclick/i);
  // Ningún href ejecutable. `[b](javascript:…)` lo reescribe rewriteLinks como
  // ruta interna `/javascript:…`, que es sólo un 404 del mismo sitio.
  assert.doesNotMatch(html, /href="\s*javascript:/i);
  assert.doesNotMatch(html, /href="\s*data:/i);
});

test("no deja `target` en los enlaces (tabnabbing)", async () => {
  const html = await renderMarkdownForTest(`<a href="https://example.org" target="_blank">x</a>\n`);
  assert.doesNotMatch(html, /target=/i);
  assert.match(html, /href="https:\/\/example\.org"/);
});

test("conserva el HTML permitido (details, summary, mark, kbd)", async () => {
  const html = await renderMarkdownForTest(
    `<details><summary>Más</summary>\n\n<mark>clave</mark> <kbd>Ctrl</kbd>\n\n</details>\n`,
  );
  assert.match(html, /<details>/);
  assert.match(html, /<summary>Más<\/summary>/);
  assert.match(html, /<mark>clave<\/mark>/);
  assert.match(html, /<kbd>Ctrl<\/kbd>/);
});

test("summarize: una línea por reporte, sin query ni saltos de línea", () => {
  const legacy = summarize({
    "csp-report": {
      "violated-directive": "script-src",
      "blocked-uri": "https://evil.example/x.js?token=secreto",
      "document-uri": "https://vida-tierra.vercel.app/conciencia?a=1#b",
    },
  });
  assert.deepEqual(legacy, ["[csp] script-src https://evil.example/x.js https://vida-tierra.vercel.app/conciencia"]);

  const api = summarize([
    { type: "csp-violation", body: { effectiveDirective: "img-src\n", blockedURL: "inline", documentURL: "x" } },
  ]);
  assert.equal(api.length, 1);
  assert.doesNotMatch(api[0], /\n/);

  assert.deepEqual(summarize({ nada: true }), []);
  assert.deepEqual(summarize(null), []);
  // Campos ausentes o de otro tipo: guiones, nunca una excepción.
  assert.deepEqual(summarize({ "csp-report": {} }), ["[csp] - - -"]);
  assert.deepEqual(summarize({ "csp-report": { "effective-directive": 7, "blocked-uri": 3 } }), ["[csp] - - -"]);
  // Reporting API: elementos sin `body` se ignoran y hay tope de 20.
  assert.deepEqual(summarize([{}, { type: "x" }]), []);
  const many = Array.from({ length: 30 }, () => ({ body: { effectiveDirective: "img-src", blockedURL: "data", documentURL: "x" } }));
  assert.equal(summarize(many).length, 20);
});
