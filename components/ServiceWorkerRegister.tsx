"use client";

import { useEffect } from "react";

/**
 * Registra el service worker de lectura sin conexión. Se monta sólo en
 * producción (layout, junto a la analítica) y espera a `load` para no competir
 * con el render. Sin service worker el sitio funciona igual, en línea.
 */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const registrar = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        /* sin service worker el sitio sigue funcionando en línea */
      });
    };
    if (document.readyState === "complete") registrar();
    else window.addEventListener("load", registrar, { once: true });
    return () => window.removeEventListener("load", registrar);
  }, []);
  return null;
}
