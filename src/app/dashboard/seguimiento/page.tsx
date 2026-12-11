'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { API_PAQ, lista as listaDe, mensajeError, normEnvio, type EstadoEnvio } from '@/lib/envios';
import EstadoEnvioBadge from '@/components/envios/EstadoEnvioBadge';
import { useEmpresaTipo } from '@/hooks/useEmpresaTipo';
import { IconSearch, IconLink, IconClipboardList, IconX } from '@tabler/icons-react';

interface Envio {
  id: string; nroEnvio: string; clienteNombre: string; estado: EstadoEnvio; fecha: string;
}

export default function SeguimientoPage() {
  const router = useRouter();
  const { tipo, loading: tipoLoading } = useEmpresaTipo();

  const [lista,   setLista]   = useState<Envio[]>([]);
  const [loading, setLoading] = useState(true);
  const [busq,    setBusq]    = useState('');
  const [error,   setError]   = useState<string | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);

  useEffect(() => {
    if (!tipoLoading && tipo !== null && tipo !== 'paqueteria') router.replace('/dashboard');
  }, [tipo, tipoLoading, router]);

  useEffect(() => {
    if (tipo !== 'paqueteria') return;
    api.get(`${API_PAQ}/envios?porPagina=500`)
      .then(r => setLista(listaDe(r.data, 'envios').map(normEnvio)
        .map(e => ({ id: e.id, nroEnvio: e.nroEnvio, clienteNombre: e.clienteNombre, estado: e.estado, fecha: e.fecha }))))
      .catch(err => setError(mensajeError(err, 'No se pudieron cargar los envíos.')))
      .finally(() => setLoading(false));
  }, [tipo]);

  const filtrados = lista.filter(e => {
    const q = busq.toLowerCase();
    return !q || e.nroEnvio.toLowerCase().includes(q) || e.clienteNombre.toLowerCase().includes(q);
  });

  const copiarLink = (nroEnvio: string) => {
    const url = `${window.location.origin}/seguimiento/${encodeURIComponent(nroEnvio)}`;
    if (!navigator.clipboard) { setCopiado(null); setError('Este navegador no permite copiar. El link es: ' + url); return; }
    navigator.clipboard.writeText(url)
      .then(() => setCopiado(nroEnvio))
      .catch(() => setError('No se pudo copiar. El link es: ' + url));
  };

  if (tipoLoading) return <div style={{ padding: '2rem', color: 'var(--text3)' }}><span className="spinner" /> Verificando…</div>;
  if (tipo !== 'paqueteria') return null;

  return (
    <div>
      <div className="section-header">
        <div>
          <h2 className="section-title"><IconSearch size={16} stroke={1.8} aria-hidden="true" className="ico" /> Seguimiento de Envíos</h2>
          <p style={{ fontSize: '.82rem', color: 'var(--text3)', marginTop: '.2rem' }}>
            Links públicos de rastreo por número de seguimiento
          </p>
        </div>
      </div>

      {error && <p className="alert alert-error" role="alert" style={{ marginBottom: '1rem' }}>{error}</p>}
      {copiado && <p className="alert alert-success" role="status" style={{ marginBottom: '1rem' }}>Link de {copiado} copiado.</p>}

      <div className="filter-bar">
        <input className="input" placeholder="Buscar N° seguimiento o cliente…"
          value={busq} onChange={e => setBusq(e.target.value)} />
        {busq && <button className="btn btn-secondary" style={{ fontSize: '.78rem' }} onClick={() => setBusq('')} aria-label="Limpiar búsqueda"><IconX size={14} stroke={2} aria-hidden="true" className="ico" /></button>}
      </div>

      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '.75rem', color: 'var(--text3)', padding: '2rem' }}>
          <span className="spinner" /> Cargando envíos…
        </div>
      ) : filtrados.length === 0 ? (
        <div className="empty-state"><div className="empty-icon"><IconSearch size={44} stroke={1.8} aria-hidden="true" className="ico" /></div><p>Sin envíos con número de seguimiento</p></div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '.4rem' }}>
          {filtrados.filter(e => e.nroEnvio).map(e => (
            <div key={e.id} className="card"
              style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '.75rem 1rem' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--text)', fontSize: '.88rem' }}>{e.nroEnvio}</span>
                  <EstadoEnvioBadge estado={e.estado} />
                </div>
                <p style={{ fontSize: '.78rem', color: 'var(--text3)', marginTop: '.15rem' }}>
                  {e.clienteNombre}{e.fecha && ` · ${e.fecha}`}
                </p>
              </div>
              <div style={{ display: 'flex', gap: '.4rem', flexShrink: 0 }}>
                <a
                  href={`/seguimiento/${encodeURIComponent(e.nroEnvio)}`}
                  target="_blank" rel="noopener noreferrer"
                  className="btn btn-secondary"
                  style={{ fontSize: '.75rem', padding: '.3rem .6rem', textDecoration: 'none' }}>
                  <IconLink size={16} stroke={1.8} aria-hidden="true" className="ico" /> Ver
                </a>
                <button className="btn btn-secondary" style={{ fontSize: '.75rem', padding: '.3rem .6rem' }}
                  onClick={() => copiarLink(e.nroEnvio)}
                  title="Copiar link">
                  <IconClipboardList size={16} stroke={1.8} aria-hidden="true" className="ico" /> Copiar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card" style={{ marginTop: '1.5rem', padding: '1rem 1.25rem', background: 'var(--bg3)' }}>
        <p style={{ fontSize: '.82rem', color: 'var(--text3)', marginBottom: '.4rem', fontWeight: 600 }}>
          <IconLink size={16} stroke={1.8} aria-hidden="true" className="ico" /> Link de seguimiento público
        </p>
        <p style={{ fontSize: '.78rem', color: 'var(--text3)' }}>
          Los clientes pueden rastrear su envío en:{' '}
          <code style={{ color: 'var(--blue)', background: 'var(--bg4)', padding: '.1rem .4rem', borderRadius: 4 }}>
            {typeof window !== 'undefined' ? window.location.origin : ''}/seguimiento/[N°-ENVÍO]
          </code>
        </p>
      </div>
    </div>
  );
}
