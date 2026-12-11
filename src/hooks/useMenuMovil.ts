'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Menú lateral deslizable del celular (lo comparten el dashboard y el superadmin).
 *  · Cierra con Esc, al tocar el fondo (el overlay llama a `cerrar`), al tocar un link y al cambiar de ruta.
 *  · Al abrir manda el foco al primer ítem; al cerrar lo devuelve al botón de la topbar.
 *  · Mientras está abierto el Tab queda dentro del panel (y del botón) y la página de atrás no scrollea.
 *  · "Abierto" se deriva de la ruta en la que se abrió: cambiar de página lo cierra solo, sin efectos.
 * En escritorio nunca se abre (el botón no se ve) y si se agranda la ventana se cierra.
 */
export function useMenuMovil() {
  const pathname = usePathname();
  const [abiertoEn, setAbiertoEn] = useState<string | null>(null);
  const abierto = abiertoEn === pathname;
  const panelRef = useRef<HTMLElement | null>(null);
  const botonRef = useRef<HTMLButtonElement | null>(null);

  const alternar = useCallback(() => setAbiertoEn(prev => (prev === pathname ? null : pathname)), [pathname]);
  const cerrar = useCallback((devolverFoco = true) => {
    setAbiertoEn(null);
    if (devolverFoco) botonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!abierto) return;
    panelRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); cerrar(true); return; }
      if (e.key !== 'Tab') return;
      const items = [botonRef.current, ...Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])]
        .filter((el): el is HTMLElement => !!el && el.getClientRects().length > 0);
      if (!items.length) return;
      const primero = items[0], ultimo = items[items.length - 1];
      const activo = document.activeElement;
      if (e.shiftKey && (activo === primero || !items.includes(activo as HTMLElement))) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && (activo === ultimo || !items.includes(activo as HTMLElement))) { e.preventDefault(); primero.focus(); }
    };
    document.addEventListener('keydown', onKey);

    const movil = window.matchMedia('(max-width: 768px)');
    const overflowPrevio = document.body.style.overflow;
    if (movil.matches) document.body.style.overflow = 'hidden';
    const alCambiar = () => { if (!movil.matches) setAbiertoEn(null); };
    movil.addEventListener('change', alCambiar);

    return () => {
      document.removeEventListener('keydown', onKey);
      movil.removeEventListener('change', alCambiar);
      document.body.style.overflow = overflowPrevio;
    };
  }, [abierto, cerrar]);

  return { abierto, alternar, cerrar, panelRef, botonRef };
}
