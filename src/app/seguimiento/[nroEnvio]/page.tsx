'use client';
import { use, useEffect, useState } from 'react';
import PublicShell from '@/components/PublicShell';
import {
  IconClock, IconTruck, IconCircleCheck, IconCircleX, IconPackage, IconUser, IconBike,
  IconMapPin, IconCalendar, IconListDetails, type Icon,
} from '@tabler/icons-react';

interface HistorialItem {
  estado: string;
  fecha: string;
  hora?: string;
  nota?: string;
}

interface EnvioData {
  nroEnvio: string;
  descripcion: string;
  cliente: string;
  repartidor: string;
  direccionEntrega: string;
  estadoActual: string;
  fecha: string;
  historial: HistorialItem[];
}

// Cada estado se reconoce por su ícono y su nombre, además del color (que ya no es el único indicador).
type Tono = 'amber' | 'blue' | 'green' | 'red' | 'gray';
const COLOR_TONO: Record<Tono, string> = {
  amber: 'var(--amber)', blue: 'var(--cobalto)', green: 'var(--green)', red: 'var(--red)', gray: 'var(--text2)',
};
const ESTADOS: Record<string, { tono: Tono; Icon: Icon }> = {
  Pendiente:       { tono: 'amber', Icon: IconClock },
  'En camino':     { tono: 'blue',  Icon: IconTruck },
  Entregado:       { tono: 'green', Icon: IconCircleCheck },
  'No entregado':  { tono: 'red',   Icon: IconCircleX },
};
const ESTADO_DEFECTO: { tono: Tono; Icon: Icon } = { tono: 'gray', Icon: IconPackage };

function formatFecha(f: string): string {
  if (!f) return '';
  const d = new Date(f);
  if (isNaN(d.getTime())) return f;
  return d.toLocaleDateString('es-AR', { day:'2-digit', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit' });
}

export default function SeguimientoPage({ params }: { params: Promise<{ nroEnvio: string }> }) {
  const { nroEnvio: paramNro } = use(params);
  const [busqueda,  setBusqueda]  = useState(decodeURIComponent(paramNro || ''));
  const [envio,     setEnvio]     = useState<EnvioData | null>(null);
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');

  useEffect(() => {
    if (paramNro && paramNro !== 'search') {
      buscar(decodeURIComponent(paramNro));
    }
  }, [paramNro]);

  const buscar = async (nro?: string) => {
    const q = (nro ?? busqueda).trim();
    if (!q) return;
    setLoading(true); setError(''); setEnvio(null);
    try {
      const res = await fetch(`/api/seguimiento/${encodeURIComponent(q)}`);
      if (!res.ok) {
        if (res.status === 404) { setError(`No se encontró el envío "${q}".`); }
        else { setError('Error al consultar el seguimiento. Intentá de nuevo.'); }
        return;
      }
      const data = await res.json();
      setEnvio(data);
    } catch {
      setError('Error de conexión. Verificá tu conexión a internet.');
    } finally {
      setLoading(false);
    }
  };

  const estadoInfo = envio ? (ESTADOS[envio.estadoActual] ?? ESTADO_DEFECTO) : null;

  return (
    <PublicShell subtitulo="Seguimiento de envíos" pie="Transit·Ya · Seguimiento de envíos">
      {/* Buscador */}
      <div className="card" style={{ padding: '1rem' }}>
        <div style={{ display: 'flex', gap: '.5rem' }}>
          <input
            className="input"
            aria-label="Número de seguimiento"
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && buscar()}
            placeholder="Número de seguimiento (ej: PKT-20250601-1234)"
            style={{ flex: 1 }}
          />
          <button type="button" className="btn btn-primary" onClick={() => buscar()} disabled={loading}>
            {loading ? '…' : 'Buscar'}
          </button>
        </div>
      </div>

      {/* Error */}
      {error && <div className="alert alert-error" role="alert">{error}</div>}

      {/* Resultado */}
      {envio && estadoInfo && (
        <>
          {/* Card estado actual */}
          <div className="card" style={{ borderColor: COLOR_TONO[estadoInfo.tono], borderWidth: 2 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '.75rem', marginBottom: '1rem' }}>
              <div>
                <p style={{ color: 'var(--text2)', fontSize: '.78rem', marginBottom: '.2rem' }}>N° de seguimiento</p>
                <p style={{ color: 'var(--text)', fontFamily: 'var(--font-display)', fontVariantNumeric: 'tabular-nums', fontSize: '1.05rem', fontWeight: 800 }}>{envio.nroEnvio}</p>
              </div>
              <span className={`badge badge-${estadoInfo.tono} badge--ico`} style={{ fontSize: '.82rem' }}>
                <estadoInfo.Icon size={15} stroke={2} aria-hidden /> {envio.estadoActual}
              </span>
            </div>

            {/* Info del envío */}
            <div style={{ display: 'grid', gap: '.7rem' }}>
              {([
                [IconPackage,  'Descripción', envio.descripcion],
                [IconUser,     'Cliente',     envio.cliente],
                [IconBike,     'Repartidor',  envio.repartidor],
                [IconMapPin,   'Destino',     envio.direccionEntrega],
                [IconCalendar, 'Fecha',       envio.fecha ? formatFecha(envio.fecha) : ''],
              ] as [Icon, string, string][]).filter(([,,v]) => v).map(([Ico, label, val]) => (
                <div key={label} style={{ display: 'flex', gap: '.75rem', alignItems: 'flex-start' }}>
                  <Ico size={18} stroke={1.7} aria-hidden style={{ flexShrink: 0, marginTop: '.1rem', color: 'var(--cobalto)' }} />
                  <div>
                    <p style={{ color: 'var(--text2)', fontSize: '.74rem', marginBottom: '.1rem' }}>{label}</p>
                    <p style={{ color: 'var(--text)', fontSize: '.9rem' }}>{String(val)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Timeline historial */}
          {envio.historial && envio.historial.length > 0 && (
            <div className="card">
              <p style={{ color: 'var(--text)', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '.95rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '.5rem' }}>
                <IconListDetails size={18} stroke={1.8} aria-hidden style={{ color: 'var(--cobalto)' }} /> Historial del envío
              </p>
              <div style={{ position: 'relative' }}>
                {/* Línea vertical */}
                <div style={{ position: 'absolute', left: 11, top: 12, bottom: 12, width: 2, background: 'var(--cielo)' }} />

                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {[...envio.historial].reverse().map((h, i) => {
                    const info = ESTADOS[h.estado] ?? ESTADO_DEFECTO;
                    const color = COLOR_TONO[info.tono];
                    const isLast = i === 0;
                    return (
                      <div key={i} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start', position: 'relative', zIndex: 1 }}>
                        {/* Punto */}
                        <div style={{
                          width: 24, height: 24, borderRadius: '50%', flexShrink: 0,
                          background: isLast ? color : 'var(--hielo)',
                          border: `2px solid ${isLast ? color : 'var(--cielo)'}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}>
                          {isLast && <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--nieve)' }} />}
                        </div>
                        <div style={{ flex: 1, paddingTop: '.15rem' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem', color: isLast ? color : 'var(--text)', fontWeight: 600, fontSize: '.88rem' }}>
                            <info.Icon size={16} stroke={1.9} aria-hidden /> {h.estado}
                          </span>
                          {(h.fecha || h.hora) && (
                            <p style={{ color: 'var(--text2)', fontSize: '.76rem', marginTop: '.15rem' }}>
                              {formatFecha(h.fecha || '')}{h.hora && ` · ${h.hora}`}
                            </p>
                          )}
                          {h.nota && <p style={{ color: 'var(--text2)', fontSize: '.84rem', marginTop: '.2rem' }}>{h.nota}</p>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </PublicShell>
  );
}
