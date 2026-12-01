# Auditoría de seguridad y código — vida-tierra (2026-12-01)

Alcance: repo `D:\Proyectos\vida-tierra` (v0.4.29, `main`, 137 commits) y producción `https://vida-tierra.vercel.app`. Sólo lectura: no se modificó nada salvo este archivo. Método: skill `auditoria-profunda` adaptado a un sitio estático (Next.js 16, sin Firebase, sin rutas de API, sin formularios, sin cron).

## Resumen

| Gravedad | Cantidad |
|---|---|
| Crítico | 0 |
| Alto | 0 |
| Medio | 2 |
| Bajo | 5 |

Veredicto: superficie de ataque muy pequeña y bien cuidada. No hay secretos (ni hoy ni en la historia), `npm audit` da 0 vulnerabilidades, tipos y 379 pruebas en verde, y el Markdown se sanea después de `rehype-raw`. Lo pendiente es endurecimiento: falta CSP y hay un CORS abierto por defecto de Vercel.

## Resultados de verificación

| Chequeo | Resultado |
|---|---|
| `npm audit --omit=dev` | 0 vulnerabilidades |
| `npm audit` (con dev) | 0 vulnerabilidades |
| `npx tsc --noEmit` | limpio (exit 0) |
| Lint | No existe (sin ESLint ni script `lint`) |
| `npm test` | 379 pruebas, 379 pasan, 0 fallan (~36 s) |
| Secretos, archivos de hoy | Ninguno |
| Secretos, toda la historia (todas las revisiones, patrones de AWS, Google, GitHub, Slack, Stripe, OpenAI/Anthropic, llaves privadas, JWT, asignaciones genéricas) | Ninguno. Ningún `.env`, `.pem`, `.key` ni cuenta de servicio añadido jamás en la historia |
| Rutas de servidor | Una sola: `app/llms.txt/route.ts` (`force-static`, GET, sin entrada de usuario) |
| Fetch externos en tiempo de ejecución | Sólo `/data/search-index.json` y `/data/knowledge/*.json`, del mismo origen |
| Enlaces `http:` inseguros | 0 en Markdown y en código |
| Scripts/iframes/`on*=`/`javascript:` crudos en los 438 `.md` | 0 |

## Cabeceras en producción (`/`, `/informes`, `/fuentes`)

Presentes: `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (cámara, micrófono, geolocalización, FLoC apagados), `Cross-Origin-Opener-Policy: same-origin`.
Ausentes o discutibles: **`Content-Security-Policy`** (no existe), `Cross-Origin-Resource-Policy`, `/.well-known/security.txt` (404). Además `Access-Control-Allow-Origin: *` en HTML y en `/data/search-index.json`.
Nota: `/informes` y `/fuentes` dan 404 (no existen como rutas; no es un fallo).

## Hallazgos

### Medio

**M1. No hay Content-Security-Policy** — `next.config.mjs:19-28` (bloque `headers()`), confirmado con `curl -sI` en producción.
- Riesgo: la página inyecta HTML con `dangerouslySetInnerHTML` desde el Markdown (`app/[...slug]/page.tsx:108,131`, `components/ResearchSummary.tsx:25-42`, `components/ResearchEvidence.tsx:88`). Hoy lo protege `rehype-sanitize` (ver B5), pero si un día se relaja el esquema, se agrega una dependencia que inyecte, o entra Markdown ajeno por una contribución (hay `CONTRIBUTING.md`), no queda segunda barrera. Sin CSP tampoco se frena la exfiltración a dominios arbitrarios.
- Arreglo propuesto: añadir una CSP en `headers()`. Como las páginas son estáticas no se puede usar nonce; el script de tema (`app/layout.tsx:125`) y el flight de Next son inline. Opción práctica: `default-src 'self'; script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://vitals.vercel-insights.com https://va.vercel-scripts.com; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'`. Primero en `Content-Security-Policy-Report-Only`, revisar la consola en 5-6 páginas (incluido un lab con mapa) y luego activar. Confirmar los dominios exactos de Vercel Analytics/Speed Insights en la consola antes de fijarlos.
- Estado: confirmado.

**M2. `Access-Control-Allow-Origin: *` en todo el sitio** — visto en producción (`/` y `/data/search-index.json`, 1.3 MB). No viene de `next.config.mjs`; lo añade Vercel a los estáticos.
- Riesgo: bajo en la práctica (todo es contenido público con licencia CC BY 4.0), pero cualquier sitio puede consumir el índice del navegador de un visitante. No hay datos privados ni cookies ni sesión.
- Arreglo: decisión de producto. Si se quiere acotar, añadir `Access-Control-Allow-Origin` explícito para `/data/(.*)` en `headers()`; si se quiere abierto, dejarlo y documentarlo. Se deja como Medio sólo por ser lo que un escáner marca primero.
- Estado: confirmado.

### Bajo

**B1. `target="_blank"` sin `rel` posible desde Markdown** — `lib/content.ts:148-152` permite `target` y `rel` en `<a>`, sin forzar `rel`. En el código TSX todos los `_blank` llevan `rel="noreferrer"` (`app/[...slug]/page.tsx:136`, `app/privacidad/page.tsx:63-64`, `components/SiteFooter.tsx`). Hoy los `.md` no usan `target` (0 coincidencias), así que es latente: un autor podría meter `<a target="_blank">` sin `rel`. Arreglo: quitar `target` del esquema, o añadir un plugin rehype que ponga `rel="noopener noreferrer"` a todo enlace externo. Plausible (no explotable hoy).

**B2. `className` libre en el saneador** — `lib/content.ts:147` deja pasar cualquier clase `[A-Za-z0-9 _-]` en cualquier elemento. Un `.md` malicioso podría usar clases del propio sitio (`table-scroll`, `doc-fragment`, `estado-*`, clases de modales) para suplantar UI. Impacto: apariencia, no ejecución. Arreglo: lista blanca de clases usadas de verdad en el Markdown, o dejar sólo `className` en elementos concretos. Plausible.

**B3. Flujo de contribuciones sin protección documentada de contenido** — el contenido viaja de `.md` a HTML. Como la defensa está en un solo punto (`sanitizeSchema`), conviene una prueba que renderice `<script>`, `<img onerror>`, `<a href="javascript:">`, `<iframe>`, `<svg onload>` y verifique que salen limpios. En `tests/` no se encontró ninguna prueba de saneado (se buscó `sanitiz|script|javascript` en `reader-experience.test.mts` sin resultados). Arreglo: añadir esa prueba (usa `renderMarkdownForTest`, ya exportada en `lib/content.ts:274`). Confirmado que falta.

**B4. CI sin `npm audit`, con acciones fijadas por etiqueta** — `.github/workflows/ci.yml`: usa `actions/checkout@v7` y `actions/setup-node@v7` (etiquetas, no SHA) y no corre `npm audit --omit=dev`. Permisos ya mínimos (`contents: read`), sin secretos, sin `pull_request_target`: correcto. Arreglo: añadir `npm audit --omit=dev --audit-level=high` y, si se quiere máximo rigor, fijar las acciones por SHA. Además `validate:data` (`package.json`) no corre en CI.

**B5 (informativo, no es fallo) y B6.**
- B5: el saneado está en el orden correcto, `remarkRehype({allowDangerousHtml:true}) → rehypeRaw → rehypeSanitize` (`lib/content.ts:268-270`); `defaultSchema` aplica prefijo anti-clobbering a los `id` y restringe protocolos de `href`/`src`. Esto es lo que mantiene a raya el riesgo de `rehype-raw`. Confirmado.
- B6: `.claude/settings.local.json` contiene un correo personal y permisos amplios (`Bash(git commit *)`, `Bash(git push *)`, `Bash(gh pr *)`). No está versionado, pero sólo lo ignora el `gitignore` global de la máquina de César (`C:\Users\HUAWEI\.config\git\ignore`), no el del repo. Arreglo: añadir `.claude/settings.local.json` al `.gitignore` del repo para que no se suba por accidente desde otro equipo. Confirmado.

## Lo que ejecuta el build y la CI

- `package.json`: sin `postinstall`/`preinstall`/`prepare` (no hay hooks de instalación). `build` = `prepare-site` + `next build`.
- `scripts/prepare-site.mjs`: copia `assets/` a `public/assets/` y genera datos públicos; sólo lectura/escritura local, sin red.
- Parche en tiempo de ejecución de `micromark-extension-gfm-table` — `scripts/public-data-core.mjs:44-92`: sustituye `EditMap.prototype.add`/`consume` en memoria (no escribe en `node_modules`), sólo si la versión resuelta es `2.1.x`, y con `try/catch` que degrada a "más lento pero igual de correcto". Riesgo de seguridad: ninguno; riesgo de mantenimiento: si la librería cambia su forma interna dentro de `2.1.x`, el resultado podría diferir sin avisar. Mitigación: la suite de pruebas de datos públicos (`tests/public-data.test.mts`) ya cubre la salida. Sin hallazgo.
- Lectura de documentos por slug: `lib/content.ts:310-313` busca el slug en el índice generado antes de leer el archivo, así que no hay recorrido de rutas (`..`).
- JSON-LD: `lib/site.ts:57-59` escapa `<` como `\u003c`, evitando cierre de `</script>`. Correcto.
- Analítica: `components/PrivacyAnalytics.tsx` usa Vercel Analytics/Speed Insights con `beforeSend` que sanea (`lib/privacy.ts`), sólo si `process.env.VERCEL`. Sin cookies de terceros propias.
- Dependencias: todas con `^` pero con `package-lock.json` y `npm ci` en CI; 0 vulnerabilidades.

## Tanda A — la madre puede arreglar sin decisiones de César

1. Añadir una CSP primero en `Report-Only` en `next.config.mjs` (M1), revisar consola/Vercel y activarla.
2. Prueba de saneado de Markdown hostil en `tests/` (B3) y forzar `rel="noopener noreferrer"` o quitar `target` del esquema (B1).
3. Restringir `className` a una lista blanca (B2), con prueba.
4. CI: añadir `npm audit --omit=dev --audit-level=high` y fijar acciones por SHA (B4).
5. `.gitignore`: añadir `.claude/settings.local.json` (B6).
6. Añadir `public/.well-known/security.txt`: si se acepta (ver abajo, el contacto lo decide César, pero el archivo en sí es trivial). Nota: `public/*` está ignorado salvo `public/brand/`; habría que servirlo desde una ruta de `app/` o ajustar el `.gitignore`.

## Le toca a César

- **Decisión (M2):** dejar `Access-Control-Allow-Origin: *` (contenido público CC BY 4.0, útil para reutilización) o acotarlo.
- **Decisión:** qué correo de contacto va en `security.txt` (no se pone el correo personal sin que él lo diga).
- Sin llaves, IAM ni secretos que poner: el proyecto no tiene ninguno.

## Lo que no se pudo verificar

- No se corrió `npm run validate:citas` (llama a Crossref, fuera de alcance de una auditoría de seguridad) ni `validate:data`/`validate-repository.ps1`.
- No se revisó la configuración del proyecto en Vercel (variables de entorno, protección de despliegues, dominios): requiere acceso al panel o MCP, y esta auditoría fue estrictamente de lectura sobre repo y cabeceras públicas.
- No se revisó una por una la sanidad del contenido de las 438 páginas más allá de los patrones peligrosos (scripts, iframes, `on*=`, `javascript:`, `http:`, `target=_blank`): una revisión editorial/científica queda fuera de esta auditoría.
- No hay ESLint: la calidad de estilo no se pudo medir.
- No se cubrieron `gh`/ajustes del repositorio de GitHub (protección de rama, Dependabot, secret scanning) por no tener lectura de esa configuración.
