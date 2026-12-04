import type { Metadata } from "next";
import { seoDescription, seoTitle } from "./seo-text.ts";

export const SITE_NAME = "¿Cómo sabemos lo que sabemos?";
export const SITE_DESCRIPTION = "Historia profunda del cosmos, la Tierra, la vida, la humanidad, las civilizaciones y la medicina con cada cadena de inferencia visible.";
export const SITE_URL = (process.env.SITE_URL ?? "https://vida-tierra.vercel.app").replace(/\/+$/, "");
export const SITE_VERSION = "0.4.29";
export const AUTHOR_NAME = "Cesar Mendez";
export const REPOSITORY_URL = "https://github.com/CesarMg91/vida-tierra";
export const DEFAULT_OG_IMAGE = "/assets/visuales/hero-historia-profunda.png";

/**
 * Share image for a page. The editorial hero PNGs (assets/visuales/hero-*.png)
 * weigh ~1.8 MB, too heavy for WhatsApp and X previews; prepare-site writes a
 * 1200x630 JPG of each to public/og/. Any other image is used as is.
 */
export function shareImage(image: string = DEFAULT_OG_IMAGE): { url: string; width?: number; height?: number } {
  const hero = /^\/assets\/visuales\/(hero-[^/]+)\.png$/.exec(image);
  if (hero) return { url: absoluteUrl(`/og/${hero[1]}.jpg`), width: 1200, height: 630 };
  return { url: absoluteUrl(image) };
}

export function absoluteUrl(pathname = "/") {
  return new URL(pathname, `${SITE_URL}/`).toString();
}

export function createPageMetadata({
  title,
  description,
  pathname,
  image = DEFAULT_OG_IMAGE,
  type = "website",
}: {
  title: string;
  description: string;
  pathname: string;
  image?: string;
  type?: "website" | "article";
}): Metadata {
  const canonical = absoluteUrl(pathname);
  const share = shareImage(image);
  // <title> y description para buscadores en rango (lib/seo-text.ts); og/twitter
  // conservan el título completo, que las tarjetas sí muestran entero.
  const fitted = seoTitle(title, SITE_NAME);
  const metaDescription = seoDescription(description);
  return {
    title: fitted.withTemplate ? fitted.text : { absolute: fitted.text },
    description: metaDescription,
    alternates: { canonical },
    openGraph: {
      type,
      locale: "es_MX",
      siteName: SITE_NAME,
      title,
      description: metaDescription,
      url: canonical,
      images: [{ ...share, alt: `Portada editorial de ${title}` }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: metaDescription,
      images: [share.url],
    },
  };
}

export function serializeJsonLd(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
