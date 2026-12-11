'use client';
// Mis viajes: la pantalla del chofer de Envíos, pensada para el celular.
// Todo lo que se carga (hitos, horarios, km, fotos, combustible, adelantos, tickets) se guarda primero en el
// teléfono (src/lib/enviosCola.ts) y se sube cuando hay señal, en orden y sin duplicar.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import api from '@/lib/api';
import { useEmpresaTipo } from '@/hooks/useEmpresaTipo';
import {
  IconTruck, IconArrowLeft, IconCircleCheck, IconClock, IconCloudUpload, IconWifiOff, IconRefresh, IconTrash,
  IconCamera, IconGasStation, IconCash, IconReceipt, IconMapPin, IconPackage, IconAlertTriangle, IconX, IconRoad,
  IconChevronRight, IconPhoto,
} from '@tabler/icons-react';
import {
  API_PAQ, HITOS, HITO_LABEL, HITO_DESCRIPCION, type Envio, type Hito, normEnvio, lista, mensajeError,
  fmtPesos, fmtFechaHora,
} from '@/lib/envios';
import {
  type ItemCola, type Operacion, type OpRegistro, encolar, procesarCola, descartar, reactivar, pendientesDe,
  hitoPendiente, validarKm, type RespuestaEnvio,
} from '@/lib/enviosCola';
import { leerCola, guardarCola, persistente } from '@/lib/enviosAlmacen';
import { comprimirFoto } from '@/lib/imagenEnvios';
import EstadoEnvioBadge from '@/components/envios/EstadoEnvioBadge';

type TipoRegistro = OpRegistro['registro']['tipo'];
interface Registro {
  id: string; tipo: TipoRegistro; monto: number; litros: number; nota: string; fotoUrl: string;
  capturadoEn: string; creadoPor: string; creadoPorUid: string; anulado: boolean;
}
interface Totales { combustible: number; litros: number; adelantos: number; tickets: number; remitos: number }

const REGISTROS: { tipo: TipoRegistro; label: string; Icon: typeof IconCamera; foto: 'obligatoria' | 'opcional' | 'no'; monto: boolean }[] = [
  { tipo: 'remito', label: 'Foto de remito', Icon: IconCamera, foto: 'obligatoria', monto: false },
  { tipo: 'combustible', label: 'Combustible', Icon: IconGasStation, foto: 'opcional', monto: true },
  { tipo: 'adelanto', label: 'Adelanto', Icon: IconCash, foto: 'no', monto: true },
  { tipo: 'ticket', label: 'Ticket', Icon: IconReceipt, foto: 'obligatoria', monto: true },
];
const LABEL_REG: Record<TipoRegistro, string> = { remito: 'Remito', combustible: 'Combustible', adelanto: 'Adelanto', ticket: 'Ticket' };
const HORARIOS: { campo: 'cargaInicio' | 'cargaFin' | 'descargaInicio' | 'descargaFin'; label: string }[] = [
  { campo: 'cargaInicio', label: 'Empezó la carga' }, { campo: 'cargaFin', label: 'Terminó la carga' },
  { campo: 'descargaInicio', label: 'Empezó la descarga' }, { campo: 'descargaFin', label: 'Terminó la descarga' },
];

/** Fecha y hora local para <input type="datetime-local"> (yyyy-MM-ddTHH:mm). */
const ahoraLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const numero = (v: string) => { const s = v.trim().replace(/\./g, '').replace(',', '.'); return s === '' ? null : Number(s); };

const GRANDE: React.CSSProperties = { minHeight: 56, fontSize: '1rem', fontWeight: 700, width: '100%', justifyContent: 'center', gap: '.5rem' };
const L: React.CSSProperties = { display: 'block', fontSize: '.82rem', color: 'var(--text2)', marginBottom: '.3rem', fontWeight: 600 };

async function enviar(it: ItemCola): Promise<RespuestaEnvio> {
  const op = it.op;
  try {
    if (op.tipo === 'hito') await api.post(`${API_PAQ}/envios/${op.envioId}/hitos`, { hito: op.hito, fecha: op.fecha }, { timeout: 30000 });
    else if (op.tipo === 'operacion') await api.put(`${API_PAQ}/envios/${op.envioId}/operacion`, op.datos, { timeout: 30000 });
    else await api.post(`${API_PAQ}/envios/${op.envioId}/registros`, { ...op.registro, clave: it.clave }, { timeout: 60000 });
    return { ok: true, status: 200 };
  } catch (err) {
    const e = err as { response?: { status?: number; data?: { mensaje?: string } } };
    return { ok: false, status: e.response?.status, mensaje: e.response?.data?.mensaje };
  }
}

export default function MisViajesPage() {
  const router = useRouter();
  const { tipo, loading: tipoLoading } = useEmpresaTipo();
  const [uid, setUid] = useState<string | null>(null);

  const [viajes, setViajes] = useState<Envio[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [sinPerfil, setSinPerfil] = useState(false);
  const [selId, setSelId] = useState<string | null>(null);

  const [cola, setCola] = useState<ItemCola[]>([]);
  const [guardaLocal, setGuardaLocal] = useState(true);
  const [online, setOnline] = useState(true);
  const [subiendo, setSubiendo] = useState(false);
  const [verCola, setVerCola] = useState(false);
  const procesando = useRef(false);
  const colaRef = useRef<ItemCola[]>([]);

  const [registros, setRegistros] = useState<Registro[]>([]);
  const [totales, setTotales] = useState<Totales | null>(null);
  const [errorReg, setErrorReg] = useState<string | null>(null);

  useEffect(() => {
    if (!tipoLoading && tipo !== null && tipo !== 'paqueteria') router.replace('/dashboard');
  }, [tipo, tipoLoading, router]);
  useEffect(() => onAuthStateChanged(auth, u => setUid(u ? u.uid : '')), []);

  const cargarViajes = useCallback(async () => {
    setErrorCarga(null);
    try {
      const r = await api.get(`${API_PAQ}/mis-viajes`);
      setViajes(lista(r.data, 'viajes').map(normEnvio));
      setSinPerfil(!!(r.data as { sinPerfil?: boolean })?.sinPerfil);
    } catch (err) { setErrorCarga(mensajeError(err, 'No se pudieron cargar tus viajes.')); }
    setCargando(false);
  }, []);

  const cargarRegistros = useCallback(async (id: string) => {
    setErrorReg(null);
    try {
      const r = await api.get(`${API_PAQ}/envios/${id}/registros`);
      setRegistros(lista<Registro>(r.data, 'registros'));
      setTotales((r.data as { totales?: Totales }).totales || null);
    } catch (err) { setErrorReg(mensajeError(err, 'No se pudieron cargar los registros del viaje.')); }
  }, []);

  const actualizarCola = useCallback(async (items: ItemCola[]) => {
    colaRef.current = items; setCola(items);
    if (uid) await guardarCola(uid, items);
  }, [uid]);

  /** Sube lo pendiente. Una sola vuelta a la vez. */
  const subir = useCallback(async () => {
    if (procesando.current || !uid) return;
    if (!colaRef.current.some(i => i.estado === 'pendiente')) return;
    procesando.current = true; setSubiendo(true);
    try {
      const lote = colaRef.current;
      const delLote = new Set(lote.map(i => i.clave));
      const r = await procesarCola(lote, enviar);
      // Lo que se cargó mientras se subía (no estaba en el lote) queda al final, sin perderse;
      // lo que el chofer descartó mientras tanto no vuelve.
      const actuales = new Set(colaRef.current.map(i => i.clave));
      const nuevos = colaRef.current.filter(i => !delLote.has(i.clave));
      await actualizarCola([...r.items.filter(i => actuales.has(i.clave)), ...nuevos]);
      if (r.subidos) { await cargarViajes(); if (selIdRef.current) await cargarRegistros(selIdRef.current); }
    } finally { procesando.current = false; setSubiendo(false); }
  }, [uid, actualizarCola, cargarViajes, cargarRegistros]);

  const selIdRef = useRef<string | null>(null);
  useEffect(() => { selIdRef.current = selId; }, [selId]);

  useEffect(() => {
    if (!uid || tipo !== 'paqueteria') return;
    let vivo = true;
    (async () => {
      const [items, persiste] = await Promise.all([leerCola(uid), persistente()]);
      if (!vivo) return;
      colaRef.current = items; setCola(items); setGuardaLocal(persiste);
      await cargarViajes();
      subir();
    })();
    return () => { vivo = false; };
  }, [uid, tipo, cargarViajes, subir]);

  useEffect(() => {
    const on = () => { setOnline(true); subir(); };
    const off = () => setOnline(false);
    const t0 = window.setTimeout(() => setOnline(navigator.onLine), 0);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    const t = window.setInterval(() => subir(), 30000);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); window.clearInterval(t); window.clearTimeout(t0); };
  }, [subir]);

  const abrirViaje = (id: string) => { setRegistros([]); setTotales(null); setSelId(id); cargarRegistros(id); };

  const agregar = async (op: Operacion, descripcion: string) => {
    await actualizarCola(encolar(colaRef.current, op, descripcion));
    subir();
  };

  if (tipoLoading || uid === null) return <div style={{ padding: '2rem', color: 'var(--text2)' }}><span className="spinner" /> Cargando…</div>;
  if (tipo !== 'paqueteria') return null;

  const pendientes = cola.filter(i => i.estado === 'pendiente').length;
  const rechazados = cola.filter(i => i.estado === 'error').length;
  const viaje = viajes.find(v => v.id === selId) || null;

  return (
    <div style={{ maxWidth: 640, margin: '0 auto' }}>
      {/* Estado de la subida: siempre a la vista si hay algo pendiente */}
      {(!online || cola.length > 0) && (
        <div className={`alert ${rechazados ? 'alert-error' : 'alert-warning'}`} role="status" style={{ marginBottom: '1rem' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', flexWrap: 'wrap' }}>
            {online ? <IconCloudUpload size={20} stroke={1.8} aria-hidden="true" className="ico" /> : <IconWifiOff size={20} stroke={1.8} aria-hidden="true" className="ico" />}
            <span style={{ flex: 1, minWidth: 180, fontWeight: 600 }}>
              {!online && 'Sin señal. '}
              {pendientes > 0 ? `${pendientes} ${pendientes === 1 ? 'dato pendiente' : 'datos pendientes'} de subir.` : ''}
              {rechazados > 0 ? ` ${rechazados} no ${rechazados === 1 ? 'se pudo' : 'se pudieron'} guardar.` : ''}
              {!cola.length && ' Lo que cargues se guarda en el teléfono y se sube solo.'}
            </span>
            {cola.length > 0 && <button className="btn btn-secondary" onClick={() => setVerCola(v => !v)} aria-expanded={verCola}>{verCola ? 'Ocultar' : 'Ver'}</button>}
            {pendientes > 0 && <button className="btn btn-primary" onClick={subir} disabled={subiendo}>
              {subiendo ? <><span className="spinner" style={{ width: 12, height: 12 }} /> Subiendo…</> : <><IconRefresh size={16} stroke={1.8} aria-hidden="true" className="ico" /> Reintentar</>}
            </button>}
          </div>
          {verCola && (
            <ul style={{ listStyle: 'none', margin: '.75rem 0 0', padding: 0, display: 'grid', gap: '.4rem' }}>
              {cola.map(it => (
                <li key={it.clave} style={{ display: 'flex', alignItems: 'center', gap: '.5rem', flexWrap: 'wrap', background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '.5rem .6rem', color: 'var(--text)' }}>
                  {it.estado === 'error' ? <IconAlertTriangle size={18} stroke={1.8} aria-hidden="true" className="ico" style={{ color: 'var(--red)' }} /> : <IconClock size={18} stroke={1.8} aria-hidden="true" className="ico" style={{ color: 'var(--amber)' }} />}
                  <span style={{ flex: 1, minWidth: 160 }}>
                    <strong style={{ fontWeight: 600 }}>{it.descripcion}</strong>
                    <span style={{ display: 'block', fontSize: '.78rem', color: 'var(--text2)' }}>
                      {it.estado === 'error' ? it.ultimoError : `Pendiente de subir${it.intentos ? `, ${it.intentos} ${it.intentos === 1 ? 'intento' : 'intentos'}` : ''}`}
                    </span>
                  </span>
                  {it.estado === 'error' && <>
                    <button className="btn btn-secondary" onClick={async () => { await actualizarCola(reactivar(colaRef.current, it.clave)); subir(); }}>Reintentar</button>
                    <button className="btn btn-danger" onClick={() => actualizarCola(descartar(colaRef.current, it.clave))}>Descartar</button>
                  </>}
                </li>
              ))}
            </ul>
          )}
          </div>
        </div>
      )}
      {!guardaLocal && (
        <p className="alert alert-warning" role="status" style={{ marginBottom: '1rem' }}>
          Este navegador no guarda datos en el teléfono: si no hay señal, no cierres esta pantalla hasta que se suba lo pendiente.
        </p>
      )}

      {viaje ? (
        <DetalleViaje
          viaje={viaje} cola={cola} registros={registros} totales={totales} errorReg={errorReg} uid={uid}
          onVolver={() => setSelId(null)} onAgregar={agregar}
          onAnular={async (rid) => {
            try { await api.delete(`${API_PAQ}/envios/${viaje.id}/registros/${rid}`); await cargarRegistros(viaje.id); }
            catch (err) { setErrorReg(mensajeError(err, 'No se pudo anular. Probá de nuevo con señal.')); }
          }}
        />
      ) : (
        <>
          <div className="section-header">
            <div>
              <h2 className="section-title"><IconTruck size={18} stroke={1.8} aria-hidden="true" className="ico" /> Mis viajes</h2>
              <p style={{ fontSize: '.85rem', color: 'var(--text2)', marginTop: '.2rem' }}>Tocá un viaje para marcar cómo va y cargar fotos y gastos.</p>
            </div>
            <button className="btn btn-secondary" onClick={() => { setCargando(true); cargarViajes(); }} aria-label="Actualizar"><IconRefresh size={18} stroke={1.8} aria-hidden="true" className="ico" /></button>
          </div>
          {errorCarga && <p className="alert alert-error" role="alert" style={{ marginBottom: '1rem' }}>{errorCarga}</p>}
          {cargando ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '.75rem', color: 'var(--text2)', padding: '2rem 0' }}><span className="spinner" /> Cargando tus viajes…</div>
          ) : sinPerfil ? (
            <div className="empty-state"><div className="empty-icon"><IconTruck size={44} stroke={1.8} aria-hidden="true" className="ico" /></div>
              <p>Tu usuario todavía no está vinculado a un chofer. Pedile a administración que lo vincule en Repartidores.</p></div>
          ) : viajes.length === 0 ? (
            <div className="empty-state"><div className="empty-icon"><IconTruck size={44} stroke={1.8} aria-hidden="true" className="ico" /></div><p>No tenés viajes asignados.</p></div>
          ) : (
            <div style={{ display: 'grid', gap: '.6rem' }}>
              {viajes.map(v => {
                const pend = pendientesDe(cola, v.id).length;
                return (
                  <button key={v.id} type="button" className="card" onClick={() => abrirViaje(v.id)}
                    style={{ display: 'flex', alignItems: 'center', gap: '.75rem', padding: '1rem', textAlign: 'left', cursor: 'pointer', width: '100%', color: 'inherit', font: 'inherit' }}>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'flex', gap: '.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
                        <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1rem', color: 'var(--text)' }}>{v.nroEnvio}</strong>
                        <EstadoEnvioBadge estado={v.estado} />
                        {pend > 0 && <span className="badge badge-amber badge--ico"><IconClock size={14} stroke={2} aria-hidden="true" className="ico" /> {pend} sin subir</span>}
                      </span>
                      <span style={{ display: 'block', fontSize: '.88rem', color: 'var(--text)', marginTop: '.3rem' }}>
                        <IconMapPin size={16} stroke={1.8} aria-hidden="true" className="ico" /> {[v.direccionOrigen, v.direccionDestino].filter(Boolean).join(' a ') || 'Sin destino cargado'}
                      </span>
                      <span style={{ display: 'block', fontSize: '.8rem', color: 'var(--text2)', marginTop: '.15rem' }}>{[v.clienteNombre, v.descripcion, v.fecha].filter(Boolean).join(' · ')}</span>
                      <Progreso viaje={v} cola={cola} />
                    </span>
                    <IconChevronRight size={22} stroke={1.8} aria-hidden="true" className="ico" style={{ color: 'var(--text2)' }} />
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Tres pasos: cargado, salió, llegó. */
function Progreso({ viaje, cola }: { viaje: Envio; cola: ItemCola[] }) {
  return (
    <span style={{ display: 'flex', gap: '.35rem', marginTop: '.5rem', flexWrap: 'wrap' }} aria-label="Avance del viaje">
      {HITOS.map(h => {
        const hecho = !!viaje.hitos[h]; const pend = !hecho && !!hitoPendiente(cola, viaje.id, h);
        return (
          <span key={h} className={`badge ${hecho ? 'badge-green' : pend ? 'badge-amber' : 'badge-gray'} badge--ico`}>
            {hecho ? <IconCircleCheck size={14} stroke={2} aria-hidden="true" className="ico" /> : pend ? <IconClock size={14} stroke={2} aria-hidden="true" className="ico" /> : null}
            {HITO_LABEL[h]}{hecho ? '' : pend ? ' (sin subir)' : ' (falta)'}
          </span>
        );
      })}
    </span>
  );
}

function DetalleViaje({ viaje, cola, registros, totales, errorReg, uid, onVolver, onAgregar, onAnular }: {
  viaje: Envio; cola: ItemCola[]; registros: Registro[]; totales: Totales | null; errorReg: string | null; uid: string;
  onVolver: () => void; onAgregar: (op: Operacion, descripcion: string) => Promise<void>; onAnular: (rid: string) => Promise<void>;
}) {
  const [confirmar, setConfirmar] = useState<Hito | null>(null);
  const [aviso, setAviso] = useState<{ text: string; ok: boolean } | null>(null);
  const cerrado = viaje.estado === 'cancelado' || viaje.estado === 'devuelto';

  // Horarios y km: se arranca de lo guardado; lo que se cambie se encola junto.
  const [hor, setHor] = useState<Record<string, string>>(() => ({
    cargaInicio: String(viaje.horarios.cargaInicio || ''), cargaFin: String(viaje.horarios.cargaFin || ''),
    descargaInicio: String(viaje.horarios.descargaInicio || ''), descargaFin: String(viaje.horarios.descargaFin || ''),
  }));
  const [km, setKm] = useState({ inicial: viaje.km.inicial != null ? String(viaje.km.inicial) : '', final: viaje.km.final != null ? String(viaje.km.final) : '', recorrido: viaje.km.recorrido != null && viaje.km.inicial == null ? String(viaje.km.recorrido) : '' });
  const [errorOp, setErrorOp] = useState<string | null>(null);

  const [form, setForm] = useState<{ tipo: TipoRegistro; monto: string; litros: string; nota: string; foto: string } | null>(null);
  const [procesandoFoto, setProcesandoFoto] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);

  const siguiente = HITOS.find(h => !viaje.hitos[h] && !hitoPendiente(cola, viaje.id, h)) || null;

  const marcar = async (h: Hito) => {
    if (confirmar !== h) { setConfirmar(h); window.setTimeout(() => setConfirmar(c => (c === h ? null : c)), 5000); return; }
    setConfirmar(null);
    await onAgregar({ tipo: 'hito', envioId: viaje.id, hito: h, fecha: new Date().toISOString() }, `${viaje.nroEnvio}: ${HITO_DESCRIPCION[h]}`);
    setAviso({ text: `${HITO_DESCRIPCION[h]}: guardado.`, ok: true });
  };

  const guardarOperacion = async () => {
    setErrorOp(null);
    const e = validarKm(km.inicial, km.final);
    if (e) { setErrorOp(e); return; }
    for (const [a, b, n] of [['cargaInicio', 'cargaFin', 'la carga'], ['descargaInicio', 'descargaFin', 'la descarga']] as const) {
      if (hor[a] && hor[b] && hor[b] < hor[a]) { setErrorOp(`El fin de ${n} no puede ser anterior al inicio.`); return; }
    }
    const datos: Record<string, string | number | null> = { ...hor, kmInicial: numero(km.inicial), kmFinal: numero(km.final) };
    if (km.inicial.trim() === '' && km.final.trim() === '') datos.kmRecorrido = numero(km.recorrido);
    await onAgregar({ tipo: 'operacion', envioId: viaje.id, datos }, `${viaje.nroEnvio}: horarios y km`);
    setAviso({ text: 'Horarios y km: guardados.', ok: true });
  };

  const elegirFoto = async (file: File | undefined) => {
    if (!file || !form) return;
    setProcesandoFoto(true); setErrorForm(null);
    try { const foto = await comprimirFoto(file); setForm(f => (f ? { ...f, foto } : f)); }
    catch (err) { setErrorForm(err instanceof Error ? err.message : 'No se pudo leer la foto.'); }
    setProcesandoFoto(false);
  };

  const guardarRegistro = async () => {
    if (!form) return;
    const def = REGISTROS.find(r => r.tipo === form.tipo)!;
    const monto = numero(form.monto);
    if (def.monto && !(monto && monto > 0)) { setErrorForm('Cargá el monto.'); return; }
    if (def.foto === 'obligatoria' && !form.foto) { setErrorForm('Sacá o elegí la foto.'); return; }
    const litros = numero(form.litros);
    if (litros !== null && (!Number.isFinite(litros) || litros < 0)) { setErrorForm('Los litros tienen que ser un número.'); return; }
    await onAgregar({
      tipo: 'registro', envioId: viaje.id,
      registro: { tipo: form.tipo, monto: monto ?? 0, litros: litros ?? 0, nota: form.nota.trim(), foto: form.foto || undefined, capturadoEn: new Date().toISOString() },
    }, `${viaje.nroEnvio}: ${def.label}${monto ? ` ${fmtPesos(monto)}` : ''}`);
    setForm(null); setAviso({ text: `${def.label}: guardado.`, ok: true });
  };

  const pendReg = pendientesDe(cola, viaje.id).filter(i => i.op.tipo === 'registro');
  const validos = registros.filter(r => !r.anulado);

  return (
    <div>
      <button className="btn btn-secondary" onClick={onVolver} style={{ marginBottom: '1rem' }}><IconArrowLeft size={18} stroke={1.8} aria-hidden="true" className="ico" /> Mis viajes</button>

      <div className="card" style={{ padding: '1rem', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem', fontWeight: 800, color: 'var(--text)', margin: 0 }}>{viaje.nroEnvio}</h2>
          <EstadoEnvioBadge estado={viaje.estado} />
          {viaje.facturado && <span className="badge badge-green">Facturado</span>}
        </div>
        <dl style={{ display: 'grid', gap: '.35rem', margin: '.75rem 0 0', fontSize: '.9rem' }}>
          {viaje.direccionOrigen && <div><dt style={{ display: 'inline', color: 'var(--text2)' }}>Carga en: </dt><dd style={{ display: 'inline', margin: 0, color: 'var(--text)' }}>{viaje.direccionOrigen}</dd></div>}
          <div><dt style={{ display: 'inline', color: 'var(--text2)' }}>Destino: </dt><dd style={{ display: 'inline', margin: 0, color: 'var(--text)' }}>{[viaje.direccionDestino, viaje.localidadDestino].filter(Boolean).join(', ') || 'Sin cargar'}</dd></div>
          {viaje.clienteNombre && <div><dt style={{ display: 'inline', color: 'var(--text2)' }}>Cliente: </dt><dd style={{ display: 'inline', margin: 0, color: 'var(--text)' }}>{viaje.clienteNombre}{viaje.clienteTelefono ? `, ${viaje.clienteTelefono}` : ''}</dd></div>}
          {(viaje.descripcion || viaje.bultos > 0 || viaje.pesoKg > 0) && <div><dt style={{ display: 'inline', color: 'var(--text2)' }}>Carga: </dt><dd style={{ display: 'inline', margin: 0, color: 'var(--text)' }}>{[viaje.descripcion, viaje.bultos ? `${viaje.bultos} bultos` : '', viaje.pesoKg ? `${viaje.pesoKg} kg` : ''].filter(Boolean).join(', ')}</dd></div>}
          {viaje.notas && <div><dt style={{ display: 'inline', color: 'var(--text2)' }}>Notas: </dt><dd style={{ display: 'inline', margin: 0, color: 'var(--text)' }}>{viaje.notas}</dd></div>}
        </dl>
      </div>

      {aviso && <p className={`alert ${aviso.ok ? 'alert-success' : 'alert-error'}`} role="status" style={{ marginBottom: '1rem' }}>{aviso.text}{aviso.ok && ' Si no hay señal, se sube solo cuando vuelva.'}</p>}

      {/* Hitos */}
      <section className="card" style={{ padding: '1rem', marginBottom: '1rem' }} aria-labelledby="t-hitos">
        <h3 id="t-hitos" style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text)', marginBottom: '.75rem' }}>¿Cómo va el viaje?</h3>
        <div style={{ display: 'grid', gap: '.6rem' }}>
          {HITOS.map(h => {
            const hecho = viaje.hitos[h]; const pend = hitoPendiente(cola, viaje.id, h);
            if (hecho || pend) {
              return (
                <div key={h} className={`alert ${hecho ? 'alert-success' : 'alert-warning'}`} style={{ alignItems: 'center', flexWrap: 'wrap', margin: 0, minHeight: 56 }}>
                  <span style={{ fontWeight: 700 }}>{HITO_DESCRIPCION[h]}</span>
                  <span style={{ marginLeft: 'auto', fontSize: '.85rem' }}>{fmtFechaHora(hecho ? hecho.fecha : pend!.fecha)}{!hecho && ', sin subir'}</span>
                </div>
              );
            }
            const habilitado = h === siguiente && !cerrado;
            return (
              <button key={h} type="button" className={`btn ${habilitado ? (confirmar === h ? 'btn-danger' : 'btn-primary') : 'btn-secondary'}`} style={GRANDE}
                disabled={!habilitado} onClick={() => marcar(h)} aria-live="polite">
                {confirmar === h ? `Tocá de nuevo para confirmar: ${HITO_DESCRIPCION[h]}` : `Marcar: ${HITO_DESCRIPCION[h]}`}
              </button>
            );
          })}
        </div>
        {cerrado && <p style={{ fontSize: '.85rem', color: 'var(--text2)', marginTop: '.6rem' }}>Este viaje está cerrado.</p>}
      </section>

      {/* Horarios y km */}
      <section className="card" style={{ padding: '1rem', marginBottom: '1rem' }} aria-labelledby="t-op">
        <h3 id="t-op" style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text)', marginBottom: '.75rem' }}><IconRoad size={18} stroke={1.8} aria-hidden="true" className="ico" /> Horarios y kilómetros</h3>
        <div style={{ display: 'grid', gap: '.75rem' }}>
          {HORARIOS.map(({ campo, label }) => (
            <div key={campo}>
              <label style={L} htmlFor={`h-${campo}`}>{label}</label>
              <div style={{ display: 'flex', gap: '.5rem' }}>
                <input id={`h-${campo}`} type="datetime-local" className="input" style={{ flex: 1, minHeight: 48, fontSize: '1rem' }} value={hor[campo]} disabled={viaje.facturado}
                  onChange={e => setHor(x => ({ ...x, [campo]: e.target.value }))} />
                <button type="button" className="btn btn-secondary" style={{ minHeight: 48 }} disabled={viaje.facturado} onClick={() => setHor(x => ({ ...x, [campo]: ahoraLocal() }))}>Ahora</button>
              </div>
            </div>
          ))}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '.75rem' }}>
            <div><label style={L} htmlFor="km-ini">Km inicial (odómetro)</label><input id="km-ini" className="input" inputMode="decimal" style={{ minHeight: 48, fontSize: '1rem' }} value={km.inicial} disabled={viaje.facturado} onChange={e => setKm(k => ({ ...k, inicial: e.target.value }))} /></div>
            <div><label style={L} htmlFor="km-fin">Km final (odómetro)</label><input id="km-fin" className="input" inputMode="decimal" style={{ minHeight: 48, fontSize: '1rem' }} value={km.final} disabled={viaje.facturado} onChange={e => setKm(k => ({ ...k, final: e.target.value }))} /></div>
          </div>
          {km.inicial.trim() === '' && km.final.trim() === '' && (
            <div><label style={L} htmlFor="km-rec">O solo los km recorridos</label><input id="km-rec" className="input" inputMode="decimal" style={{ minHeight: 48, fontSize: '1rem' }} value={km.recorrido} disabled={viaje.facturado} onChange={e => setKm(k => ({ ...k, recorrido: e.target.value }))} /></div>
          )}
          {viaje.km.recorrido != null && <p style={{ fontSize: '.88rem', color: 'var(--text)' }}>Recorrido guardado: <strong>{viaje.km.recorrido} km</strong></p>}
          {errorOp && <p className="alert alert-error" role="alert" style={{ margin: 0 }}>{errorOp}</p>}
          {viaje.facturado
            ? <p style={{ fontSize: '.85rem', color: 'var(--text2)' }}>El viaje ya está facturado: si hay que corregir algo, avisale a administración.</p>
            : <button type="button" className="btn btn-primary" style={GRANDE} onClick={guardarOperacion}>Guardar horarios y km</button>}
        </div>
      </section>

      {/* Registros */}
      <section className="card" style={{ padding: '1rem', marginBottom: '1rem' }} aria-labelledby="t-reg">
        <h3 id="t-reg" style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text)', marginBottom: '.75rem' }}>Fotos y gastos</h3>
        {!form ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '.6rem' }}>
            {REGISTROS.map(r => (
              <button key={r.tipo} type="button" className="btn btn-secondary" style={{ ...GRANDE, minHeight: 72, flexDirection: 'column' }}
                onClick={() => { setErrorForm(null); setForm({ tipo: r.tipo, monto: '', litros: '', nota: '', foto: '' }); }}>
                <r.Icon size={24} stroke={1.8} aria-hidden="true" className="ico" /> {r.label}
              </button>
            ))}
          </div>
        ) : (() => {
          const def = REGISTROS.find(r => r.tipo === form.tipo)!;
          return (
            <div style={{ display: 'grid', gap: '.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
                <def.Icon size={22} stroke={1.8} aria-hidden="true" className="ico" />
                <strong style={{ flex: 1, color: 'var(--text)' }}>{def.label}</strong>
                <button type="button" className="btn btn-secondary" onClick={() => setForm(null)} aria-label="Cancelar"><IconX size={18} stroke={2} aria-hidden="true" className="ico" /></button>
              </div>
              {def.foto !== 'no' && (
                <div>
                  <label className="btn btn-secondary" style={{ ...GRANDE, cursor: 'pointer' }}>
                    <IconCamera size={22} stroke={1.8} aria-hidden="true" className="ico" />
                    {form.foto ? 'Cambiar foto' : `Sacar o elegir foto${def.foto === 'opcional' ? ' (opcional)' : ''}`}
                    {/* Sin "capture": el celular ofrece cámara o galería */}
                    <input type="file" accept="image/*" style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} onChange={e => elegirFoto(e.target.files?.[0])} />
                  </label>
                  {procesandoFoto && <p style={{ fontSize: '.85rem', color: 'var(--text2)', marginTop: '.4rem' }}><span className="spinner" style={{ width: 12, height: 12 }} /> Achicando la foto…</p>}
                  {form.foto && <img src={form.foto} alt="Vista previa de la foto" style={{ marginTop: '.5rem', maxHeight: 180, maxWidth: '100%', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }} />}
                </div>
              )}
              {def.monto && <div><label style={L} htmlFor="reg-monto">Monto ($)</label><input id="reg-monto" className="input" inputMode="decimal" style={{ minHeight: 48, fontSize: '1.1rem' }} value={form.monto} onChange={e => setForm(f => (f ? { ...f, monto: e.target.value } : f))} /></div>}
              {form.tipo === 'combustible' && <div><label style={L} htmlFor="reg-litros">Litros</label><input id="reg-litros" className="input" inputMode="decimal" style={{ minHeight: 48, fontSize: '1.1rem' }} value={form.litros} onChange={e => setForm(f => (f ? { ...f, litros: e.target.value } : f))} /></div>}
              <div><label style={L} htmlFor="reg-nota">Nota (opcional)</label><input id="reg-nota" className="input" style={{ minHeight: 48 }} value={form.nota} onChange={e => setForm(f => (f ? { ...f, nota: e.target.value } : f))} /></div>
              {errorForm && <p className="alert alert-error" role="alert" style={{ margin: 0 }}>{errorForm}</p>}
              <button type="button" className="btn btn-primary" style={GRANDE} disabled={procesandoFoto} onClick={guardarRegistro}>Guardar {def.label.toLowerCase()}</button>
            </div>
          );
        })()}

        {errorReg && <p className="alert alert-error" role="alert" style={{ marginTop: '.75rem' }}>{errorReg}</p>}
        {totales && (validos.length > 0) && (
          <p style={{ fontSize: '.88rem', color: 'var(--text)', marginTop: '1rem' }}>
            Combustible {fmtPesos(totales.combustible)}{totales.litros ? ` (${totales.litros} L)` : ''} · Adelantos {fmtPesos(totales.adelantos)} · Tickets {fmtPesos(totales.tickets)} · Remitos {totales.remitos}
          </p>
        )}
        {(pendReg.length > 0 || validos.length > 0) && (
          <ul style={{ listStyle: 'none', padding: 0, margin: '.75rem 0 0', display: 'grid', gap: '.5rem' }}>
            {pendReg.map(it => {
              const r = (it.op as OpRegistro).registro;
              return (
                <li key={it.clave} style={{ display: 'flex', gap: '.6rem', alignItems: 'center', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '.5rem' }}>
                  {r.foto ? <img src={r.foto} alt="" style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 6 }} /> : <IconPackage size={28} stroke={1.6} aria-hidden="true" className="ico" />}
                  <span style={{ flex: 1, minWidth: 0, fontSize: '.88rem', color: 'var(--text)' }}>
                    <strong>{LABEL_REG[r.tipo]}</strong>{r.monto ? ` ${fmtPesos(r.monto)}` : ''}{r.litros ? `, ${r.litros} L` : ''}
                    <span style={{ display: 'block', fontSize: '.78rem', color: it.estado === 'error' ? 'var(--red)' : 'var(--amber)' }}>
                      {it.estado === 'error' ? it.ultimoError : 'Pendiente de subir'}
                    </span>
                  </span>
                </li>
              );
            })}
            {validos.map(r => (
              <li key={r.id} style={{ display: 'flex', gap: '.6rem', alignItems: 'center', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '.5rem' }}>
                {r.fotoUrl
                  ? <a href={r.fotoUrl} target="_blank" rel="noopener noreferrer" aria-label={`Ver foto de ${LABEL_REG[r.tipo]}`}><img src={r.fotoUrl} alt="" style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 6 }} /></a>
                  : <IconPhoto size={28} stroke={1.6} aria-hidden="true" className="ico" style={{ color: 'var(--text2)' }} />}
                <span style={{ flex: 1, minWidth: 0, fontSize: '.88rem', color: 'var(--text)' }}>
                  <strong>{LABEL_REG[r.tipo]}</strong>{r.monto ? ` ${fmtPesos(r.monto)}` : ''}{r.litros ? `, ${r.litros} L` : ''}
                  <span style={{ display: 'block', fontSize: '.78rem', color: 'var(--text2)' }}>{fmtFechaHora(r.capturadoEn)}{r.nota ? `, ${r.nota}` : ''}</span>
                </span>
                {r.creadoPorUid === uid && !viaje.facturado && (
                  <button type="button" className="btn btn-secondary" aria-label={`Anular ${LABEL_REG[r.tipo]}`}
                    onClick={() => { if (window.confirm(`¿Anular ${LABEL_REG[r.tipo].toLowerCase()}?`)) onAnular(r.id); }}>
                    <IconTrash size={18} stroke={1.8} aria-hidden="true" className="ico" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
