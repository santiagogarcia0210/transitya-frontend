'use client';
// Facturación de Envíos: se factura cada viaje entregado con los datos que ya tiene (cliente con CUIT y
// condición de IVA, precio, recorrido). Un viaje se factura una sola vez; anular la factura lo libera.
// Son comprobantes internos: si la factura electrónica se emitió por fuera, se anotan su tipo, CAE, número y fecha.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { useEmpresaTipo } from '@/hooks/useEmpresaTipo';
import { IconCash, IconFileInvoice, IconCircleCheck, IconBan, IconPencil, IconRefresh } from '@tabler/icons-react';
import { API_PAQ, type Envio, normEnvio, lista, mensajeError, fmtPesos } from '@/lib/envios';

interface Factura {
  id: string; nroFactura: string; tipoFactura: string; fecha: string; clienteNombre: string; cuitReceptor: string;
  total: number; estado: 'pendiente' | 'pagada' | 'anulada'; envios: string[]; nroEnvio: string; envioId: string;
  tipoComprobanteExterno: string; caeExterno: string; nroComprobanteExterno: string; fechaComprobanteExterno: string;
  observaciones: string;
}
interface Cliente { id: string; nombre: string; cuit: string; condicionIVA: string }
interface Externo { tipoComprobanteExterno: string; caeExterno: string; nroComprobanteExterno: string; fechaComprobanteExterno: string }

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));
function normFac(f: Record<string, unknown>): Factura {
  const est = str(f.estado).toLowerCase();
  return {
    id: str(f.id || f._fsId), nroFactura: str(f.nroFactura), tipoFactura: str(f.tipoFactura) || 'X', fecha: str(f.fecha),
    clienteNombre: str(f.clienteNombre), cuitReceptor: str(f.cuitReceptor), total: Number(f.total) || 0,
    estado: est === 'pagada' ? 'pagada' : est === 'anulada' ? 'anulada' : 'pendiente',
    envios: Array.isArray(f.envios) ? f.envios.map(String) : [], nroEnvio: str(f.nroEnvio), envioId: str(f.envioId),
    tipoComprobanteExterno: str(f.tipoComprobanteExterno), caeExterno: str(f.caeExterno),
    nroComprobanteExterno: str(f.nroComprobanteExterno), fechaComprobanteExterno: str(f.fechaComprobanteExterno),
    observaciones: str(f.observaciones),
  };
}
const ESTADO_FAC = { pendiente: { label: 'A cobrar', badge: 'badge-amber' }, pagada: { label: 'Cobrada', badge: 'badge-green' }, anulada: { label: 'Anulada', badge: 'badge-gray' } };
const L: React.CSSProperties = { display: 'block', fontSize: '.78rem', color: 'var(--text2)', marginBottom: '.3rem', fontWeight: 500 };
const SIN_EXTERNO: Externo = { tipoComprobanteExterno: '', caeExterno: '', nroComprobanteExterno: '', fechaComprobanteExterno: '' };
const hoyInput = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const FONDO: React.CSSProperties = { position: 'fixed', inset: 0, background: 'rgba(13,27,51,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: '1rem' };

export default function FacturacionPaqueteriaPage() {
  const router = useRouter();
  const { tipo, loading: tipoLoading } = useEmpresaTipo();
  const [tab, setTab] = useState<'pendientes' | 'comprobantes'>('pendientes');
  const [pendientes, setPendientes] = useState<Envio[]>([]);
  const [facturas, setFacturas] = useState<Factura[]>([]);
  const [clientes, setClientes] = useState<Record<string, Cliente>>({});
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ text: string; ok: boolean } | null>(null);

  const [aFacturar, setAFacturar] = useState<Envio | null>(null);
  const [form, setForm] = useState({ fecha: '', puntoVenta: '1', descuento: '', condicionVenta: 'Cuenta corriente', observaciones: '' });
  const [externo, setExterno] = useState<Externo>(SIN_EXTERNO);
  const [verExterno, setVerExterno] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);
  const [editando, setEditando] = useState<Factura | null>(null);
  const [filtroEst, setFiltroEst] = useState<'' | Factura['estado']>('');

  useEffect(() => {
    if (!tipoLoading && tipo !== null && tipo !== 'paqueteria') router.replace('/dashboard');
  }, [tipo, tipoLoading, router]);

  const cargar = useCallback(async (): Promise<Envio[]> => {
    setErrorCarga(null);
    const [env, fac, cli] = await Promise.allSettled([
      api.get(`${API_PAQ}/envios?pendientesFacturacion=1&porPagina=500`), api.get(`${API_PAQ}/facturas?porPagina=500`), api.get(`${API_PAQ}/clientes`),
    ]);
    const errores: string[] = [];
    let pend: Envio[] = [];
    if (env.status === 'fulfilled') { pend = lista(env.value.data, 'envios').map(normEnvio); setPendientes(pend); }
    else errores.push('viajes: ' + mensajeError(env.reason));
    if (fac.status === 'fulfilled') setFacturas(lista<Record<string, unknown>>(fac.value.data, 'facturas').map(normFac));
    else errores.push('facturas: ' + mensajeError(fac.reason));
    if (cli.status === 'fulfilled') setClientes(Object.fromEntries(lista<Record<string, unknown>>(cli.value.data, 'clientes')
      .map(c => [str(c.id), { id: str(c.id), nombre: str(c.nombre), cuit: str(c.cuit), condicionIVA: str(c.condicionIVA) }])));
    else errores.push('clientes: ' + mensajeError(cli.reason));
    if (errores.length) setErrorCarga('No se pudo cargar ' + errores.join('; '));
    setCargando(false);
    return pend;
  }, []);

  const abrirFacturar = useCallback((e: Envio) => {
    setAFacturar(e); setErrorModal(null); setExterno(SIN_EXTERNO); setVerExterno(false);
    setForm({ fecha: hoyInput(), puntoVenta: '1', descuento: '', condicionVenta: 'Cuenta corriente', observaciones: '' });
  }, []);

  useEffect(() => {
    if (tipo !== 'paqueteria') return;
    const t = window.setTimeout(async () => {
      const pend = await cargar();
      // Desde el detalle del viaje: ?viaje=<id> abre directamente la factura de ese viaje.
      const id = new URLSearchParams(window.location.search).get('viaje');
      const v = id ? pend.find(e => e.id === id) : null;
      if (v) abrirFacturar(v);
    }, 0);
    return () => window.clearTimeout(t);
  }, [tipo, cargar, abrirFacturar]);

  const facturar = async () => {
    if (!aFacturar) return;
    setGuardando(true); setErrorModal(null);
    try {
      const r = await api.post(`${API_PAQ}/facturas/viaje/${aFacturar.id}`, { ...form, ...(verExterno ? externo : {}) });
      const d = r.data as { nroFactura: string; total: number };
      setAFacturar(null);
      setAviso({ text: `Viaje ${aFacturar.nroEnvio} facturado: comprobante X ${d.nroFactura} por ${fmtPesos(d.total)}.`, ok: true });
      await cargar();
    } catch (err) { setErrorModal(mensajeError(err, 'No se pudo facturar el viaje.')); }
    setGuardando(false);
  };

  const cobrar = async (f: Factura) => {
    try { await api.put(`${API_PAQ}/facturas/${f.id}/pagar`); setAviso({ text: `Comprobante ${f.nroFactura} marcado como cobrado.`, ok: true }); await cargar(); }
    catch (err) { setAviso({ text: mensajeError(err, 'No se pudo marcar como cobrada.'), ok: false }); }
  };
  const anular = async (f: Factura) => {
    if (!window.confirm(`¿Anular el comprobante ${f.nroFactura}? El viaje vuelve a quedar pendiente de facturación.`)) return;
    try { await api.delete(`${API_PAQ}/facturas/${f.id}`); setAviso({ text: `Comprobante ${f.nroFactura} anulado.`, ok: true }); await cargar(); }
    catch (err) { setAviso({ text: mensajeError(err, 'No se pudo anular.'), ok: false }); }
  };
  const guardarExterno = async () => {
    if (!editando) return;
    setGuardando(true); setErrorModal(null);
    try {
      await api.put(`${API_PAQ}/facturas/${editando.id}`, {
        tipoComprobanteExterno: editando.tipoComprobanteExterno, caeExterno: editando.caeExterno,
        nroComprobanteExterno: editando.nroComprobanteExterno, fechaComprobanteExterno: editando.fechaComprobanteExterno,
        observaciones: editando.observaciones,
      });
      setEditando(null); setAviso({ text: 'Datos del comprobante guardados.', ok: true }); await cargar();
    } catch (err) { setErrorModal(mensajeError(err, 'No se pudieron guardar los datos.')); }
    setGuardando(false);
  };

  if (tipoLoading) return <div style={{ padding: '2rem', color: 'var(--text2)' }}><span className="spinner" /> Verificando…</div>;
  if (tipo !== 'paqueteria') return null;

  const vigentes = facturas.filter(f => f.estado !== 'anulada');
  const aCobrar = vigentes.filter(f => f.estado === 'pendiente').reduce((s, f) => s + f.total, 0);
  const cobrado = vigentes.filter(f => f.estado === 'pagada').reduce((s, f) => s + f.total, 0);
  const porFacturar = pendientes.reduce((s, e) => s + e.precio, 0);
  const cliDe = (e: Envio): Cliente | undefined => clientes[e.clienteId];
  const listaFac = filtroEst ? facturas.filter(f => f.estado === filtroEst) : facturas;

  return (
    <div>
      <div className="section-header">
        <div>
          <h2 className="section-title"><IconCash size={16} stroke={1.8} aria-hidden="true" className="ico" /> Facturación de Envíos</h2>
          <p style={{ fontSize: '.82rem', color: 'var(--text2)', marginTop: '.2rem' }}>Cada viaje entregado se factura una vez, con los datos que ya tiene cargados.</p>
        </div>
        <button className="btn btn-secondary" onClick={() => { cargar(); }}><IconRefresh size={16} stroke={1.8} aria-hidden="true" className="ico" /> Actualizar</button>
      </div>

      {errorCarga && <p className="alert alert-error" role="alert" style={{ marginBottom: '1rem' }}>{errorCarga}</p>}
      {aviso && <p className={`alert ${aviso.ok ? 'alert-success' : 'alert-error'}`} role={aviso.ok ? 'status' : 'alert'} style={{ marginBottom: '1rem' }}>{aviso.text}</p>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '.75rem', marginBottom: '1.25rem' }}>
        <div className="stat-card"><p className="stat-label">Por facturar ({pendientes.length} viajes)</p><p className="stat-value" style={{ color: 'var(--amber)', fontSize: '1.5rem' }}>{fmtPesos(porFacturar)}</p></div>
        <div className="stat-card"><p className="stat-label">Facturado a cobrar</p><p className="stat-value" style={{ color: 'var(--cobalto)', fontSize: '1.5rem' }}>{fmtPesos(aCobrar)}</p></div>
        <div className="stat-card"><p className="stat-label">Cobrado</p><p className="stat-value" style={{ color: 'var(--green)', fontSize: '1.5rem' }}>{fmtPesos(cobrado)}</p></div>
      </div>

      <div className="tabs" role="tablist" style={{ flexWrap: 'wrap' }}>
        <button role="tab" aria-selected={tab === 'pendientes'} className={`tab-btn${tab === 'pendientes' ? ' active' : ''}`} onClick={() => setTab('pendientes')}>Pendientes de facturar ({pendientes.length})</button>
        <button role="tab" aria-selected={tab === 'comprobantes'} className={`tab-btn${tab === 'comprobantes' ? ' active' : ''}`} onClick={() => setTab('comprobantes')}>Comprobantes ({facturas.length})</button>
      </div>

      {cargando ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '.75rem', color: 'var(--text2)', padding: '2rem' }}><span className="spinner" /> Cargando…</div>
      ) : tab === 'pendientes' ? (
        pendientes.length === 0 ? (
          <div className="empty-state"><div className="empty-icon"><IconCircleCheck size={44} stroke={1.8} aria-hidden="true" className="ico" /></div><p>No hay viajes entregados sin facturar.</p></div>
        ) : (
          <div style={{ display: 'grid', gap: '.4rem' }}>
            {pendientes.map(e => {
              const cli = cliDe(e);
              return (
                <div key={e.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: '.75rem 1rem', padding: '.75rem 1rem', flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <Link href={`/dashboard/envios/${e.id}`} style={{ fontWeight: 700, color: 'var(--cobalto)' }}>{e.nroEnvio}</Link>
                      <span style={{ fontWeight: 600, color: 'var(--text)' }}>{e.clienteNombre || 'Sin cliente'}</span>
                      {!cli?.cuit && <span className="badge badge-amber">Cliente sin CUIT</span>}
                    </div>
                    <p style={{ fontSize: '.78rem', color: 'var(--text2)', marginTop: '.15rem' }}>
                      {[[e.direccionOrigen, e.direccionDestino].filter(Boolean).join(' a '), e.descripcion, e.fechaEntrega ? `entregado el ${new Date(e.fechaEntrega).toLocaleDateString('es-AR')}` : ''].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <p style={{ fontWeight: 700, fontFamily: 'var(--font-display)', color: e.precio ? 'var(--text)' : 'var(--red)', whiteSpace: 'nowrap' }}>{e.precio ? fmtPesos(e.precio) : 'Sin precio'}</p>
                  <button className="btn btn-primary" onClick={() => abrirFacturar(e)}><IconFileInvoice size={16} stroke={1.8} aria-hidden="true" className="ico" /> Facturar</button>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <>
          <div className="filter-bar">
            {(['', 'pendiente', 'pagada', 'anulada'] as const).map(s => (
              <button key={s || 'todas'} className={`btn ${filtroEst === s ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={filtroEst === s} onClick={() => setFiltroEst(s)}>
                {s ? ESTADO_FAC[s].label : 'Todas'}
              </button>
            ))}
          </div>
          {listaFac.length === 0 ? (
            <div className="empty-state"><div className="empty-icon"><IconFileInvoice size={44} stroke={1.8} aria-hidden="true" className="ico" /></div><p>Sin comprobantes</p></div>
          ) : (
            <div style={{ display: 'grid', gap: '.4rem' }}>
              {listaFac.map(f => (
                <div key={f.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: '.75rem 1rem', padding: '.75rem 1rem', flexWrap: 'wrap', opacity: f.estado === 'anulada' ? .65 : 1 }}>
                  <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>{f.tipoFactura} {f.nroFactura}</span>
                      <span className={`badge ${ESTADO_FAC[f.estado].badge}`}>{ESTADO_FAC[f.estado].label}</span>
                      {f.caeExterno && <span className="badge badge-blue">CAE {f.caeExterno}</span>}
                    </div>
                    <p style={{ fontSize: '.78rem', color: 'var(--text2)', marginTop: '.15rem' }}>
                      {[f.fecha, f.clienteNombre, f.cuitReceptor, f.nroEnvio ? `viaje ${f.nroEnvio}` : f.envios.length ? `${f.envios.length} viajes` : '',
                        f.nroComprobanteExterno ? `comprobante ${f.tipoComprobanteExterno} ${f.nroComprobanteExterno}` : ''].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <p style={{ fontWeight: 700, fontFamily: 'var(--font-display)', color: 'var(--text)', whiteSpace: 'nowrap' }}>{fmtPesos(f.total)}</p>
                  {f.estado !== 'anulada' && (
                    <div style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap' }}>
                      {f.estado === 'pendiente' && <button className="btn btn-secondary" onClick={() => cobrar(f)}><IconCircleCheck size={16} stroke={1.8} aria-hidden="true" className="ico" /> Cobrada</button>}
                      <button className="btn btn-secondary" onClick={() => { setErrorModal(null); setEditando({ ...f }); }}><IconPencil size={16} stroke={1.8} aria-hidden="true" className="ico" /> Comprobante externo</button>
                      <button className="btn btn-secondary" onClick={() => anular(f)}><IconBan size={16} stroke={1.8} aria-hidden="true" className="ico" /> Anular</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {aFacturar && (() => {
        const cli = cliDe(aFacturar);
        const desc = Number(form.descuento.replace(',', '.')) || 0;
        return (
          <div style={FONDO} onClick={ev => { if (ev.target === ev.currentTarget) setAFacturar(null); }}>
            <div className="card" role="dialog" aria-label={`Facturar viaje ${aFacturar.nroEnvio}`} style={{ width: '100%', maxWidth: 600, maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text)', marginBottom: '1rem' }}>
                <IconFileInvoice size={18} stroke={1.8} aria-hidden="true" className="ico" /> Facturar viaje {aFacturar.nroEnvio}
              </h3>
              <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '.5rem 1rem', margin: '0 0 1rem', fontSize: '.88rem' }}>
                <div><dt style={L}>Cliente</dt><dd style={{ margin: 0, color: 'var(--text)', fontWeight: 600 }}>{cli?.nombre || aFacturar.clienteNombre || '-'}</dd></div>
                <div><dt style={L}>CUIT y condición de IVA</dt><dd style={{ margin: 0, color: 'var(--text)', fontWeight: 600 }}>{cli?.cuit ? `${cli.cuit}${cli.condicionIVA ? `, ${cli.condicionIVA}` : ''}` : 'Sin cargar'}</dd></div>
                <div><dt style={L}>Recorrido</dt><dd style={{ margin: 0, color: 'var(--text)' }}>{[aFacturar.direccionOrigen, aFacturar.direccionDestino].filter(Boolean).join(' a ') || '-'}</dd></div>
                <div><dt style={L}>Precio del viaje</dt><dd style={{ margin: 0, color: 'var(--text)', fontWeight: 700, fontFamily: 'var(--font-display)' }}>{fmtPesos(aFacturar.precio)}</dd></div>
              </dl>
              {!cli?.cuit && <p className="alert alert-warning" style={{ marginBottom: '1rem' }}>El cliente no tiene CUIT. Podés facturar igual, o cargarlo antes en Clientes.</p>}
              <div className="form-grid">
                <div className="form-grid form-grid-2">
                  <div><label style={L} htmlFor="f-fecha">Fecha</label><input id="f-fecha" type="date" className="input" value={form.fecha} onChange={e => setForm(f => ({ ...f, fecha: e.target.value }))} /></div>
                  <div><label style={L} htmlFor="f-pv">Punto de venta</label><input id="f-pv" type="number" min="1" className="input" value={form.puntoVenta} onChange={e => setForm(f => ({ ...f, puntoVenta: e.target.value }))} /></div>
                </div>
                <div className="form-grid form-grid-2">
                  <div><label style={L} htmlFor="f-desc">Descuento ($)</label><input id="f-desc" inputMode="decimal" className="input" value={form.descuento} onChange={e => setForm(f => ({ ...f, descuento: e.target.value }))} /></div>
                  <div>
                    <label style={L} htmlFor="f-cv">Condición de venta</label>
                    <select id="f-cv" className="select" value={form.condicionVenta} onChange={e => setForm(f => ({ ...f, condicionVenta: e.target.value }))}>
                      <option>Cuenta corriente</option><option>Contado</option><option>Transferencia</option>
                    </select>
                  </div>
                </div>
                <div><label style={L} htmlFor="f-obs">Observaciones</label><textarea id="f-obs" className="textarea" rows={2} value={form.observaciones} onChange={e => setForm(f => ({ ...f, observaciones: e.target.value }))} /></div>
                <label style={{ display: 'flex', gap: '.5rem', alignItems: 'center', fontSize: '.88rem', color: 'var(--text)' }}>
                  <input type="checkbox" checked={verExterno} onChange={e => setVerExterno(e.target.checked)} /> La factura electrónica ya se emitió por fuera (anotar CAE)
                </label>
                {verExterno && <CamposExterno valor={externo} onChange={setExterno} />}
              </div>
              <p style={{ fontSize: '.95rem', color: 'var(--text)', marginTop: '1rem' }}>Total del comprobante interno (X): <strong style={{ fontFamily: 'var(--font-display)' }}>{fmtPesos(Math.max(0, aFacturar.precio - desc))}</strong></p>
              {errorModal && <p className="alert alert-error" role="alert" style={{ marginTop: '.75rem' }}>{errorModal}</p>}
              <div style={{ display: 'flex', gap: '.75rem', marginTop: '1.25rem' }}>
                <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setAFacturar(null)}>Cancelar</button>
                <button className="btn btn-primary" style={{ flex: 1 }} onClick={facturar} disabled={guardando}>
                  {guardando ? <><span className="spinner" style={{ width: 12, height: 12 }} /> Facturando…</> : 'Confirmar factura'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {editando && (
        <div style={FONDO} onClick={ev => { if (ev.target === ev.currentTarget) setEditando(null); }}>
          <div className="card" role="dialog" aria-label="Comprobante emitido por fuera" style={{ width: '100%', maxWidth: 520, padding: '1.5rem' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text)', marginBottom: '.5rem' }}>Comprobante emitido por fuera</h3>
            <p style={{ fontSize: '.82rem', color: 'var(--text2)', marginBottom: '1rem' }}>Para el comprobante interno {editando.nroFactura}. Los importes no se editan: si hay un error, anulá y volvé a facturar.</p>
            <div className="form-grid">
              <CamposExterno valor={editando} onChange={v => setEditando(e => (e ? { ...e, ...v } : e))} />
              <div><label style={L} htmlFor="e-obs">Observaciones</label><textarea id="e-obs" className="textarea" rows={2} value={editando.observaciones} onChange={e => setEditando(x => (x ? { ...x, observaciones: e.target.value } : x))} /></div>
            </div>
            {errorModal && <p className="alert alert-error" role="alert" style={{ marginTop: '.75rem' }}>{errorModal}</p>}
            <div style={{ display: 'flex', gap: '.75rem', marginTop: '1.25rem' }}>
              <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setEditando(null)}>Cancelar</button>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={guardarExterno} disabled={guardando}>Guardar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CamposExterno({ valor, onChange }: { valor: Externo; onChange: (v: Externo) => void }) {
  const set = (k: keyof Externo) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange({ ...valor, [k]: e.target.value });
  const fechaInput = /^\d{2}\/\d{2}\/\d{4}$/.test(valor.fechaComprobanteExterno)
    ? valor.fechaComprobanteExterno.split('/').reverse().join('-') : valor.fechaComprobanteExterno;
  const caeIncompleto = !!valor.caeExterno && valor.caeExterno.replace(/\D/g, '').length !== 14;
  return (
    <>
      <div className="form-grid form-grid-2">
        <div>
          <label style={L} htmlFor="x-tipo">Tipo</label>
          <select id="x-tipo" className="select" value={valor.tipoComprobanteExterno} onChange={set('tipoComprobanteExterno')}>
            <option value="">Sin dato</option><option value="A">Factura A</option><option value="B">Factura B</option><option value="C">Factura C</option>
          </select>
        </div>
        <div><label style={L} htmlFor="x-nro">Número</label><input id="x-nro" className="input" placeholder="0003-00001234" value={valor.nroComprobanteExterno} onChange={set('nroComprobanteExterno')} /></div>
      </div>
      <div className="form-grid form-grid-2">
        <div><label style={L} htmlFor="x-cae">CAE (14 dígitos)</label><input id="x-cae" className="input" inputMode="numeric" aria-invalid={caeIncompleto} value={valor.caeExterno} onChange={set('caeExterno')} /></div>
        <div><label style={L} htmlFor="x-fecha">Fecha del comprobante</label><input id="x-fecha" type="date" className="input" value={fechaInput} onChange={set('fechaComprobanteExterno')} /></div>
      </div>
      {caeIncompleto && <p className="form-error" style={{ fontSize: '.8rem' }}>El CAE tiene 14 dígitos.</p>}
    </>
  );
}
