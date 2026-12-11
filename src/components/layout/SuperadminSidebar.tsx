'use client';
import type { RefObject } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import {
  IconLayoutDashboard, IconBuilding, IconCreditCard, IconSettings, IconUsers,
  IconSend, IconListDetails, IconArrowLeft, IconLogout, IconShieldCheck,
  type Icon,
} from '@tabler/icons-react';

const LINKS: { href: string; label: string; icon: Icon }[] = [
  { href: '/superadmin/dashboard',      label: 'Dashboard',      icon: IconLayoutDashboard },
  { href: '/superadmin/empresas',       label: 'Empresas',       icon: IconBuilding },
  { href: '/superadmin/pagos',          label: 'Pagos',          icon: IconCreditCard },
  { href: '/superadmin/features',       label: 'Features',       icon: IconSettings },
  { href: '/superadmin/usuarios',       label: 'Usuarios',       icon: IconUsers },
  { href: '/superadmin/comunicaciones', label: 'Comunicaciones', icon: IconSend },
  { href: '/superadmin/logs',           label: 'Logs',           icon: IconListDetails },
];

/**
 * Barra lateral del superadmin: mismo aspecto que la del dashboard (Cobalto, Nieve y Hielo).
 * En escritorio queda fija y abierta; en el celular es el panel deslizable que abre la topbar.
 */
export default function SuperadminSidebar({ abierto = false, panelRef, onCerrar }: {
  abierto?: boolean;
  panelRef?: RefObject<HTMLElement | null>;
  onCerrar?: (devolverFoco?: boolean) => void;
}) {
  const pathname = usePathname();
  const router   = useRouter();

  const logout = async () => { await signOut(auth); router.push('/login'); };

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
        className={`dashboard-sidebar dashboard-sidebar--fija${abierto ? ' is-open' : ''}`}
        aria-label="Menú del superadmin"
        onClick={alTocar}
      >
        <div className="sidebar-logo-area">
          <span className="sidebar-logo-circle">
            <Image src="/icon-192.png" alt="Transit·Ya" width={44} height={44} priority />
          </span>
          <span className="sidebar-logo-text">
            Transit<span style={{ color: 'var(--cyan)' }}>·Ya</span>
          </span>
        </div>

        <div className="sidebar-tipo-row">
          <span className="sidebar-tipo-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <IconShieldCheck size={12} stroke={2} aria-hidden /> Superadmin
          </span>
        </div>

        <nav className="sidebar-nav" aria-label="Secciones">
          {LINKS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(href + '/');
            return (
              <Link key={href} href={href} title={label} aria-current={active ? 'page' : undefined}
                className={`sidebar-nav-link${active ? ' sidebar-nav-active' : ''}`}>
                <Icon size={22} stroke={1.5} className="sidebar-nav-icon" aria-hidden />
                <span className="sidebar-nav-label">{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <Link href="/dashboard" title="Volver al dashboard" className="sidebar-nav-link">
            <IconArrowLeft size={22} stroke={1.5} className="sidebar-nav-icon" aria-hidden />
            <span className="sidebar-nav-label">Volver al dashboard</span>
          </Link>
          <button type="button" title="Cerrar sesión" onClick={logout}
            className="sidebar-nav-link sidebar-nav-btn sidebar-logout">
            <IconLogout size={22} stroke={1.5} className="sidebar-nav-icon" aria-hidden />
            <span className="sidebar-nav-label">Cerrar sesión</span>
          </button>
        </div>
      </aside>
    </>
  );
}
