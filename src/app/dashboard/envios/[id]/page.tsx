'use client';
// Detalle de un viaje para administración: todo lo que cargó el chofer (hitos, horarios, km, fotos de remitos,
// combustible, adelantos y tickets) con los totales, y el estado de facturación.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import api from '@/lib/api';
import { useEmpresaTipo } from '@/hooks/useEmpresaTipo';
import {
  IconArrowLeft, IconPackage, IconRoad, IconClock, IconGasStation, IconCash, IconReceipt, IconCamera, IconPhoto,
  IconFileInvoice, IconTrash, IconRefresh, IconListDetails,
} from '@tabler/icons-react';
import {
  API_PAQ, HITOS, HITO_DESCRIPCION, ESTADO_LABEL, type Envio, normEnvio, normalizarEstado, mensajeError, fmtPesos, fmtFechaHora,
} from '@/lib/envios';
import EstadoEnvioBadge from '@/components/envios/EstadoEnvioBadge';

interface Registro {
  id: string; tipo: 'remito' | 'combustible' | 'adelanto' | 'ticket'; monto: number; litros: number; nota: string;
  fotoUrl: string; capturadoEn: string; creadoEn: string; creadoPor: string; choferNombre: string; anulado: boolean; anuladoPor?: string;
}
interface Totales { combustible: number; litros: number; adelantos: number; tickets: number; remitos: number; gastos: number; cantidad: number }
interface Factura { id: string; nroFactura: string; tipoFactura: string; fecha: string; total: number; estado: string; caeExterno: string; nroComprobanteExterno: string }

const LABEL_REG: Record<Registro['tipo'], string> = { remito: 'Remito', combustible: 'Combustible', adelanto: 'Adelanto', ticket: 'Ticket' };
const ICONO_REG = { remito: IconCamera, combustible: IconGasStation, adelanto: IconCash, ticket: IconReceipt };
const H3: React.CSSProperties = { fontSize: '1rem', fontWeight: 700, color: 'var(--text)', marginBottom: '.75rem', display: 'flex', alignItems: 'center', gap: '.4rem' };
const DT: React.CSSProperties = { fontSize: '.78rem', color: 'var(--text2)' };
const DD: React.CSSProperties = { margin: 0, fontSize: '.92rem', color: 'var(--text)', fontWeight: 600 };

export default function DetalleEnvioPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { tipo, loading: tipoLoading } = useEmpresaTipo();
  const [envio, setEnvio] = useState<Envio | null>(null);
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [totales, setTotales] = useState<Totales | null>(null);
  const [factura, setFactura] = useState<Factura | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    if (!tipoLoading && tipo !== null && tipo !== 'paqueteria') router.replace('/dashboard');
  }, [tipo, tipoLoading, router]);

  const cargar = useCallback(async () => {
    setError(null);
    try {
      const r = await api.get(`${API_PAQ}/envios/${id}/detalle`);
      const d = r.data as { envio: Record<string, unknown>; registros: Registro[]; totales: Totales; factura: Factura | null };
      setEnvio(normEnvio(d.envio)); setRegistros(d.registros || []); setTotales(d.totales); setFactura(d.factura);
    } catch (err) { setError(mensajeError(err, 'No se pudo cargar el viaje.')); }
    setCargando(false);
  }, [id]);
  useEffect(() => { if (tipo === 'paqueteria' && id) { const t = window.setTimeout(cargar, 0); return () => window.clearTimeout(t); } }, [tipo, id, cargar]);

  const anular = async (r: Registro) => {
    if (!window.confirm(`¿Anular ${LABEL_REG[r.tipo].toLowerCase()}${r.monto ? ` de ${fmtPesos(r.monto)}` : ''}? Deja de sumar en los totales.`)) return;
    try { await api.delete(`${API_PAQ}/envios/${id}/registros/${r.id}`); await cargar(); }
    catch (err) { setError(mensajeError(err, 'No se pudo anular el registro.')); }
  };

  if (tipoLoading || cargando) return <div style={{ padding: '2rem', color: 'var(--text2)' }}><span className="spinner" /> Cargando…</div>;
  if (tipo !== 'paqueteria') return null;

  const pendienteFacturar = !!envio && envio.estado === 'entregado' && !envio.facturado;

  return (
    <div style={{ maxWidth: 980 }}>
      <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        <Link href="/dashboard/envios" className="btn btn-secondary"><IconArrowLeft size={18} stroke={1.8} aria-hidden="true" className="ico" /> Envíos</Link>
        <button className="btn btn-secondary" onClick={cargar}><IconRefresh size={16} stroke={1.8} aria-hidden="true" className="ico" /> Actualizar</button>
      </div>
      {error && <p className="alert alert-error" role="alert" style={{ marginBottom: '1rem' }}>{error}</p>}
      {!envio ? null : (
        <>
          <div className="card" style={{ padding: '1.25rem', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <h2 className="section-title" style={{ margin: 0 }}><IconPackage size={18} stroke={1.8} aria-hidden="true" className="ico" /> {envio.nroEnvio}</h2>
              <EstadoEnvioBadge estado={envio.estado} />
              {envio.facturado ? <span className="badge badge-green">Facturado</span> : pendienteFacturar ? <span className="badge badge-amber">Pendiente de facturación</span> : null}
            </div>
            <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '.75rem 1.25rem', margin: '1rem 0 0' }}>
              <div><dt style={DT}>Cliente</dt><dd style={DD}>{envio.clienteNombre || '-'}</dd></div>
              <div><dt style={DT}>Chofer</dt><dd style={DD}>{envio.repartidorNombre || 'Sin asignar'}</dd></div>
              <div><dt style={DT}>Origen</dt><dd style={DD}>{envio.direccionOrigen || '-'}</dd></div>
              <div><dt style={DT}>Destino</dt><dd style={DD}>{[envio.direccionDestino, envio.localidadDestino].filter(Boolean).join(', ') || '-'}</dd></div>
              <div><dt style={DT}>Carga</dt><dd style={DD}>{[envio.descripcion, envio.bultos ? `${envio.bultos} bultos` : '', envio.pesoKg ? `${envio.pesoKg} kg` : ''].filter(Boolean).join(', ') || '-'}</dd></div>
              <div><dt style={DT}>Precio del viaje</dt><dd style={{ ...DD, fontFamily: 'var(--font-display)' }}>{envio.precio ? fmtPesos(envio.precio) : '-'}</dd></div>
              <div><dt style={DT}>Fecha</dt><dd style={DD}>{envio.fecha || '-'}</dd></div>
            </dl>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
            <section className="card" style={{ padding: '1.25rem' }} aria-labelledby="t-hitos">
              <h3 id="t-hitos" style={H3}><IconClock size={18} stroke={1.8} aria-hidden="true" className="ico" /> Hitos</h3>
              <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '.6rem' }}>
                {HITOS.map(h => {
                  const m = envio.hitos[h];
                  return (
                    <li key={h} style={{ display: 'flex', gap: '.5rem', alignItems: 'baseline', flexWrap: 'wrap' }}>
                      <span className={`badge ${m ? 'badge-green' : 'badge-gray'}`}>{HITO_DESCRIPCION[h]}</span>
                      <span style={{ fontSize: '.88rem', color: m ? 'var(--text)' : 'var(--text2)' }}>
                        {m ? `${fmtFechaHora(m.fecha)}${m.usuario ? `, ${m.usuario}` : ''}` : 'Sin marcar'}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </section>
            <section className="card" style={{ padding: '1.25rem' }} aria-labelledby="t-op">
              <h3 id="t-op" style={H3}><IconRoad size={18} stroke={1.8} aria-hidden="true" className="ico" /> Horarios y km</h3>
              <dl style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.6rem 1rem', margin: 0 }}>
                <div><dt style={DT}>Carga</dt><dd style={DD}>{envio.horarios.cargaInicio ? `${fmtFechaHora(envio.horarios.cargaInicio)} a ${envio.horarios.cargaFin ? fmtFechaHora(envio.horarios.cargaFin).slice(-5) : '?'}` : '-'}</dd></div>
                <div><dt style={DT}>Descarga</dt><dd style={DD}>{envio.horarios.descargaInicio ? `${fmtFechaHora(envio.horarios.descargaInicio)} a ${envio.horarios.descargaFin ? fmtFechaHora(envio.horarios.descargaFin).slice(-5) : '?'}` : '-'}</dd></div>
                <div><dt style={DT}>Km inicial / final</dt><dd style={DD}>{envio.km.inicial ?? '-'} / {envio.km.final ?? '-'}</dd></div>
                <div><dt style={DT}>Recorrido</dt><dd style={DD}>{envio.km.recorrido != null ? `${envio.km.recorrido} km` : '-'}</dd></div>
              </dl>
            </section>
          </div>

          {totales && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '.75rem', marginBottom: '1rem' }}>
              <div className="stat-card"><p className="stat-label">Combustible</p><p className="stat-value" style={{ fontSize: '1.4rem' }}>{fmtPesos(totales.combustible)}</p><p className="stat-sub">{totales.litros} litros</p></div>
              <div className="stat-card"><p className="stat-label">Adelantos</p><p className="stat-value" style={{ fontSize: '1.4rem' }}>{fmtPesos(totales.adelantos)}</p></div>
              <div className="stat-card"><p className="stat-label">Tickets</p><p className="stat-value" style={{ fontSize: '1.4rem' }}>{fmtPesos(totales.tickets)}</p></div>
              <div className="stat-card"><p className="stat-label">Gastos (combustible + tickets)</p><p className="stat-value" style={{ fontSize: '1.4rem' }}>{fmtPesos(totales.gastos)}</p></div>
              <div className="stat-card"><p className="stat-label">Fotos de remitos</p><p className="stat-value" style={{ fontSize: '1.4rem' }}>{totales.remitos}</p></div>
            </div>
          )}

          <section className="card" style={{ padding: '1.25rem', marginBottom: '1rem' }} aria-labelledby="t-reg">
            <h3 id="t-reg" style={H3}><IconListDetails size={18} stroke={1.8} aria-hidden="true" className="ico" /> Fotos y gastos cargados</h3>
            {registros.length === 0 ? <p style={{ fontSize: '.88rem', color: 'var(--text2)' }}>El chofer todavía no cargó nada en este viaje.</p> : (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '.5rem' }}>
                {registros.map(r => {
                  const Ico = ICONO_REG[r.tipo] || IconPhoto;
                  return (
                    <li key={r.id} style={{ display: 'flex', gap: '.75rem', alignItems: 'center', flexWrap: 'wrap', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '.6rem', opacity: r.anulado ? .6 : 1 }}>
                      {r.fotoUrl
                        ? <a href={r.fotoUrl} target="_blank" rel="noopener noreferrer" aria-label={`Ver foto de ${LABEL_REG[r.tipo]}`}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={r.fotoUrl} alt="" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border)' }} />
                          </a>
                        : <span style={{ width: 64, height: 64, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg4)', borderRadius: 6 }}><Ico size={26} stroke={1.6} aria-hidden="true" className="ico" /></span>}
                      <span style={{ flex: '1 1 220px', minWidth: 0, fontSize: '.88rem', color: 'var(--text)' }}>
                        <strong>{LABEL_REG[r.tipo]}</strong>{r.monto ? ` ${fmtPesos(r.monto)}` : ''}{r.litros ? `, ${r.litros} L` : ''}
                        {r.anulado && <span className="badge badge-gray" style={{ marginLeft: '.4rem' }}>Anulado{r.anuladoPor ? ` por ${r.anuladoPor}` : ''}</span>}
                        <span style={{ display: 'block', fontSize: '.78rem', color: 'var(--text2)' }}>
                          {fmtFechaHora(r.capturadoEn || r.creadoEn)}, cargó {r.creadoPor || 'sin dato'}{r.choferNombre && r.choferNombre !== r.creadoPor ? ` (chofer: ${r.choferNombre})` : ''}{r.nota ? `. ${r.nota}` : ''}
                        </span>
                      </span>
                      {!r.anulado && !envio.facturado && (
                        <button className="btn btn-secondary" onClick={() => anular(r)} aria-label={`Anular ${LABEL_REG[r.tipo]}`}><IconTrash size={18} stroke={1.8} aria-hidden="true" className="ico" /></button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="card" style={{ padding: '1.25rem', marginBottom: '1rem' }} aria-labelledby="t-fac">
            <h3 id="t-fac" style={H3}><IconFileInvoice size={18} stroke={1.8} aria-hidden="true" className="ico" /> Facturación</h3>
            {factura ? (
              <p style={{ fontSize: '.9rem', color: 'var(--text)' }}>
                Comprobante {factura.tipoFactura} {factura.nroFactura} del {factura.fecha}, {fmtPesos(Number(factura.total) || 0)}, {factura.estado}.
                {factura.caeExterno && ` CAE ${factura.caeExterno}${factura.nroComprobanteExterno ? `, comprobante ${factura.nroComprobanteExterno}` : ''}.`}
              </p>
            ) : pendienteFacturar ? (
              <Link href={`/dashboard/facturacion-paqueteria?viaje=${encodeURIComponent(envio.id)}`} className="btn btn-primary"><IconFileInvoice size={16} stroke={1.8} aria-hidden="true" className="ico" /> Facturar este viaje</Link>
            ) : (
              <p style={{ fontSize: '.88rem', color: 'var(--text2)' }}>Se puede facturar cuando el viaje esté entregado.</p>
            )}
          </section>

          {envio.historial.length > 0 && (
            <section className="card" style={{ padding: '1.25rem' }} aria-labelledby="t-hist">
              <h3 id="t-hist" style={H3}>Historial</h3>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '.35rem' }}>
                {[...envio.historial].reverse().map((h, i) => (
                  <li key={i} style={{ fontSize: '.85rem', color: 'var(--text)' }}>
                    <strong>{ESTADO_LABEL[normalizarEstado(h.estado)]}</strong>, {fmtFechaHora(h.fecha)}{h.usuario ? `, ${h.usuario}` : ''}{h.nota ? `. ${h.nota}` : ''}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
