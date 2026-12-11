'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { serializarFirestore } from '@/lib/utils';
import { API_PAQ, lista as listaDe, mensajeError } from '@/lib/envios';
import { useEmpresaTipo } from '@/hooks/useEmpresaTipo';
import { IconBike, IconTrash, IconPencil } from '@tabler/icons-react';

interface Repartidor {
  id: string; nombre: string; telefono: string;
  vehiculo: string; patente: string; zona: string; activo: boolean;
  uid: string; email: string;
}
type FormState = Repartidor;
// Usuario de la app con rol chofer: el repartidor se vincula por uid (el email queda de respaldo).
interface UsuarioChofer { uid: string; email: string; nombre: string }
function norm(r: Record<string, unknown>): Repartidor {
  return {
    id:       String(r.id       || ''),
    nombre:   String(r.nombre   || r.NOMBRE   || ''),
    telefono: String(r.telefono || r.TELEFONO || ''),
    vehiculo: String(r.vehiculo || r.VEHICULO || ''),
    patente:  String(r.patente  || ''),
    zona:     String(r.zona     || r.ZONA     || ''),
    activo:   r.activo !== false,
    uid:      String(r.uid      || ''),
    email:    String(r.email    || ''),
  };
}
const L: React.CSSProperties = { display:'block', fontSize:'.78rem', color:'var(--text3)', marginBottom:'.3rem', fontWeight:500 };
const EMPTY: FormState = { id:'', nombre:'', telefono:'', vehiculo:'', patente:'', zona:'', activo:true, uid:'', email:'' };

export default function RepartidoresPage() {
  const router = useRouter();
  const { tipo, loading: tipoLoading } = useEmpresaTipo();

  const [lista,    setLista]    = useState<Repartidor[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [busq,     setBusq]     = useState('');
  const [modal,    setModal]    = useState(false);
  const [form,     setForm]     = useState<FormState>(EMPTY);
  const [saving,   setSaving]   = useState(false);
  const [delId,    setDelId]    = useState<string|null>(null);
  const [msg,      setMsg]      = useState<{text:string;ok:boolean}|null>(null);
  const [errorCarga, setErrorCarga] = useState<string|null>(null);
  const [usuarios, setUsuarios] = useState<UsuarioChofer[]>([]);

  useEffect(() => {
    if (!tipoLoading && tipo !== null && tipo !== 'paqueteria') router.replace('/dashboard');
  }, [tipo, tipoLoading, router]);

  const cargar = async () => {
    setLoading(true);
    setErrorCarga(null);
    const [rep, usu] = await Promise.allSettled([api.get(`${API_PAQ}/repartidores`), api.get('/api/usuarios')]);
    if (rep.status === 'fulfilled') setLista(listaDe<Record<string, unknown>>(rep.value.data, 'repartidores').map(serializarFirestore).map(norm));
    else setErrorCarga(mensajeError(rep.reason, 'No se pudieron cargar los repartidores.'));
    if (usu.status === 'fulfilled') setUsuarios(listaDe<Record<string, unknown>>(usu.value.data, 'usuarios')
      .filter(u => u.rol === 'chofer' && u.activo !== false)
      .map(u => ({ uid: String(u.id || ''), email: String(u.email || ''), nombre: String(u.nombre || u.usuario || '') })));
    setLoading(false);
  };
  useEffect(() => { if (tipo === 'paqueteria') cargar(); }, [tipo]);

  const filtrados = lista.filter(r => {
    const q = busq.toLowerCase();
    return !q || r.nombre.toLowerCase().includes(q) || r.zona.toLowerCase().includes(q);
  });

  const sf = (k: keyof FormState) => (ev: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [k]: ev.target.value }));
  const elegirUsuario = (uid: string) => {
    const u = usuarios.find(x => x.uid === uid);
    setForm(f => ({ ...f, uid, email: u ? u.email : f.email, nombre: f.nombre || (u ? u.nombre : '') }));
  };

  const abrir = (r?: Repartidor) => {
    setForm(r ? { ...r } : EMPTY);
    setMsg(null); setModal(true);
  };
  const cerrar = () => { setModal(false); setMsg(null); };

  const guardar = async () => {
    if (!form.nombre) { setMsg({ text:'El nombre es obligatorio', ok:false }); return; }
    setSaving(true); setMsg(null);
    try {
      if (form.id) await api.put(`${API_PAQ}/repartidores/${form.id}`, form);
      else await api.post(`${API_PAQ}/repartidores`, form);
      cerrar(); cargar();
    } catch (err) { setMsg({ text: mensajeError(err, 'No se pudo guardar el repartidor.'), ok:false }); }
    setSaving(false);
  };
  const eliminar = async (id: string) => {
    try { await api.delete(`${API_PAQ}/repartidores/${id}`); setDelId(null); cargar(); }
    catch (err) { setDelId(null); setErrorCarga(mensajeError(err, 'No se pudo dar de baja el repartidor.')); }
  };

  if (tipoLoading) return <div style={{padding:'2rem',color:'var(--text3)'}}><span className="spinner"/> Verificando…</div>;
  if (tipo !== 'paqueteria') return null;

  const activos   = lista.filter(r => r.activo).length;
  const inactivos = lista.length - activos;

  return (
    <div>
      <div className="section-header">
        <div>
          <h2 className="section-title"><IconBike size={16} stroke={1.8} aria-hidden="true" className="ico" /> Repartidores</h2>
          <p style={{fontSize:'.82rem',color:'var(--text3)',marginTop:'.2rem'}}>
            <span style={{color:'var(--green)'}}>{activos} activo{activos!==1?'s':''}</span>
            {inactivos>0 && <> · <span style={{color:'var(--text3)'}}>{inactivos} inactivo{inactivos!==1?'s':''}</span></>}
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => abrir()}>+ Nuevo repartidor</button>
      </div>

      {errorCarga && <p className="alert alert-error" role="alert" style={{marginBottom:'1rem'}}>{errorCarga}</p>}

      <div className="filter-bar">
        <input className="input" placeholder="Buscar nombre o zona…" value={busq} onChange={e=>setBusq(e.target.value)}/>
        {busq && <button className="btn btn-secondary" style={{fontSize:'.78rem'}} onClick={()=>setBusq('')}>✕</button>}
      </div>

      {loading ? (
        <div style={{display:'flex',alignItems:'center',gap:'.75rem',color:'var(--text3)',padding:'2rem'}}>
          <span className="spinner"/> Cargando…
        </div>
      ) : filtrados.length === 0 ? (
        <div className="empty-state"><div className="empty-icon"><IconBike size={44} stroke={1.8} aria-hidden="true" className="ico" /></div><p>Sin repartidores</p></div>
      ) : (
        <div style={{display:'flex',flexDirection:'column',gap:'.4rem'}}>
          {filtrados.map(r => (
            <div key={r.id} className="card"
              style={{display:'flex',alignItems:'center',gap:'1rem',padding:'.75rem 1rem',cursor:'pointer',opacity:r.activo?1:.6}}
              onClick={() => abrir(r)}>
              <div style={{flex:1,minWidth:0}}>
                <div style={{display:'flex',alignItems:'center',gap:'.5rem',flexWrap:'wrap'}}>
                  <span style={{fontSize:'.88rem',fontWeight:600,color:'var(--text)'}}>{r.nombre}</span>
                  <span className={`badge ${r.activo?'badge-green':'badge-gray'}`}>{r.activo?'Activo':'Inactivo'}</span>
                  {r.uid ? <span className="badge badge-blue">Con usuario</span> : <span className="badge badge-amber">Sin usuario vinculado</span>}
                </div>
                <p style={{fontSize:'.78rem',color:'var(--text3)',marginTop:'.15rem'}}>
                  {[r.vehiculo, r.patente, r.zona, r.telefono, r.email].filter(Boolean).join(' · ')}
                </p>
              </div>
              {delId === r.id ? (
                <div style={{display:'flex',gap:'.4rem'}} onClick={e=>e.stopPropagation()}>
                  <button className="btn btn-danger" style={{fontSize:'.72rem',padding:'.3rem .6rem'}} onClick={()=>eliminar(r.id)}>Confirmar</button>
                  <button className="btn btn-secondary" style={{fontSize:'.72rem',padding:'.3rem .6rem'}} onClick={()=>setDelId(null)}>✕</button>
                </div>
              ) : (
                <button className="btn btn-secondary" style={{fontSize:'.72rem',padding:'.3rem .6rem'}}
                  onClick={e=>{e.stopPropagation();setDelId(r.id);}}><IconTrash size={20} stroke={1.8} aria-hidden="true" className="ico" /></button>
              )}
            </div>
          ))}
        </div>
      )}

      {modal && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.65)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:50,padding:'1rem'}}
          onClick={e=>{if(e.target===e.currentTarget)cerrar();}}>
          <div className="card" style={{width:'100%',maxWidth:'440px',padding:'1.5rem'}}>
            <h3 style={{fontSize:'1rem',fontWeight:700,color:'var(--text)',marginBottom:'1.25rem'}}>
              {form.id?<><IconPencil size={16} stroke={1.8} aria-hidden="true" className="ico" />{" Editar repartidor"}</>:'+ Nuevo repartidor'}
            </h3>
            <div className="form-grid">
              <div><label style={L}>Nombre *</label><input className="input" value={form.nombre} onChange={sf('nombre')}/></div>
              <div className="form-grid form-grid-2">
                <div><label style={L}>Teléfono</label><input className="input" placeholder="11-1234-5678" value={form.telefono} onChange={sf('telefono')}/></div>
                <div><label style={L}>Zona</label><input className="input" placeholder="Norte, Sur…" value={form.zona} onChange={sf('zona')}/></div>
              </div>
              <div className="form-grid form-grid-2">
                <div><label style={L}>Vehículo</label><input className="input" placeholder="Camión, utilitario…" value={form.vehiculo} onChange={sf('vehiculo')}/></div>
                <div><label style={L}>Patente</label><input className="input" value={form.patente} onChange={sf('patente')}/></div>
              </div>
              <div>
                <label style={L} htmlFor="rep-usuario">Usuario de la app (para que vea sus viajes)</label>
                <select id="rep-usuario" className="select" value={form.uid} onChange={e=>elegirUsuario(e.target.value)}>
                  <option value="">Sin vincular</option>
                  {usuarios.map(u=><option key={u.uid} value={u.uid}>{u.nombre || u.email}{u.email ? ` (${u.email})` : ''}</option>)}
                </select>
                {!form.uid && form.email && <p style={{fontSize:'.75rem',color:'var(--text2)',marginTop:'.3rem'}}>Vinculado por email: {form.email}. Elegí el usuario para vincularlo por cuenta.</p>}
              </div>
              <div style={{display:'flex',alignItems:'center',gap:'.75rem'}}>
                <label style={{...L,marginBottom:0}}>Activo</label>
                <button type="button" onClick={()=>setForm(f=>({...f,activo:!f.activo}))}
                  style={{width:40,height:22,borderRadius:11,border:'none',cursor:'pointer',transition:'background .2s',
                    background:form.activo?'var(--green)':'var(--bg4)',position:'relative',flexShrink:0}}>
                  <span style={{position:'absolute',top:3,left:form.activo?21:3,width:16,height:16,
                    borderRadius:'50%',background:'#fff',transition:'left .2s'}}/>
                </button>
                <span style={{fontSize:'.78rem',color:'var(--text3)'}}>{form.activo?'Activo':'Inactivo'}</span>
              </div>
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
