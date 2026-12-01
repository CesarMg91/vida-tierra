import type { Metadata } from "next";
import { WifiOff } from "lucide-react";
import { createPageMetadata } from "../../lib/site";
import PaginasGuardadas from "./PaginasGuardadas";
import estilos from "./sin-conexion.module.css";

const description = "No hay conexión a internet. Puedes seguir leyendo las páginas que ya abriste en este dispositivo.";

export const metadata: Metadata = {
  ...createPageMetadata({ title: "Sin conexión", description, pathname: "/sin-conexion" }),
  // Página técnica del service worker: nunca debe aparecer en buscadores.
  robots: { index: false, follow: false },
};

export default function SinConexionPage() {
  return (
    <div className="page-shell">
      <header className="portal-hero compact">
        <p className="eyebrow">Lectura sin conexión</p>
        <h1>
          <WifiOff aria-hidden="true" className={estilos.icono} /> No hay conexión
        </h1>
        <p>
          Esta página aún no se guardó en tu dispositivo. Las investigaciones que ya abriste siguen disponibles y la búsqueda
          funciona si la usaste antes. Vuelve a intentarlo cuando recuperes la conexión.
        </p>
      </header>
      <PaginasGuardadas />
    </div>
  );
}
