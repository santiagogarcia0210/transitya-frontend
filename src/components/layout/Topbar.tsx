'use client';
import Image from 'next/image';
import Link from 'next/link';
import type { RefObject } from 'react';

/**
 * Barra superior del celular: logo y botón hamburguesa que abre el menú lateral.
 * En escritorio no se muestra (solo la barra lateral). Cobalto con texto Nieve (5,4:1).
 */
export default function Topbar({ href, abierto, onAlternar, botonRef, controlsId = 'menu-lateral' }: {
  href: string;
  abierto: boolean;
  onAlternar: () => void;
  botonRef: RefObject<HTMLButtonElement | null>;
  controlsId?: string;
}) {
  return (
    <header className="topbar">
      <Link href={href} className="topbar-brand" aria-label="Transit·Ya, ir al inicio">
        <span className="topbar-logo">
          <Image src="/icon-192.png" alt="" width={36} height={36} priority />
        </span>
        <span className="topbar-name">Transit<span>·Ya</span></span>
      </Link>
      <button
        ref={botonRef}
        type="button"
        className="topbar-toggle"
        aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'}
        aria-expanded={abierto}
        aria-controls={controlsId}
        onClick={onAlternar}
      >
        <span className="topbar-bars" aria-hidden="true"><span /><span /><span /></span>
      </button>
    </header>
  );
}
