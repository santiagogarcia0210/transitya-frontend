'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import Sidebar from '@/components/layout/Sidebar';
import Topbar from '@/components/layout/Topbar';
import { useMenuMovil } from '@/hooks/useMenuMovil';
import TrialExpiredModal from '@/components/ui/TrialExpiredModal';

export const dynamic = 'force-dynamic';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [showTrialModal, setShowTrialModal] = useState(false);
  const menu = useMenuMovil();

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (!user) router.push('/login');
    });
    return unsub;
  }, [router]);

  useEffect(() => {
    const handler = () => setShowTrialModal(true);
    window.addEventListener('prueba-vencida', handler);
    return () => window.removeEventListener('prueba-vencida', handler);
  }, []);

  return (
    <div className="dashboard-layout" style={{ minHeight: '100vh', background: 'var(--bg)', position: 'relative' }}>
      <Topbar href="/dashboard" abierto={menu.abierto} onAlternar={menu.alternar} botonRef={menu.botonRef} />
      <Sidebar abierto={menu.abierto} panelRef={menu.panelRef} onCerrar={menu.cerrar} />
      <main className="dashboard-main" style={{ position: 'relative', overflowY: 'auto', minHeight: '100vh' }}>
        {children}
      </main>
      {showTrialModal && <TrialExpiredModal onClose={() => setShowTrialModal(false)} />}
    </div>
  );
}
