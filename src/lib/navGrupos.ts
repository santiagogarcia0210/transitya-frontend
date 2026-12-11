// Agrupación del menú lateral: lo más usado arriba. Solo ordena y agrupa; qué links puede ver cada rol
// sigue decidiéndolo navAccess.ts (CHOFER_HREFS) y la lista de módulos de cada rubro, Sidebar.tsx.

export type Grupo<T extends { href: string }> = { titulo: string; links: T[] };

// Orden del grupo "Principal" (solo aparecen los que el usuario puede ver).
export const PRINCIPALES_ADMIN: readonly string[] = [
  '/dashboard', '/dashboard/registro', '/dashboard/beneficiarios', '/dashboard/asistencia',
  '/dashboard/egresos', '/dashboard/ingresos', '/dashboard/remitos',
];
export const PRINCIPALES_CHOFER: readonly string[] = [
  '/dashboard', '/dashboard/mi-ruta', '/dashboard/asistencia', '/dashboard/egresos', '/dashboard/remitos',
];

// Beneficiarios no estaba en el menú (solo se llegaba desde las planillas): se suma para los rubros que ya lo usan.
export const TIPOS_CON_BENEFICIARIOS: ReadonlySet<string> = new Set(['transporte_escolar', 'transporte_especial']);

export const TITULO_GESTION: Readonly<Record<string, string>> = {
  transporte_escolar: 'Gestión', transporte_especial: 'Gestión', paqueteria: 'Paquetería', traslado: 'Traslados',
};

/** Principal (en el orden pedido) + módulos del rubro + el resto, sin repetir ningún link ni perder ninguno. */
export function armarGrupos<T extends { href: string }>(
  pool: T[], principales: readonly string[], gestion: T[], tituloGestion: string,
): Grupo<T>[] {
  const porHref = new Map(pool.map(l => [l.href, l] as const));
  const top = principales.map(h => porHref.get(h)).filter((l): l is T => !!l);
  const enTop = new Set(top.map(l => l.href));
  const gest = gestion.filter(l => !enTop.has(l.href));
  const usados = new Set([...enTop, ...gest.map(l => l.href)]);
  const resto = pool.filter(l => !usados.has(l.href));
  return [
    { titulo: 'Principal', links: top },
    { titulo: tituloGestion, links: gest },
    { titulo: 'General', links: resto },
  ].filter(g => g.links.length > 0);
}
