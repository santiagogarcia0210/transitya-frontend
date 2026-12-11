'use client';
import { useMemo, useState, type RefObject } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { useRouter } from 'next/navigation';
import { useEmpresaTipo } from '@/hooks/useEmpresaTipo';
import { useUserRol } from '@/hooks/useUserRol';
import { linksChofer } from '@/lib/navAccess';
import { armarGrupos, PRINCIPALES_ADMIN, PRINCIPALES_CHOFER, TIPOS_CON_BENEFICIARIOS, TITULO_GESTION, type Grupo } from '@/lib/navGrupos';
import MiEmpresaModal from '@/components/MiEmpresaModal';
import {
  IconHome, IconUsers, IconUser, IconClipboardList, IconClipboardCheck,
  IconTrendingDown, IconTrendingUp, IconReceipt, IconChartBar,
  IconCalendarStats, IconSettings, IconFileDescription,
  IconArrowsTransferUp, IconFolderOpen, IconCreditCard,
  IconPackage, IconBike, IconMap, IconSearch, IconCar, IconTruck,
  IconMapPin, IconBuilding, IconLogout, IconChecklist, IconFolders, IconFileInvoice, IconListDetails, IconMail, IconUsersGroup,
  type Icon,
} from '@tabler/icons-react';

/* ── Tipos ───────────────────────────────────────────────────────────── */

type LinkItem = { href: string; label: string; icon: Icon };

/* ── Módulos ─────────────────────────────────────────────────────────── */

const UNIVERSAL: LinkItem[] = [
  { href: '/dashboard',               label: 'Inicio',        icon: IconHome },
  { href: '/dashboard/registro',      label: 'Registro',      icon: IconUsers },
  { href: '/dashboard/asistencia',    label: 'Asistencia',    icon: IconClipboardList },
  { href: '/dashboard/egresos',       label: 'Egresos',       icon: IconTrendingDown },
  { href: '/dashboard/ingresos',      label: 'Ingresos',      icon: IconTrendingUp },
  { href: '/dashboard/remitos',       label: 'Remitos',       icon: IconReceipt },
  { href: '/dashboard/reportes-km',   label: 'Reportes KM',   icon: IconChartBar },
  { href: '/dashboard/vencimientos',  label: 'Vencimientos',  icon: IconCalendarStats },
  { href: '/dashboard/correo',        label: 'Correo',        icon: IconMail },
  { href: '/dashboard/administrador', label: 'Administrador', icon: IconSettings },
];

const ESCOLAR_EXTRAS: LinkItem[] = [
  { href: '/dashboard/panel-admin',        label: 'Panel administrativo', icon: IconChecklist },
  { href: '/dashboard/legajos',            label: 'Carpeta pacientes',  icon: IconFolders },
  { href: '/dashboard/requisitos-os',      label: 'Requisitos OS',      icon: IconListDetails },
  { href: '/dashboard/presupuestos',       label: 'Presupuestos',       icon: IconFileInvoice },
  { href: '/dashboard/planilla-incluir',   label: 'Planilla Incluir',   icon: IconClipboardCheck },
  { href: '/dashboard/dj-esc107',          label: 'DJ ESC 107',       icon: IconFileDescription },
  { href: '/dashboard/cambio-transporte',  label: 'Cambio Transporte',  icon: IconArrowsTransferUp },
  { href: '/dashboard/presentacion-docs',  label: 'Presentación Docs',  icon: IconFolderOpen },
  { href: '/dashboard/facturacion',        label: 'Facturación',        icon: IconCreditCard },
];

// Pool completo para el chofer: UNIVERSAL + mi-ruta + mis-viajes (no están en ninguna lista admin).
// Filtrado por navAccess.ts (CHOFER_HREFS y lo que suma cada rubro) — no editar la lista de acceso aquí.
const ALL_SIDEBAR_ITEMS: LinkItem[] = [
  ...UNIVERSAL,
  { href: '/dashboard/mi-ruta', label: 'Mi ruta', icon: IconMapPin },
  { href: '/dashboard/mis-viajes', label: 'Mis viajes', icon: IconTruck },
];

const TYPE_EXTRAS: Record<string, LinkItem[]> = {
  transporte_escolar:  ESCOLAR_EXTRAS,
  transporte_especial: ESCOLAR_EXTRAS,
  paqueteria: [
    { href: '/dashboard/envios',                 label: 'Envíos',       icon: IconPackage },
    { href: '/dashboard/clientes',               label: 'Clientes',     icon: IconUser },
    { href: '/dashboard/repartidores',           label: 'Repartidores', icon: IconBike },
    { href: '/dashboard/rutas',                  label: 'Rutas',        icon: IconMap },
    { href: '/dashboard/seguimiento',            label: 'Seguimiento',  icon: IconSearch },
    { href: '/dashboard/facturacion-paqueteria', label: 'Facturación',  icon: IconCreditCard },
  ],
  traslado: [
    { href: '/dashboard/viajes',               label: 'Viajes',      icon: IconCar },
    { href: '/dashboard/pasajeros',            label: 'Pasajeros',   icon: IconUsers },
    { href: '/dashboard/choferes-traslado',    label: 'Choferes',    icon: IconUser },
    { href: '/dashboard/reservas',             label: 'Reservas',    icon: IconCalendarStats },
    { href: '/dashboard/facturacion-traslado', label: 'Facturación', icon: IconCreditCard },
    { href: '/dashboard/seguimiento-traslado', label: 'Seguimiento', icon: IconSearch },
  ],
};

/* ── Agrupación: lo más usado va arriba (la lógica está en lib/navGrupos.ts) ── */
const BENEFICIARIOS: LinkItem = { href: '/dashboard/beneficiarios', label: 'Beneficiarios', icon: IconUsersGroup };

/* ── Componente ─────────────────────────────────────────────────────── */

export default function Sidebar({ abierto = false, panelRef, onCerrar }: {
  abierto?: boolean;                                   // menú del celular abierto
  panelRef?: RefObject<HTMLElement | null>;
  onCerrar?: (devolverFoco?: boolean) => void;
}) {
  const pathname = usePathname();
  const router   = useRouter();
  const { tipo, loading: tipoLoading } = useEmpresaTipo();
  const { rol }                         = useUserRol();
  const [showEmpresa, setShowEmpresa]   = useState(false);

  const esChofer = rol === 'chofer';

  const grupos = useMemo<Grupo<LinkItem>[]>(() => {
    if (esChofer) {
      // Sin extras del rubro (escolar, especial, traslado) delRubro queda vacío: el mismo menú de siempre.
      const { pool, delRubro } = linksChofer(ALL_SIDEBAR_ITEMS, tipo);
      return armarGrupos(pool, PRINCIPALES_CHOFER, delRubro, delRubro.length ? (TITULO_GESTION[tipo || ''] ?? 'Gestión') : 'General');
    }
    const extras: LinkItem[] = (tipo ? TYPE_EXTRAS[tipo] : undefined) ?? [];
    const conBenef = tipo && TIPOS_CON_BENEFICIARIOS.has(tipo) ? [BENEFICIARIOS] : [];
    const pool = [...UNIVERSAL, ...conBenef, ...extras];
    return armarGrupos(pool, PRINCIPALES_ADMIN, extras, TITULO_GESTION[tipo || ''] ?? 'Gestión');
  }, [tipo, esChofer]);

  const handleLogout = async () => {
    await signOut(auth);
    router.push('/login');
  };

  // En el celular, tocar un link cierra el menú; tocar un botón (Mi empresa, Cerrar sesión) también,
  // pero sin devolver el foco al botón de la topbar (el modal toma el foco).
  const alTocar = (e: React.MouseEvent<HTMLElement>) => {
    if (!onCerrar) return;
    const t = e.target as HTMLElement;
    if (t.closest('a')) onCerrar(true);
    else if (t.closest('button')) onCerrar(false);
  };

  return (
    <>
      {abierto && onCerrar && <div className="menu-overlay" onClick={() => onCerrar(true)} aria-hidden="true" />}
      <aside
        id="menu-lateral"
        ref={panelRef}
        className={`dashboard-sidebar${abierto ? ' is-open' : ''}`}
        aria-label="Menú principal"
        onClick={alTocar}
      >

        {/* Logo sobre círculo Nieve */}
        <div className="sidebar-logo-area">
          <span className="sidebar-logo-circle">
            <Image src="/icon-192.png" alt="Transit·Ya" width={44} height={44} priority />
          </span>
          <span className="sidebar-logo-text">
            Transit<span style={{ color: 'var(--cyan)' }}>·Ya</span>
          </span>
        </div>

        {/* Tipo badge */}
        {!tipoLoading && tipo && (
          <div className="sidebar-tipo-row">
            <span className="sidebar-tipo-badge">
              {tipo.replace(/_/g, ' ')}
            </span>
          </div>
        )}

        {/* Nav */}
        <nav className="sidebar-nav" aria-label="Secciones">
          {tipoLoading ? (
            Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="sidebar-skeleton" style={{ opacity: Math.max(0.08, 1 - i * 0.12) }} />
            ))
          ) : (
            grupos.map((g, gi) => (
              <div key={g.titulo} role="group" aria-label={g.titulo}>
                {gi > 0 && <div className="sidebar-divider" />}
                <span className="sidebar-section-label">{g.titulo}</span>
                {g.links.map(link => {
                  const active = pathname === link.href;
                  const Icon   = link.icon;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      title={link.label}
                      aria-current={active ? 'page' : undefined}
                      className={`sidebar-nav-link${active ? ' sidebar-nav-active' : ''}`}
                    >
                      <Icon size={22} stroke={1.5} className="sidebar-nav-icon" aria-hidden />
                      <span className="sidebar-nav-label">{link.label}</span>
                    </Link>
                  );
                })}
              </div>
            ))
          )}
        </nav>

        {/* Footer */}
        <div className="sidebar-footer">
          {!esChofer && (
            <button
              type="button"
              title="Mi empresa"
              className="sidebar-nav-link sidebar-nav-btn"
              onClick={() => setShowEmpresa(true)}
            >
              <IconBuilding size={22} stroke={1.5} className="sidebar-nav-icon" aria-hidden />
              <span className="sidebar-nav-label">Mi empresa</span>
            </button>
          )}
          <button
            type="button"
            title="Cerrar sesión"
            className="sidebar-nav-link sidebar-nav-btn sidebar-logout"
            onClick={handleLogout}
          >
            <IconLogout size={22} stroke={1.5} className="sidebar-nav-icon" aria-hidden />
            <span className="sidebar-nav-label">Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {showEmpresa && <MiEmpresaModal onClose={() => setShowEmpresa(false)} />}
    </>
  );
}
