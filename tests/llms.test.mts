import assert from "node:assert/strict";
import test from "node:test";
import { buildLlmsTxt } from "../lib/llms.ts";
import { SITE_NAME, SITE_URL } from "../lib/site.ts";

test("llms.txt sigue el formato llmstxt.org", () => {
  const lines = buildLlmsTxt().split("\n");
  assert.equal(lines[0], `# ${SITE_NAME}`);
  assert.ok(lines.some((l) => l.startsWith("> ")));
  assert.ok(lines.some((l) => l.startsWith("## ")));
  const links = lines.filter((l) => l.startsWith("- ["));
  assert.ok(links.length >= 8);
  for (const l of links) assert.match(l, /^- \[[^\]]+\]\(https:\/\/[^)\s]+\)(: .+)?$/);
});

test("llms.txt sólo enlaza al sitio propio y al repositorio, y no promete nada clínico", () => {
  const txt = buildLlmsTxt();
  const urls = [...txt.matchAll(/\]\((https:\/\/[^)]+)\)/g)].map((m) => m[1]);
  for (const url of urls) {
    assert.ok(url.startsWith(`${SITE_URL}/`) || url.startsWith("https://github.com/CesarMg91/"), url);
  }
  assert.doesNotMatch(txt, /tratamiento|dosis|cura/i);
});
