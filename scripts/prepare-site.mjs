// Copia assets/ a public/assets/ para que Next.js los sirva como estaticos.
// Se ejecuta antes de `next dev` y `next build`.
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC = path.join(ROOT, "assets");
const DEST = path.join(ROOT, "public", "assets");

if (!fs.existsSync(SRC)) {
  console.log("prepare-site: no existe assets/, nada que copiar.");
  process.exit(0);
}

let copied = 0;
let skipped = 0;

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(s, d);
      continue;
    }
    // Solo recopia si cambio el tamano o la fecha: mantiene `dev` rapido.
    const ss = fs.statSync(s);
    if (fs.existsSync(d)) {
      const ds = fs.statSync(d);
      if (ds.size === ss.size && ds.mtimeMs >= ss.mtimeMs) {
        skipped++;
        continue;
      }
    }
    fs.copyFileSync(s, d);
    copied++;
  }
}

copyDir(SRC, DEST);
console.log(`prepare-site: ${copied} archivos copiados, ${skipped} sin cambios -> public/assets/`);

// Las portadas (hero-*.png) pesan ~1.8 MB: WhatsApp y X no muestran una vista
// previa tan pesada. Cada una tiene su versión para compartir de 1200x630 en JPG
// (~110 KB) en public/og/, que es la que usa createPageMetadata (lib/site.ts).
const { default: sharp } = await import("sharp");
const VISUALES = path.join(SRC, "visuales");
const OG_DIR = path.join(ROOT, "public", "og");
fs.mkdirSync(OG_DIR, { recursive: true });
let ogMade = 0;
for (const name of fs.existsSync(VISUALES) ? fs.readdirSync(VISUALES) : []) {
  if (!/^hero-.+\.png$/.test(name)) continue;
  const s = path.join(VISUALES, name);
  const d = path.join(OG_DIR, name.replace(/\.png$/, ".jpg"));
  if (fs.existsSync(d) && fs.statSync(d).mtimeMs >= fs.statSync(s).mtimeMs) continue;
  await sharp(s).resize(1200, 630, { fit: "cover", position: "centre" }).jpeg({ quality: 82, mozjpeg: true }).toFile(d);
  ogMade++;
}
console.log(`prepare-site: ${ogMade} imágenes para compartir nuevas -> public/og/`);

const { buildPublicData, writeGeneratedContent, writePublicData } = await import("./public-data-core.mjs");
const publicData = buildPublicData();
writePublicData(publicData);
writeGeneratedContent(publicData);
console.log(`prepare-site: ${publicData.catalog.length} investigaciones indexadas -> public/data/`);
