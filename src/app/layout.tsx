import type { Metadata, Viewport } from 'next';
import { Manrope, Poppins } from 'next/font/google';
import './globals.css';
import SplashScreen from '@/components/SplashScreen';

// Manrope: títulos, encabezados, números destacados y mensajes principales.
// Poppins: párrafos, botones, formularios, tablas y navegación.
const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap' });
const poppins = Poppins({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-poppins', display: 'swap' });

export const metadata: Metadata = {
  title:       'Transit·Ya',
  description: 'Sistema multi-tenant de gestión de transporte: transporte especial, paquetería y traslados.',
  icons: {
    icon: [
      { url: '/icon-32.png',  sizes: '32x32',   type: 'image/png' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  width:        'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor:   '#2563C9',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${manrope.variable} ${poppins.variable}`}>
      <body style={{ margin: 0, minHeight: '100vh', background: 'var(--bg)', color: 'var(--text)', fontFamily: 'var(--font)' }}>
        <SplashScreen />
        {children}
      </body>
    </html>
  );
}
