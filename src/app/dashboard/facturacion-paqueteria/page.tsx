'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { serializarFirestore } from '@/lib/utils';
import { API_PAQ, lista as listaDe, mensajeError, normEnvio } from '@/lib/envios';
import { useEmpresaTipo } from '@/hooks/useEmpresaTipo';
import { IconCash, IconTrash, IconPencil } from '@tabler/icons-react';

const ESTADOS_FAC = ['Pendiente', 'Pagada'] as const;

interface Factura {
  id: string; clienteId: string; clienteNombre: string; fecha: string;
  enviosIds: string[]; subtotal: number; descuento: number; total: number;
  estado: string; observaciones: string;
}
interface FormState {
  id: string; clienteId: string; fecha: string;
  enviosIds: string[]; descuento: string; estado: string; observaciones: string;
}
interface Envio { id: string; nroEnvio: string; clienteNombre: string; monto: number; estado: string; }
interface Selectable { id: string; nombre: string; }

function normFac(f: Record<string, unknown>): Factura {
  const ids = Array.isArray(f.enviosIds) ? f.enviosIds.map(String) : Array.isArray(f.envios) ? f.envios.map(String) : [];
  const est = String(f.estado || 'pendiente').toLowerCase();
  return {
    id:            String(f.id            || ''),
    clienteId:     String(f.clienteId     || f.cliente_id  || ''),
    clienteNombre: String(f.clienteNombre || f.cliente     || ''),
    fecha:         String(f.fecha         || f.FECHA       || ''),
    enviosIds:     ids,
    subtotal:      Number(f.subtotal      || 0),
    descuento:     Number(f.descuento     || 0),
    total:         Number(f.total         || 0),
    estado:        est === 'pagada' ? 'Pagada' : est === 'anulada' ? 'Anulada' : 'Pendiente',
    observaciones: String(f.observaciones || ''),
  };
}

const fmt = (n: number) =>
  n.toLocaleString('es-AR', { style:'currency', currency:'ARS', maximumFractionDigits:0 });
const L: React.CSSProperties = {display:'block',fontSize:'.78rem',color:'var(--text3)',marginBottom:'.3rem',fontWeight:500};
const EMPTY: FormState = { id:'', clienteId:'', fecha:'', enviosIds:[], descuento:'0', estado:'Pendiente', observaciones:'' };

export default function FacturacionPaqueteriaPage() {
  const router = useRouter();
  const { tipo, loading: tipoLoading } = useEmpresaTipo();

  const [lista,      setLista]      = useState<Factura[]>([]);
  const [clientes,   setClientes]   = useState<Selectable[]>([]);
  const [envios,     setEnvios]     = useState<Envio[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [filtroEst,  setFiltroEst]  = useState('');
  const [modal,      setModal]      = useState(false);
  const [form,       setForm]       = useState<FormState>(EMPTY);
  const [saving,     setSaving]     = useState(false);
  const [pagandoId,  setPagandoId]  = useState<string|null>(null);
  const [delId,      setDelId]      = useState<string|null>(null);
  const [msg,        setMsg]        = useState<{text:string;ok:boolean}|null>(null);
  const [errorCarga, setErrorCarga] = useState<string|null>(null);

  useEffect(() => {
    if (!tipoLoading && tipo !== null && tipo !== 'paqueteria') router.replace('/dashboard');
  }, [tipo, tipoLoading, router]);

  const cargar = async () => {
    setLoading(true); setErrorCarga(null);
    const [facRes, cliRes, envRes] = await Promise.allSettled([
      api.get(`${API_PAQ}/facturas?porPagina=500`),
      api.get(`${API_PAQ}/clientes`),
      api.get(`${API_PAQ}/envios?porPagina=500`),
    ]);
    const errores: string[] = [];
    if (facRes.status==='fulfilled') setLista(listaDe<Record<string,unknown>>(facRes.value.data, 'facturas').map(serializarFirestore).map(normFac));
    else errores.push('facturas: ' + mensajeError(facRes.reason));
    if (cliRes.status==='fulfilled')
      setClientes(listaDe<Record<string,unknown>>(cliRes.value.data, 'clientes')
        .map(c => ({ id:String(c.id||''), nombre:String(c.nombre||'') })));
    else errores.push('clientes: ' + mensajeError(cliRes.reason));
    if (envRes.status==='fulfilled')
      setEnvios(listaDe(envRes.value.data, 'envios').map(normEnvio).filter(e => !e.facturado).map(e => ({
        id:e.id, nroEnvio:e.nroEnvio, clienteNombre:e.clienteNombre, monto:e.precio, estado:e.estado,
      })));
    else errores.push('envíos: ' + mensajeError(envRes.reason));
    if (errores.length) setErrorCarga('No se pudo cargar ' + errores.join('; '));
    setLoading(false);
  };
  useEffect(() => { if (tipo==='paqueteria') cargar(); }, [tipo]);

  // Calcular subtotal en base a envíos seleccionados
  const subtotalForm = form.enviosIds.reduce((s, id) => {
    const e = envios.find(e=>e.id===id);
    return s + (e?.monto||0);
  }, 0);
  const totalForm = Math.max(0, subtotalForm - Number(form.descuento||0));

  // Envíos disponibles para el cliente seleccionado
  const enviosCliente = form.clienteId
    ? envios.filter(e => {
        const cli = clientes.find(c=>c.id===form.clienteId);
        return !form.clienteId || e.clienteNombre === cli?.nombre || true; // mostrar todos si no podemos filtrar por id
      })
    : envios;

  const sf = (k: keyof Omit<FormState,'enviosIds'>) =>
    (ev: React.ChangeEvent<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>) =>
      setForm(f => ({ ...f, [k]: ev.target.value }));

  const toggleEnvio = (id: string) =>
    setForm(f => ({
      ...f,
      enviosIds: f.enviosIds.includes(id) ? f.enviosIds.filter(x=>x!==id) : [...f.enviosIds, id],
    }));

  const abrir = (f?: Factura) => {
    setForm(f ? { id:f.id, clienteId:f.clienteId, fecha:f.fecha, enviosIds:f.enviosIds,
      descuento:String(f.descuento||0), estado:f.estado, observaciones:f.observaciones }
    : { ...EMPTY, fecha:new Date().toISOString().split('T')[0] });
    setMsg(null); setModal(true);
  };
  const cerrar = () => { setModal(false); setMsg(null); };

  const guardar = async () => {
    if (!form.clienteId) { setMsg({ text:'Seleccioná un cliente', ok:false }); return; }
    setSaving(true); setMsg(null);
    const cli = clientes.find(c => c.id === form.clienteId);
    const payload = {
      clienteId: form.clienteId, clienteNombre: cli?.nombre || '', fecha: form.fecha, envios: form.enviosIds,
      descuento: Number(form.descuento) || 0, subtotal: subtotalForm, total: totalForm, observaciones: form.observaciones,
    };
    try {
      if (form.id) await api.put(`${API_PAQ}/facturas/${form.id}`, { fecha: form.fecha, observaciones: form.observaciones });
      else await api.post(`${API_PAQ}/facturas`, payload);
      cerrar(); cargar();
    } catch (err) { setMsg({ text: mensajeError(err, 'No se pudo guardar la factura.'), ok:false }); }
    setSaving(false);
  };

  const marcarPagada = async (id: string, ev: React.MouseEvent) => {
    ev.stopPropagation();
    setPagandoId(id);
    try { await api.put(`${API_PAQ}/facturas/${id}/pagar`); cargar(); }
    catch (err) { setErrorCarga(mensajeError(err, 'No se pudo marcar como pagada.')); }
    setPagandoId(null);
  };

  const eliminar = async (id: string) => {
    try { await api.delete(`${API_PAQ}/facturas/${id}`); setDelId(null); cargar(); }
    catch (err) { setDelId(null); setErrorCarga(mensajeError(err, 'No se pudo anular la factura.')); }
  };

  const filtrados = filtroEst ? lista.filter(f=>f.estado===filtroEst) : lista;
  const totalPendiente = lista.filter(f=>f.estado==='Pendiente').reduce((s,f)=>s+f.total,0);
  const totalCobrado   = lista.filter(f=>f.estado==='Pagada').reduce((s,f)=>s+f.total,0);

  if (tipoLoading) return <div style={{padding:'2rem',color:'var(--text3)'}}><span className="spinner"/> Verificando…</div>;
  if (tipo !== 'paqueteria') return null;

  return (
    <div>
      <div className="section-header">
        <div>
          <h2 className="section-title"><IconCash size={16} stroke={1.8} aria-hidden="true" className="ico" /> Facturación Paquetería</h2>
          <p style={{fontSize:'.82rem',color:'var(--text3)',marginTop:'.2rem'}}>
            {filtrados.length} factura{filtrados.length!==1?'s':''}
          </p>
        </div>
        <button className="btn btn-primary" onClick={()=>abrir()}>+ Nueva factura</button>
      </div>

      {/* Resumen */}
      {errorCarga && <p className="alert alert-error" role="alert" style={{marginBottom:'1rem'}}>{errorCarga}</p>}

      <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:'1rem',marginBottom:'1.25rem'}}>
        <div className="stat-card"><p className="stat-label">Total facturas</p><p className="stat-value" style={{color:'var(--text)'}}>{lista.length}</p></div>
        <div className="stat-card"><p className="stat-label">Pendiente</p><p className="stat-value" style={{color:'var(--amber)'}}>{fmt(totalPendiente)}</p></div>
        <div className="stat-card"><p className="stat-label">Cobrado</p><p className="stat-value" style={{color:'var(--green)'}}>{fmt(totalCobrado)}</p></div>
      </div>

      <div className="filter-bar">
        {ESTADOS_FAC.map(s => (
          <button key={s} className={filtroEst===s?'btn btn-primary':'btn btn-secondary'}
            style={{fontSize:'.82rem'}} onClick={()=>setFiltroEst(filtroEst===s?'':s)}>{s}</button>
        ))}
        {filtroEst && <button className="btn btn-secondary" style={{fontSize:'.78rem'}} onClick={()=>setFiltroEst('')}>✕ Todos</button>}
      </div>

      {loading ? (
        <div style={{display:'flex',alignItems:'center',gap:'.75rem',color:'var(--text3)',padding:'2rem'}}><span className="spinner"/> Cargando…</div>
      ) : filtrados.length === 0 ? (
        <div className="empty-state"><div className="empty-icon"><IconCash size={44} stroke={1.8} aria-hidden="true" className="ico" /></div><p>Sin facturas</p></div>
      ) : (
        <div style={{display:'flex',flexDirection:'column',gap:'.4rem'}}>
          {filtrados.map(f => (
            <div key={f.id} className="card"
              style={{display:'flex',alignItems:'center',gap:'1rem',padding:'.75rem 1rem',cursor:'pointer'}}
              onClick={()=>abrir(f)}>
              <div style={{flex:1,minWidth:0}}>
                <div style={{display:'flex',alignItems:'center',gap:'.5rem',flexWrap:'wrap'}}>
                  <span style={{fontSize:'.88rem',fontWeight:600,color:'var(--text)'}}>{f.clienteNombre||'Sin cliente'}</span>
                  <span className={`badge ${f.estado==='Pagada'?'badge-green':'badge-amber'}`}>{f.estado}</span>
                  {f.enviosIds.length>0 && <span className="badge badge-gray">{f.enviosIds.length} envío{f.enviosIds.length!==1?'s':''}</span>}
                </div>
                <p style={{fontSize:'.78rem',color:'var(--text3)',marginTop:'.15rem'}}>
                  {f.fecha}
                  {f.descuento>0 && ` · Desc: ${fmt(f.descuento)}`}
                </p>
              </div>
              <p style={{fontSize:'1rem',fontWeight:700,color:'var(--text)',whiteSpace:'nowrap'}}>{fmt(f.total)}</p>
              {f.estado!=='Pagada' && (
                <button className="btn btn-primary" style={{fontSize:'.72rem',padding:'.3rem .7rem',flexShrink:0}}
                  disabled={pagandoId===f.id}
                  onClick={ev=>marcarPagada(f.id, ev)}>
                  {pagandoId===f.id?<span className="spinner" style={{width:10,height:10}}/>:'✓ Pagada'}
                </button>
              )}
              {delId===f.id ? (
                <div style={{display:'flex',gap:'.4rem'}} onClick={ev=>ev.stopPropagation()}>
                  <button className="btn btn-danger" style={{fontSize:'.72rem',padding:'.3rem .6rem'}} onClick={()=>eliminar(f.id)}>Confirmar</button>
                  <button className="btn btn-secondary" style={{fontSize:'.72rem',padding:'.3rem .6rem'}} onClick={()=>setDelId(null)}>✕</button>
                </div>
              ) : (
                <button className="btn btn-secondary" style={{fontSize:'.72rem',padding:'.3rem .6rem'}}
                  onClick={ev=>{ev.stopPropagation();setDelId(f.id);}}><IconTrash size={20} stroke={1.8} aria-hidden="true" className="ico" /></button>
              )}
            </div>
          ))}
        </div>
      )}

      {modal && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.65)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:50,padding:'1rem'}}
          onClick={ev=>{if(ev.target===ev.currentTarget)cerrar();}}>
          <div className="card" style={{width:'100%',maxWidth:'580px',maxHeight:'90vh',overflowY:'auto',padding:'1.5rem'}}>
            <h3 style={{fontSize:'1rem',fontWeight:700,color:'var(--text)',marginBottom:'1.25rem'}}>
              {form.id?<><IconPencil size={16} stroke={1.8} aria-hidden="true" className="ico" />{" Editar factura"}</>:'+ Nueva factura'}
            </h3>
            <div className="form-grid">
              <div className="form-grid form-grid-2">
                <div>
                  <label style={L}>Cliente *</label>
                  <select className="select" value={form.clienteId} onChange={sf('clienteId')}>
                    <option value="">Seleccioná</option>
                    {clientes.map(c=><option key={c.id} value={c.id}>{c.nombre}</option>)}
                  </select>
                </div>
                <div><label style={L}>Fecha</label><input type="date" className="input" value={form.fecha} onChange={sf('fecha')}/></div>
              </div>

              {/* Multi-select envíos */}
              <div>
                <label style={L}>Envíos incluidos ({form.enviosIds.length} sel.) · Subtotal: {fmt(subtotalForm)}</label>
                {enviosCliente.length === 0 ? (
                  <p style={{fontSize:'.82rem',color:'var(--text3)'}}>Sin envíos disponibles</p>
                ) : (
                  <div style={{maxHeight:180,overflowY:'auto',border:'1px solid var(--border2)',borderRadius:'var(--radius)',padding:'.25rem'}}>
                    {enviosCliente.map(e => {
                      const sel = form.enviosIds.includes(e.id);
                      return (
                        <div key={e.id} onClick={()=>toggleEnvio(e.id)}
                          style={{display:'flex',alignItems:'center',gap:'.6rem',padding:'.4rem .6rem',cursor:'pointer',
                            borderRadius:'var(--radius)',background:sel?'var(--blue-dim)':'transparent',
                            borderLeft:sel?'3px solid var(--blue)':'3px solid transparent',transition:'background 150ms'}}>
                          <span style={{width:16,height:16,borderRadius:3,border:`2px solid ${sel?'var(--blue)':'var(--border2)'}`,
                            background:sel?'var(--blue)':'transparent',display:'flex',alignItems:'center',justifyContent:'center',
                            flexShrink:0,fontSize:'.65rem',color:'#fff'}}>{sel?'✓':''}</span>
                          <div style={{flex:1,minWidth:0}}>
                            <p style={{fontSize:'.82rem',color:'var(--text)',fontWeight:sel?600:400}}>
                              {e.clienteNombre}
                              {e.nroEnvio && <span style={{fontFamily:'monospace',marginLeft:'.4rem',fontSize:'.72rem',color:'var(--text3)'}}>{e.nroEnvio}</span>}
                            </p>
                          </div>
                          {e.monto>0 && <span style={{fontSize:'.78rem',fontWeight:600,color:'var(--green)',whiteSpace:'nowrap'}}>{fmt(e.monto)}</span>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="form-grid form-grid-2">
                <div><label style={L}>Descuento ($)</label><input type="number" className="input" placeholder="0" value={form.descuento} onChange={sf('descuento')}/></div>
                <div>
                  <label style={L}>Estado</label>
                  <select className="select" value={form.estado} onChange={sf('estado')}>
                    {ESTADOS_FAC.map(s=><option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>

              {/* Totales */}
              <div style={{background:'var(--bg4)',borderRadius:'var(--radius)',padding:'.75rem 1rem',display:'grid',gap:'.3rem'}}>
                {[['Subtotal',subtotalForm,'var(--text)'],['Descuento',-Number(form.descuento||0),'var(--red)'],['Total',totalForm,'var(--green)']].map(([label,val,color])=>(
                  <div key={String(label)} style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                    <span style={{fontSize:'.82rem',color:'var(--text3)'}}>{label}</span>
                    <span style={{fontSize:'.95rem',fontWeight:700,color:String(color)}}>{fmt(Number(val))}</span>
                  </div>
                ))}
              </div>

              <div><label style={L}>Observaciones</label><textarea className="textarea" rows={2} value={form.observaciones} onChange={sf('observaciones')}/></div>
            </div>
            {msg && <p className={`alert ${msg.ok ? 'alert-success' : 'alert-error'}`} role={msg.ok ? 'status' : 'alert'} style={{ fontSize:'.82rem', marginTop:'.75rem' }}>{msg.text}</p>}
            <div style={{display:'flex',gap:'.75rem',marginTop:'1.25rem'}}>
              <button className="btn btn-secondary" style={{flex:1}} onClick={cerrar}>Cancelar</button>
              <button className="btn btn-primary" style={{flex:1}} onClick={guardar} disabled={saving}>
                {saving?<><span className="spinner" style={{width:12,height:12}}/>Guardando…</>:form.id?'Actualizar':'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
