'use client';
import Image from 'next/image';

/**
 * Marco de las pantallas públicas (seguimiento de envíos y de viajes): banda Cobalto con el logo,
 * el nombre y el subtítulo; el contenido sube sobre el degradé a Nieve (que ocupa solo una franja sin texto).
 */
export default function PublicShell({ subtitulo, pie, ancho = 520, children }: {
  subtitulo: string;
  pie: string;
  ancho?: number;
  children: React.ReactNode;
}) {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', display: 'flex', flexDirection: 'column' }}>
      <header className="band-hero">
        <span className="band-logo"><Image src="/icon-192.png" alt="" width={64} height={64} priority /></span>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem', fontWeight: 800, color: 'var(--nieve)', margin: 0 }}>Transit·Ya</h1>
        <p className="band-hero-sub">{subtitulo}</p>
      </header>
      <main className="band-pull" style={{ flex: 1 }}>
        <div style={{ width: '100%', maxWidth: ancho, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {children}
        </div>
        <p style={{ color: 'var(--text3)', fontSize: '.78rem', marginTop: 'auto', paddingTop: '2rem', textAlign: 'center' }}>{pie}</p>
      </main>
    </div>
  );
}
