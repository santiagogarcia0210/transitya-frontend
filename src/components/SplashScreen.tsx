'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import PatternText from '@/components/ui/PatternText';

/* ── Main component ────────────────────────────────────────────────────── */
export default function SplashScreen() {
  const [visible, setVisible] = useState(false);
  const [hiding,  setHiding]  = useState(false);

  /* ── Show / hide logic tied to Firebase auth ── */
  useEffect(() => {
    if (typeof sessionStorage === 'undefined') return;
    if (sessionStorage.getItem('splash_shown')) return;
    sessionStorage.setItem('splash_shown', '1');
    setVisible(true);

    const MIN_MS    = 900;
    const shownAt   = Date.now();
    let authDone    = false;
    let timerDone   = false;
    let hidingStarted = false;

    const maybeHide = () => {
      if (!authDone || !timerDone || hidingStarted) return;
      hidingStarted = true;
      setHiding(true);
      setTimeout(() => setVisible(false), 700);
    };

    const elapsed   = Date.now() - shownAt;
    const remaining = Math.max(0, MIN_MS - elapsed);
    const t1 = setTimeout(() => { timerDone = true; maybeHide(); }, remaining);

    // Safety cap: hide after 4 s no matter what
    const t2 = setTimeout(() => { authDone = true; timerDone = true; maybeHide(); }, 4000);

    const unsub = onAuthStateChanged(auth, () => {
      authDone = true;
      maybeHide();
    });

    return () => {
      unsub();
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-label="Cargando Transit·Ya"
      style={{
        position: 'fixed', inset: 0, zIndex: 99999,
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        background: 'var(--cobalto)', overflow: 'hidden',
        transition: 'opacity 0.7s ease',
        opacity: hiding ? 0 : 1,
        pointerEvents: hiding ? 'none' : 'all',
      }}
    >
      {/* Foreground content */}
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <SplashLogo />
        <SplashText />
        <SplashBar />
      </div>

      <div style={{
        position: 'absolute', bottom: 24, zIndex: 1,
        fontFamily: 'var(--font)', fontSize: 11,
        color: 'var(--hielo)', letterSpacing: '.06em',
      }}>
        v2.0 · multiempresa
      </div>
    </div>
  );
}

/* ── Sub-components ────────────────────────────────── */
function SplashLogo() {
  const [shown, setShown] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShown(true), 80); return () => clearTimeout(t); }, []);
  return (
    <div style={{
      position: 'relative',
      opacity:   shown ? 1 : 0,
      transform: shown ? 'scale(1) translateY(0)' : 'scale(.7) translateY(20px)',
      transition: 'opacity .6s cubic-bezier(.34,1.56,.64,1), transform .7s cubic-bezier(.34,1.56,.64,1)',
    }}>
      <div style={{
        position: 'absolute', inset: -20, borderRadius: '50%',
        border: '1.5px solid rgba(247,250,253,.45)',
        animation: 'splashRing 2.5s ease-in-out infinite',
      }} />
      <div style={{
        position: 'absolute', inset: -38, borderRadius: '50%',
        border: '1px solid rgba(247,250,253,.25)',
        animation: 'splashRing 2.5s ease-in-out infinite .4s',
      }} />
      <style>{`
        @keyframes splashRing {
          0%,100%{transform:scale(1);opacity:.6}
          50%{transform:scale(1.12);opacity:.2}
        }
        @keyframes splashBarFill {
          0%{width:0%} 80%{width:90%} 100%{width:100%}
        }
        @media(prefers-reduced-motion:reduce){
          *{animation-duration:.01ms!important;animation-iteration-count:1!important}
        }
      `}</style>
      <span style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 120, height: 120, borderRadius: '50%', background: 'var(--nieve)',
        boxShadow: '0 12px 40px rgba(13,27,51,.35)',
      }}>
        <Image
          src="/logo.png"
          alt="Transit·Ya"
          width={96} height={96}
          style={{ objectFit: 'contain', display: 'block' }}
          priority
        />
      </span>
    </div>
  );
}

function SplashText() {
  const [shown, setShown] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShown(true), 300); return () => clearTimeout(t); }, []);
  return (
    <div style={{
      marginTop: 28, textAlign: 'center',
      opacity:   shown ? 1 : 0,
      transform: shown ? 'translateY(0)' : 'translateY(16px)',
      transition: 'opacity .5s ease, transform .5s ease',
    }}>
      <PatternText className="pattern-text--claro" fontSize="1.85rem" tag="span">Transit·Ya</PatternText>
      <div style={{
        fontFamily: 'var(--font)', fontSize: 11, color: 'var(--hielo)',
        marginTop: 6, letterSpacing: '.12em', textTransform: 'uppercase',
      }}>
        Gestión de transporte
      </div>
    </div>
  );
}

function SplashBar() {
  const [shown, setShown] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShown(true), 500); return () => clearTimeout(t); }, []);
  return (
    <div style={{
      width: 140, height: 2,
      background: 'rgba(247,250,253,.3)', borderRadius: 2,
      overflow: 'hidden', marginTop: 48,
      opacity: shown ? 1 : 0,
      transition: 'opacity .3s ease',
    }}>
      <div style={{
        height: '100%',
        background: 'var(--nieve)',
        borderRadius: 2,
        animation: shown ? 'splashBarFill 2s ease-in-out forwards' : 'none',
      }} />
    </div>
  );
}
