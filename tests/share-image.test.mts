import assert from "node:assert/strict";
import test from "node:test";
import { createPageMetadata, shareImage, SITE_URL } from "../lib/site.ts";

test("las portadas hero-*.png se comparten como JPG de 1200x630 de public/og/", () => {
  assert.deepEqual(shareImage("/assets/visuales/hero-ciudades-estados.png"), {
    url: `${SITE_URL}/og/hero-ciudades-estados.jpg`,
    width: 1200,
    height: 630,
  });
  // La imagen por omisión del sitio también es una portada.
  assert.equal(shareImage().url, `${SITE_URL}/og/hero-historia-profunda.jpg`);
});

test("cualquier otra imagen se comparte tal cual, sin inventar medidas", () => {
  assert.deepEqual(shareImage("/assets/visuales/cadena-inferencia.svg"), {
    url: `${SITE_URL}/assets/visuales/cadena-inferencia.svg`,
  });
});

test("createPageMetadata usa la versión ligera en og y en twitter", () => {
  const metadata = createPageMetadata({
    title: "Ciudades",
    description: "Ciudades y estados",
    pathname: "/civilizaciones",
    image: "/assets/visuales/hero-ciudades-estados.png",
  });
  const og = (metadata.openGraph?.images as { url: string; width: number }[])[0];
  assert.equal(og.url, `${SITE_URL}/og/hero-ciudades-estados.jpg`);
  assert.equal(og.width, 1200);
  assert.deepEqual(metadata.twitter?.images, [`${SITE_URL}/og/hero-ciudades-estados.jpg`]);
});
