// Fuente única de verdad: hrefs accesibles para rol 'chofer'.
// El menú lateral (escritorio y celular) deriva de este Set — nunca duplicar esta lógica.
// Para agregar/quitar rutas del chofer: editar SOLO aquí.
export const CHOFER_HREFS: ReadonlySet<string> = new Set([
  '/dashboard',
  '/dashboard/asistencia',
  '/dashboard/mi-ruta',
  '/dashboard/egresos',
  '/dashboard/remitos',
  '/dashboard/reportes-km',
  '/dashboard/vencimientos',
]);

// Rutas que el chofer suma según el rubro de la empresa. Solo paquetería suma "Mis viajes"; para escolar,
// especial, traslado (o mientras el rubro no cargó) el chofer ve exactamente CHOFER_HREFS, como siempre.
export const CHOFER_HREFS_POR_TIPO: Readonly<Record<string, ReadonlySet<string>>> = {
  paqueteria: new Set(['/dashboard/mis-viajes']),
};

/** Lo que puede ver el chofer de una empresa de este rubro. */
export function hrefsChofer(tipo: string | null | undefined): ReadonlySet<string> {
  const extra = tipo ? CHOFER_HREFS_POR_TIPO[tipo] : undefined;
  return extra ? new Set([...CHOFER_HREFS, ...extra]) : CHOFER_HREFS;
}

/**
 * Links del menú del chofer: `pool` (lo permitido, en el orden de `items`) y `delRubro` (lo que suma el rubro,
 * que va en su propio grupo). Para los rubros sin extras, `pool` es el mismo de siempre y `delRubro` queda vacío.
 */
export function linksChofer<T extends { href: string }>(items: T[], tipo: string | null | undefined): { pool: T[]; delRubro: T[] } {
  const permitidos = hrefsChofer(tipo);
  const pool = items.filter(l => permitidos.has(l.href));
  return { pool, delRubro: pool.filter(l => !CHOFER_HREFS.has(l.href)) };
}
