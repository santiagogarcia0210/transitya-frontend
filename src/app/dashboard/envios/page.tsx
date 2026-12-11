'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { useEmpresaTipo } from '@/hooks/useEmpresaTipo';
import { IconPackage, IconTrash, IconPencil, IconPlus, IconX, IconRefresh, IconFileInvoice, IconListDetails } from '@tabler/icons-react';
import {
  API_PAQ, ESTADOS_ENVIO, ESTADO_LABEL, type Envio, type EstadoEnvio,
  normEnvio, lista, mensajeError, fmtPesos, aInputFecha,
} from '@/lib/envios';
import EstadoEnvioBadge from '@/components/envios/EstadoEnvioBadge';

interface FormState {
  id: string; fecha: string; clienteId: string; repartidorId: string;
  direccionOrigen: string; direccionDestino: string; localidadDestino: string;
  bultos: string; pesoKg: string; valorDeclarado: string; precio: string;
  descripcion: string; prioridad: string; notas: string;
}
interface Selectable { id: string; nombre: string }

const L: React.CSSProperties = { display: 'block', fontSize: '.78rem', color: 'var(--text2)', marginBottom: '.3rem', fontWeight: 500 };
const EMPTY: FormState = {
  id: '', fecha: '', clienteId: '', repartidorId: '', direccionOrigen: '', direccionDestino: '', localidadDestino: '',
  bultos: '1', pesoKg: '', valorDeclarado: '', precio: '', descripcion: '', prioridad: 'normal', notas: '',
};
// Tarjetas de resumen: "En viaje" junta cargado y en camino.
const RESUMEN: { clave: string; label: string; estados: EstadoEnvio[]; color: string }[] = [
  { clave: 'pendiente', label: 'Pendientes', estados: ['pendiente'], color: 'var(--amber)' },
  { clave: 'asignado', label: 'Asignados', estados: ['asignado'], color: 'var(--cobalto)' },
  { clave: 'viaje', label: 'En viaje', estados: ['cargado', 'en_camino'], color: 'var(--cobalto)' },
  { clave: 'entregado', label: 'Entregados', estados: ['entregado'], color: 'var(--green)' },
  { clave: 'devuelto', label: 'Devueltos', estados: ['devuelto'], color: 'var(--red)' },
];

export default function EnviosPage() {
  const router = useRouter();
  const { tipo, loading: tipoLoading } = useEmpresaTipo();

  const [envios, setEnvios] = useState<Envio[]>([]);
  const [clientes, setClientes] = useState<Selectable[]>([]);
  const [repartidores, setRepartidores] = useState<Selectable[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [filtro, setFiltro] = useState('');
  const [busq, setBusq] = useState('');
  const [soloAFacturar, setSoloAFacturar] = useState(false);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [cambiandoId, setCambiandoId] = useState<string | null>(null);
  const [delId, setDelId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [aviso, setAviso] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    if (!tipoLoading && tipo !== null && tipo !== 'paqueteria') router.replace('/dashboard');
  }, [tipo, tipoLoading, router]);

  const cargar = useCallback(async () => {
    setLoading(true); setErrorCarga(null);
    const [env, cli, rep] = await Promise.allSettled([
      api.get(`${API_PAQ}/envios?porPagina=500`), api.get(`${API_PAQ}/clientes`), api.get(`${API_PAQ}/repartidores`),
    ]);
    const errores: string[] = [];
    if (env.status === 'fulfilled') setEnvios(lista(env.value.data, 'envios').map(normEnvio));
    else errores.push('envíos: ' + mensajeError(env.reason));
    if (cli.status === 'fulfilled') setClientes(lista<Record<string, unknown>>(cli.value.data, 'clientes').filter(c => c.activo !== false).map(c => ({ id: String(c.id || ''), nombre: String(c.nombre || '') })));
    else errores.push('clientes: ' + mensajeError(cli.reason));
    if (rep.status === 'fulfilled') setRepartidores(lista<Record<string, unknown>>(rep.value.data, 'repartidores').filter(r => r.activo !== false).map(r => ({ id: String(r.id || ''), nombre: String(r.nombre || '') })));
    else errores.push('repartidores: ' + mensajeError(rep.reason));
    if (errores.length) setErrorCarga('No se pudo cargar ' + errores.join('; '));
    setLoading(false);
  }, []);
  useEffect(() => {
    if (tipo !== 'paqueteria') return;
    const t = window.setTimeout(cargar, 0);
    return () => window.clearTimeout(t);
  }, [tipo, cargar]);

  const grupo = RESUMEN.find(g => g.clave === filtro);
  const filtrados = envios.filter(e => {
    const q = busq.trim().toLowerCase();
    if (q && ![e.nroEnvio, e.clienteNombre, e.descripcion, e.direccionDestino, e.repartidorNombre].some(v => v.toLowerCase().includes(q))) return false;
    if (grupo && !grupo.estados.includes(e.estado)) return false;
    if (soloAFacturar && !(e.estado === 'entregado' && !e.facturado)) return false;
    return true;
  });

  const sf = (k: keyof FormState) =>
    (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm(f => ({ ...f, [k]: ev.target.value }));

  const abrir = (e?: Envio) => {
    setForm(e ? {
      id: e.id, fecha: aInputFecha(e.fecha), clienteId: e.clienteId, repartidorId: e.repartidorId,
      direccionOrigen: e.direccionOrigen, direccionDestino: e.direccionDestino, localidadDestino: e.localidadDestino,
      bultos: String(e.bultos || ''), pesoKg: String(e.pesoKg || ''), valorDeclarado: String(e.valorDeclarado || ''),
      precio: String(e.precio || ''), descripcion: e.descripcion, prioridad: e.prioridad, notas: e.notas,
    } : { ...EMPTY, fecha: new Date().toISOString().split('T')[0] });
    setMsg(null); setModal(true);
  };
  const cerrar = () => { setModal(false); setMsg(null); };

  const guardar = async () => {
    if (!form.clienteId) { setMsg({ text: 'Elegí un cliente.', ok: false }); return; }
    if (!form.direccionDestino.trim()) { setMsg({ text: 'Cargá el destino.', ok: false }); return; }
    setSaving(true); setMsg(null);
    const { id, fecha, ...resto } = form;
    const datos = fecha ? { ...resto, fecha } : resto;   // sin fecha: el backend usa hoy (alta) o no la toca (edición)
    try {
      if (id) await api.put(`${API_PAQ}/envios/${id}`, datos);
      else await api.post(`${API_PAQ}/envios`, datos);
      cerrar(); setAviso({ text: id ? 'Envío actualizado.' : 'Envío creado.', ok: true }); cargar();
    } catch (err) { setMsg({ text: mensajeError(err, 'No se pudo guardar el envío.'), ok: false }); }
    setSaving(false);
  };

  const cambiarEstado = async (id: string, estado: string) => {
    setCambiandoId(id); setAviso(null);
    try { await api.patch(`${API_PAQ}/envios/${id}/estado`, { nuevoEstado: estado }); await cargar(); }
    catch (err) { setAviso({ text: mensajeError(err, 'No se pudo cambiar el estado.'), ok: false }); }
    setCambiandoId(null);
  };

  const eliminar = async (id: string) => {
    setAviso(null);
    try { await api.delete(`${API_PAQ}/envios/${id}`); setDelId(null); setAviso({ text: 'Envío eliminado.', ok: true }); cargar(); }
    catch (err) { setDelId(null); setAviso({ text: mensajeError(err, 'No se pudo eliminar el envío.'), ok: false }); }
  };

  if (tipoLoading) return <div style={{ padding: '2rem', color: 'var(--text2)' }}><span className="spinner" /> Verificando…</div>;
  if (tipo !== 'paqueteria') return null;

  const cuenta = (g: typeof RESUMEN[number]) => envios.filter(e => g.estados.includes(e.estado)).length;

  return (
    <div>
      <div className="section-header">
        <div>
          <h2 className="section-title"><IconPackage size={16} stroke={1.8} aria-hidden="true" className="ico" /> Envíos</h2>
          <p style={{ fontSize: '.82rem', color: 'var(--text2)', marginTop: '.2rem' }}>
            {filtrados.length} envío{filtrados.length !== 1 ? 's' : ''}{filtro || busq || soloAFacturar ? ' con el filtro actual' : ''}
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => abrir()}><IconPlus size={16} stroke={2} aria-hidden="true" className="ico" /> Nuevo envío</button>
      </div>

      {errorCarga && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: '1rem', display: 'flex', gap: '.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ flex: 1 }}>{errorCarga}</span>
          <button className="btn btn-secondary" onClick={cargar}><IconRefresh size={16} stroke={1.8} aria-hidden="true" className="ico" /> Reintentar</button>
        </div>
      )}
      {aviso && <p className={`alert ${aviso.ok ? 'alert-success' : 'alert-error'}`} role={aviso.ok ? 'status' : 'alert'} style={{ marginBottom: '1rem' }}>{aviso.text}</p>}

      {/* Resumen: se acomoda solo al ancho (en el celular quedan dos o tres por fila) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '.75rem', marginBottom: '1.25rem' }}>
        {RESUMEN.map(g => (
          <button key={g.clave} type="button" className="stat-card" aria-pressed={filtro === g.clave}
            style={{ cursor: 'pointer', textAlign: 'left', outline: filtro === g.clave ? '2px solid var(--cobalto)' : undefined }}
            onClick={() => setFiltro(filtro === g.clave ? '' : g.clave)}>
            <p className="stat-label">{g.label}</p>
            <p className="stat-value" style={{ color: g.color }}>{cuenta(g)}</p>
          </button>
        ))}
      </div>

      <div className="filter-bar">
        <input className="input" aria-label="Buscar envíos" placeholder="Buscar N° de envío, cliente, destino o repartidor…" value={busq} onChange={e => setBusq(e.target.value)} />
        <button type="button" className={`btn ${soloAFacturar ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={soloAFacturar} onClick={() => setSoloAFacturar(v => !v)}>
          <IconFileInvoice size={16} stroke={1.8} aria-hidden="true" className="ico" /> Pendientes de facturación ({envios.filter(e => e.estado === 'entregado' && !e.facturado).length})
        </button>
        {(busq || filtro || soloAFacturar) && <button className="btn btn-secondary" onClick={() => { setBusq(''); setFiltro(''); setSoloAFacturar(false); }}><IconX size={14} stroke={2} aria-hidden="true" className="ico" /> Limpiar</button>}
      </div>

      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '.75rem', color: 'var(--text2)', padding: '2rem' }}><span className="spinner" /> Cargando…</div>
      ) : filtrados.length === 0 ? (
        <div className="empty-state"><div className="empty-icon"><IconPackage size={44} stroke={1.8} aria-hidden="true" className="ico" /></div><p>{errorCarga ? 'No se pudieron cargar los envíos' : 'Sin envíos'}</p></div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '.4rem' }}>
          {filtrados.map(e => (
            <div key={e.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: '.75rem 1rem', padding: '.75rem 1rem', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => abrir(e)} style={{ flex: '1 1 240px', minWidth: 0, textAlign: 'left', background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'inherit', font: 'inherit' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '.9rem', fontWeight: 600, color: 'var(--text)' }}>{e.clienteNombre || 'Sin cliente'}</span>
                  {e.nroEnvio && <span className="badge badge-gray" style={{ fontVariantNumeric: 'tabular-nums' }}>{e.nroEnvio}</span>}
                  <EstadoEnvioBadge estado={e.estado} />
                  {e.facturado ? <span className="badge badge-green">Facturado</span> : e.estado === 'entregado' ? <span className="badge badge-amber">A facturar</span> : null}
                </span>
                <span style={{ display: 'block', fontSize: '.78rem', color: 'var(--text2)', marginTop: '.15rem' }}>
                  {[e.fecha, e.repartidorNombre || 'Sin repartidor', e.direccionDestino, e.bultos > 0 ? `${e.bultos} bulto${e.bultos !== 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')}
                </span>
              </button>
              {e.precio > 0 && <p style={{ fontSize: '.95rem', fontWeight: 700, color: 'var(--text)', whiteSpace: 'nowrap', fontFamily: 'var(--font-display)' }}>{fmtPesos(e.precio)}</p>}

              <Link href={`/dashboard/envios/${e.id}`} className="btn btn-secondary" style={{ fontSize: '.78rem', padding: '.3rem .6rem' }}>
                <IconListDetails size={16} stroke={1.8} aria-hidden="true" className="ico" /> Detalle
              </Link>
              <select className="select" aria-label={`Estado del envío ${e.nroEnvio}`}
                style={{ fontSize: '.78rem', padding: '.3rem .5rem', width: 'auto', minWidth: 120, flexShrink: 0, opacity: cambiandoId === e.id ? .6 : 1 }}
                value={e.estado} disabled={cambiandoId === e.id}
                onChange={ev => cambiarEstado(e.id, ev.target.value)}>
                {ESTADOS_ENVIO.map(s => <option key={s} value={s}>{ESTADO_LABEL[s]}</option>)}
              </select>

              {delId === e.id ? (
                <div style={{ display: 'flex', gap: '.4rem' }}>
                  <button className="btn btn-danger" style={{ fontSize: '.75rem', padding: '.3rem .6rem' }} onClick={() => eliminar(e.id)}>Confirmar</button>
                  <button className="btn btn-secondary" style={{ fontSize: '.75rem', padding: '.3rem .6rem' }} onClick={() => setDelId(null)} aria-label="Cancelar"><IconX size={16} stroke={2} aria-hidden="true" className="ico" /></button>
                </div>
              ) : (
                <button className="btn btn-secondary" style={{ fontSize: '.75rem', padding: '.3rem .6rem' }} aria-label={`Eliminar envío ${e.nroEnvio}`}
                  onClick={() => setDelId(e.id)}><IconTrash size={18} stroke={1.8} aria-hidden="true" className="ico" /></button>
              )}
            </div>
          ))}
        </div>
      )}

      {modal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(13,27,51,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: '1rem' }}
          onClick={ev => { if (ev.target === ev.currentTarget) cerrar(); }}>
          <div className="card" role="dialog" aria-label={form.id ? 'Editar envío' : 'Nuevo envío'} style={{ width: '100%', maxWidth: '620px', maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text)', marginBottom: '1.25rem' }}>
              {form.id ? <><IconPencil size={16} stroke={1.8} aria-hidden="true" className="ico" /> Editar envío</> : <><IconPlus size={16} stroke={2} aria-hidden="true" className="ico" /> Nuevo envío</>}
            </h3>
            <div className="form-grid">
              <div className="form-grid form-grid-2">
                <div>
                  <label style={L} htmlFor="env-cli">Cliente *</label>
                  <select id="env-cli" className="select" value={form.clienteId} onChange={sf('clienteId')}>
                    <option value="">Seleccioná</option>
                    {clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                  </select>
                </div>
                <div>
                  <label style={L} htmlFor="env-rep">Chofer / repartidor</label>
                  <select id="env-rep" className="select" value={form.repartidorId} onChange={sf('repartidorId')}>
                    <option value="">Sin asignar</option>
                    {repartidores.map(r => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-grid form-grid-2">
                <div><label style={L} htmlFor="env-fecha">Fecha del viaje</label><input id="env-fecha" type="date" className="input" value={form.fecha} onChange={sf('fecha')} /></div>
                <div>
                  <label style={L} htmlFor="env-prio">Prioridad</label>
                  <select id="env-prio" className="select" value={form.prioridad} onChange={sf('prioridad')}>
                    <option value="normal">Normal</option><option value="alta">Alta</option><option value="urgente">Urgente</option>
                  </select>
                </div>
              </div>
              <div><label style={L} htmlFor="env-ori">Origen (lugar de carga)</label><input id="env-ori" className="input" value={form.direccionOrigen} onChange={sf('direccionOrigen')} /></div>
              <div className="form-grid form-grid-2">
                <div><label style={L} htmlFor="env-dest">Destino *</label><input id="env-dest" className="input" placeholder="Calle 123" value={form.direccionDestino} onChange={sf('direccionDestino')} /></div>
                <div><label style={L} htmlFor="env-loc">Localidad de destino</label><input id="env-loc" className="input" value={form.localidadDestino} onChange={sf('localidadDestino')} /></div>
              </div>
              <div><label style={L} htmlFor="env-desc">Carga / descripción</label><input id="env-desc" className="input" placeholder="Ej: 20 pallets de cerámica" value={form.descripcion} onChange={sf('descripcion')} /></div>
              <div className="form-grid form-grid-2">
                <div><label style={L} htmlFor="env-bul">Bultos</label><input id="env-bul" type="number" min="0" inputMode="numeric" className="input" value={form.bultos} onChange={sf('bultos')} /></div>
                <div><label style={L} htmlFor="env-peso">Peso (kg)</label><input id="env-peso" type="number" min="0" inputMode="decimal" className="input" value={form.pesoKg} onChange={sf('pesoKg')} /></div>
              </div>
              <div className="form-grid form-grid-2">
                <div><label style={L} htmlFor="env-precio">Precio del viaje ($)</label><input id="env-precio" type="number" min="0" inputMode="decimal" className="input" value={form.precio} onChange={sf('precio')} /></div>
                <div><label style={L} htmlFor="env-vd">Valor declarado ($)</label><input id="env-vd" type="number" min="0" inputMode="decimal" className="input" value={form.valorDeclarado} onChange={sf('valorDeclarado')} /></div>
              </div>
              <div><label style={L} htmlFor="env-notas">Notas</label><textarea id="env-notas" className="textarea" rows={2} value={form.notas} onChange={sf('notas')} /></div>
            </div>
            {msg && <p className={`alert ${msg.ok ? 'alert-success' : 'alert-error'}`} role={msg.ok ? 'status' : 'alert'} style={{ fontSize: '.82rem', marginTop: '.75rem' }}>{msg.text}</p>}
            <div style={{ display: 'flex', gap: '.75rem', marginTop: '1.25rem' }}>
              <button className="btn btn-secondary" style={{ flex: 1 }} onClick={cerrar}>Cancelar</button>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={guardar} disabled={saving}>
                {saving ? <><span className="spinner" style={{ width: 12, height: 12 }} /> Guardando…</> : form.id ? 'Actualizar' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
