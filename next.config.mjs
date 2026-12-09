/**
 * CSP obligatoria (auditoría 1-dic, M1; Report-Only del 1 al 8-dic sin una sola
 * línea `[csp]`, y en el navegador las páginas sólo cargan del mismo origen):
 * el Markdown se pinta con dangerouslySetInnerHTML y rehype-sanitize ya no es la
 * única barrera. El sitio sólo carga lo suyo (fuentes locales, Vercel Analytics y
 * Speed Insights por /_vercel). Lo que bloquee llega a /api/csp-report, que deja
 * una línea `[csp]` en los logs de Vercel.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  "report-uri /api/csp-report",
].join("; ");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Los registros maestros (SOURCES.md, CLAIMS.md...) son paginas muy grandes.
  // Se generan en build y se sirven estaticas, sin revalidacion.
  agentRules: false,
  reactStrictMode: true,
  outputFileTracingRoot: process.cwd(),
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [390, 640, 768, 1024, 1280, 1440, 1920],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "Content-Security-Policy", value: CSP },
        ],
      },
      {
        // El service worker nunca se cachea (si no, una versión vieja se queda pegada) y controla todo el sitio.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
