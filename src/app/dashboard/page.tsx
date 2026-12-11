'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { serializarFirestore, toArray } from '@/lib/utils';
import { useEmpresaTipo } from '@/hooks/useEmpresaTipo';
import PizarraInicio from '@/components/PizarraInicio';
import BarraDatos from '@/components/BarraDatos';
import type { SegmentoDato } from '@/components/BarraDatos';
import { IconCar, IconClipboardList, IconMap, IconCashOff, IconBus, IconAlertTriangle, IconRoad, IconCircleCheck, IconCircleX, IconCash, IconMapPin, IconUser, IconReceipt, IconChartBar, IconCalendar, IconNotes, IconFileText, IconRefresh, IconFolder, IconPackage, IconBike, IconUsers, IconUsersGroup, IconCalendarEvent } from '@tabler/icons-react';

/* ─── Tipos ─────────────────────────────────────────────────────────── */

interface ChoferEstado { nombre:string; usuario:string; vehiculo:string; tieneReporte:boolean; hace?:string; lat?:number; lng?:number; }
interface UbicChofer  { nombre:string; vehiculo:string; lat:number; lng:number; hace:string; online:boolean; }
interface AsistHoy    { chofer:string; presentes:number; ausentes:number; pendientes:number; total:number; }

interface Tablero {
  beneficiariosActivos:number; bajasMes:number;
  egresosMes:number; totalEgresosMes:number;
  ingresosMes:number; totalIngresosMes:number;
  totalPagadoMes:number; totalPresentadoMes:number;
  kmMes:number; combustibleMes:number;
  estadoChoferes:ChoferEstado[]; mesNombre:string; anio:number;
  empresaNombre:string; empresaLogo?:string;
}

interface Movimiento { id:string; tipo:'ingreso'|'egreso'; fecha:string; concepto:string; monto:number; estado:string; }

const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
               'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

/* ─── Helpers ────────────────────────────────────────────────────────── */

const num = (v:unknown):number => { const n=Number(v); return isFinite(n)?n:0; };
const str = (v:unknown):string => { if(!v)return''; if(typeof v==='string')return v; return String(v); };
const getFecha = (d:Record<string,unknown>) => str(d.fecha??d.FECHA??'');
const getMonto  = (d:Record<string,unknown>) => num(d.monto??d.MONTO??0);
const getEstado = (d:Record<string,unknown>) => str(d.estado??d.ESTADO??'').toUpperCase();
const getConcepto=(d:Record<string,unknown>) => str(d.concepto??d.CONCEPTO??d.descripcion??d.DESCRIPCION??'');
const fechaEnMes=(f:string,m:string,y:number)=>f.includes(`/${m}/${y}`)||f.startsWith(`${y}-${m}`);
const parseFecha=(f:string)=>{const m=f.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(m)return new Date(+m[3],+m[2]-1,+m[1]).getTime();return new Date(f).getTime()||0;};
const fmt  = (n:number) => n.toLocaleString('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0});
const fmtK = (n:number) => { if(Math.abs(n)>=1_000_000)return`$${(n/1_000_000).toFixed(1)}M`; if(Math.abs(n)>=1_000)return`$${(n/1_000).toFixed(0)}k`; return`$${n.toFixed(0)}`; };

/* ─── Módulos grid ───────────────────────────────────────────────────── */

interface ModCard { href:string; icon:React.ReactNode; nombre:string; desc:string; tipos?:string[]; }
const MODULOS: ModCard[] = [
  { href:'/dashboard/registro',           icon:<IconUser size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Registro',          desc:'Alta y baja de beneficiarios' },
  { href:'/dashboard/asistencia',         icon:<IconCircleCheck size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Asistencia',         desc:'Control diario de presencias' },
  { href:'/dashboard/egresos',            icon:<IconCashOff size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Egresos',            desc:'Gastos y comprobantes' },
  { href:'/dashboard/ingresos',           icon:<IconCash size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Ingresos',           desc:'Facturación y cobros' },
  { href:'/dashboard/remitos',            icon:<IconReceipt size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Remitos',            desc:'Remitos de combustible' },
  { href:'/dashboard/reportes-km',        icon:<IconChartBar size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Reportes KM',        desc:'Kilometraje y combustible' },
  { href:'/dashboard/vencimientos',       icon:<IconCalendar size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Vencimientos',       desc:'Documentos por vencer' },
  { href:'/dashboard/planilla-incluir',   icon:<IconNotes size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Planilla Incluir',   desc:'Planilla de asistencia mensual', tipos:['transporte_escolar'] },
  { href:'/dashboard/dj-esc107',          icon:<IconFileText size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'DJ ESC 107',         desc:'Declaración jurada ANDIS', tipos:['transporte_escolar'] },
  { href:'/dashboard/cambio-transporte',  icon:<IconRefresh size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Cambio Transporte',  desc:'Notas de cambio de prestador', tipos:['transporte_escolar'] },
  { href:'/dashboard/presentacion-docs',  icon:<IconFolder size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Presentación Docs',  desc:'Documentos presentados', tipos:['transporte_escolar'] },
  { href:'/dashboard/envios',             icon:<IconPackage size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Envíos',             desc:'Gestión de paquetes', tipos:['paqueteria'] },
  { href:'/dashboard/repartidores',       icon:<IconBike size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Repartidores',       desc:'Personal de reparto', tipos:['paqueteria'] },
  { href:'/dashboard/clientes',           icon:<IconUsers size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Clientes',           desc:'Cartera de clientes', tipos:['paqueteria'] },
  { href:'/dashboard/rutas',              icon:<IconMap size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Rutas',              desc:'Planificación de rutas', tipos:['paqueteria'] },
  { href:'/dashboard/viajes',             icon:<IconCar size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Viajes',             desc:'Gestión de traslados', tipos:['traslado'] },
  { href:'/dashboard/pasajeros',          icon:<IconUsersGroup size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Pasajeros',          desc:'Registro de pasajeros', tipos:['traslado'] },
  { href:'/dashboard/reservas',           icon:<IconCalendarEvent size={18} stroke={1.8} aria-hidden="true" className="ico" />, nombre:'Reservas',           desc:'Reservas de viajes', tipos:['traslado'] },
];

/* ─── Mapa inline ────────────────────────────────────────────────────── */

function MapaChoferes({ ubicaciones, fullscreen }: { ubicaciones:UbicChofer[]; fullscreen:boolean }) {
  const mapRef  = useRef<HTMLDivElement>(null);
  const mapInst = useRef<unknown>(null);
  const marksRef= useRef<unknown[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined' || !mapRef.current) return;
    import('leaflet').then(L => {
      // Inicializar mapa una sola vez
      if (!mapInst.current) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        if (!document.head.querySelector('[href*="leaflet.css"]')) document.head.appendChild(link);
        const map = L.map(mapRef.current!).setView([-26.82, -65.22], 11);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution:'© OSM' }).addTo(map);
        mapInst.current = map;
      }
      const map = mapInst.current as { removeLayer:(l:unknown)=>void; invalidateSize:()=>void };
      // Limpiar marcadores anteriores
      (marksRef.current as unknown[]).forEach(m => map.removeLayer(m));
      marksRef.current = [];
      // Agregar nuevos
      ubicaciones.forEach(u => {
        if (!u.lat || !u.lng) return;
        const color = u.online ? '#0B6E4A' : '#A61E14';
        const icon = L.divIcon({
          html: `<div style="background:${color};width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35)"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M15 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M5 17h-2v-6l2 -5h9l4 5h1a2 2 0 0 1 2 2v4h-2m-4 0h-6m-6 -6h15m-6 0v-5"/></svg></div>`,
          className:'', iconSize:[30,30], iconAnchor:[15,15],
        });
        const marker = L.marker([u.lat, u.lng], { icon })
          .bindPopup(`<b>${u.nombre}</b>${u.vehiculo?`<br>${u.vehiculo}`:''}${u.hace?`<br>${u.hace}`:''}`)
          .addTo(mapInst.current as L.Map);
        marksRef.current.push(marker);
      });
      setTimeout(() => map.invalidateSize(), 150);
    });
  }, [ubicaciones]);

  // La altura y el borde salen de clases (globals.css): así en celular se puede descontar la barra
  // inferior cuando el mapa está ampliado. El aislamiento de z-index lo da .leaflet-container.
  return <div ref={mapRef} className={`mapa-inicio${fullscreen ? ' mapa-inicio--ampliado' : ''}`} />;
}

/* ─── Módulo Chofer ──────────────────────────────────────────────────── */

interface PerfilChofer { rol:string; nombre:string; email:string; vehiculo:string; }

function ChoferDashboard({ perfil }: { perfil: PerfilChofer }) {
  const router   = useRouter();
  const hoy      = new Date();
  const isoToES  = (iso: string) => { const [y,m,d]=iso.split('-'); return `${d}/${m}/${y}`; };
  const fechaES  = isoToES(hoy.toISOString().split('T')[0]);
  const DIAS_SEM = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
  const MESES_ES = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  const fechaTxt = `${DIAS_SEM[hoy.getDay()]} ${hoy.getDate()} de ${MESES_ES[hoy.getMonth()]}`;

  const [chicosHoy, setChicosHoy] = useState<number|null>(null);
  const [asistStat, setAsistStat] = useState<{presentes:number;pendientes:number}|null>(null);

  useEffect(() => {
    api.get(`/api/asistencia/beneficiarios?fecha=${encodeURIComponent(fechaES)}`)
      .then(r => setChicosHoy(toArray(r.data).length))
      .catch(() => setChicosHoy(0));

    api.get(`/api/asistencia/estado?fecha=${encodeURIComponent(fechaES)}`)
      .then(r => {
        const items = toArray(r.data).map(serializarFirestore);
        const presentes  = items.filter((a:Record<string,unknown>) => a.presente !== false).length;
        const pendientes = items.filter((a:Record<string,unknown>) => a.presente === undefined || a.presente === null).length;
        setAsistStat({ presentes, pendientes });
      })
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      {/* Header */}
      <div style={{ display:'flex', alignItems:'center', gap:14, padding:'14px 18px',
        background:'var(--bg3)', border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', marginBottom:12 }}>
        <div style={{ width:44, height:44, borderRadius:'50%', background:'rgba(47,129,247,0.15)',
          display:'flex', alignItems:'center', justifyContent:'center', fontSize:20, flexShrink:0 }}>
          <IconCar size={20} stroke={1.8} aria-hidden="true" className="ico" />
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:'1rem', fontWeight:700, color:'var(--text)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
            Hola, {perfil.nombre || perfil.email}
          </div>
          <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>{fechaTxt}</div>
        </div>
      </div>

      {/* Resumen día */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:12 }}>
        <div className="tablero-card blue" style={{ padding:14 }}>
          <div className="tablero-label">Mis chicos hoy</div>
          <div className="tablero-value">
            {chicosHoy === null ? <span className="spinner" style={{width:20,height:20}}/> : chicosHoy}
          </div>
        </div>
        <div className="tablero-card green" style={{ padding:14 }}>
          <div className="tablero-label">Asistencia</div>
          <div className="tablero-value">
            {asistStat === null ? <span className="spinner" style={{width:20,height:20}}/> : asistStat.presentes}
          </div>
          <div className="tablero-sub" style={{ color: asistStat?.pendientes===0 ? 'var(--green)' : 'var(--amber)' }}>
            {asistStat === null ? '' : asistStat.pendientes > 0 ? `${asistStat.pendientes} pendientes` : '✓ Completado'}
          </div>
        </div>
      </div>

      {/* KM / Velocidad / GPS */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:8, marginBottom:12 }}>
        {([
          { label:'hoy',       value:'0 km',   color:'var(--blue)' },
          { label:'velocidad', value:'- km/h', color:'var(--green)' },
          { label:'GPS',       value:<IconMapPin size={18} stroke={1.8} aria-hidden="true" className="ico" />,     color:'var(--text3)' },
        ] as { label:string; value:string; color:string }[]).map((s,i) => (
          <div key={i} style={{ background:'var(--bg3)', borderRadius:10, padding:10, textAlign:'center' }}>
            <div style={{ fontSize:18, fontWeight:800, color:s.color }}>{s.value}</div>
            <div style={{ fontSize:10, color:'var(--text3)' }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Quick actions */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:10, marginBottom:12 }}>
        <button className="btn btn-primary"
          style={{ flexDirection:'column', height:66, gap:4 }}
          onClick={() => router.push('/dashboard/asistencia')}>
          <span style={{ fontSize:18 }}><IconClipboardList size={20} stroke={1.8} aria-hidden="true" className="ico" /></span>
          <span style={{ fontSize:12 }}>Asistencia</span>
        </button>
        <button className="btn btn-primary"
          style={{ flexDirection:'column', height:66, gap:4, background:'var(--blue)' }}
          onClick={() => router.push('/dashboard/mi-ruta')}>
          <span style={{ fontSize:18 }}><IconMap size={20} stroke={1.8} aria-hidden="true" className="ico" /></span>
          <span style={{ fontSize:12 }}>Mi ruta</span>
        </button>
        <button className="btn btn-secondary"
          style={{ flexDirection:'column', height:66, gap:4 }}
          onClick={() => router.push('/dashboard/egresos')}>
          <span style={{ fontSize:18 }}><IconCashOff size={20} stroke={1.8} aria-hidden="true" className="ico" /></span>
          <span style={{ fontSize:12 }}>Egresos</span>
        </button>
      </div>

      {perfil.vehiculo && (
        <div style={{ padding:'.65rem 1rem', background:'var(--bg3)', borderRadius:'var(--radius)',
          fontSize:'.82rem', color:'var(--text3)' }}>
          <IconBus size={20} stroke={1.8} aria-hidden="true" className="ico" /> {perfil.vehiculo}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════ */

export default function DashboardPage() {
  const router        = useRouter();
  const { tipo }      = useEmpresaTipo();

  /* — Perfil (para detección de rol chofer) — */
  const [perfil,        setPerfil]       = useState<PerfilChofer|null>(null);
  const [perfilLoaded,  setPerfilLoaded] = useState(false);

  const [tab,           setTab]         = useState<Tablero|null>(null);
  const [movimientos,   setMovimientos] = useState<Movimiento[]>([]);
  const [loading,       setLoading]     = useState(true);
  const [error,         setError]       = useState('');

  const [ubicaciones,   setUbicaciones] = useState<UbicChofer[]>([]);
  const [mapaFull,      setMapaFull]    = useState(false);
  const [asistHoy,      setAsistHoy]    = useState<AsistHoy[]>([]);

  /* ── Carga principal ─────────────────────────────────────────────── */
  const fetchTablero = async () => {
    setLoading(true); setError('');
    try {
      const hoy    = new Date();
      const mes    = hoy.getMonth() + 1;
      const anio   = hoy.getFullYear();
      const mesStr = String(mes).padStart(2,'0');

      /* 1. Intentar endpoint resumen */
      let resumenOk = false;
      try {
        const [rResp, chResp] = await Promise.allSettled([
          api.get('/api/dashboard/resumen'),
          api.get('/api/usuarios/choferes'),
        ]);
        if (rResp.status !== 'fulfilled') throw new Error('resumen failed');
        const d = serializarFirestore(rResp.value.data);
        // Resumen ok si tiene al menos beneficiariosActivos o totalEgresosMes
        if (d && (typeof d.beneficiariosActivos !== 'undefined' || typeof d.totalEgresosMes !== 'undefined')) {
          // Lookup reporteHoy + ubicación desde el resumen, indexado por nombre
          const reporteMap = new Map<string, {reporteHoy:boolean; hace:string; lat?:number; lng?:number}>();
          (Array.isArray(d.estadoChoferes) ? d.estadoChoferes : []).forEach((c:Record<string,unknown>) => {
            const k = str(c.nombre??c.usuario??'').toLowerCase().trim();
            if (k) reporteMap.set(k, {
              reporteHoy: Boolean(c.reporteHoy??c.reportehoy??c.tieneReporte??false),
              hace:       str(c.hace??''),
              lat:        c.lat ? num(c.lat) : undefined,
              lng:        c.lng ? num(c.lng) : undefined,
            });
          });
          // Fuente canónica: usuarios con rol=chofer (misma fuente que módulo Choferes)
          const rawChs: Record<string,unknown>[] = chResp.status === 'fulfilled'
            ? ((chResp.value.data?.choferes ?? []) as Record<string,unknown>[])
            : [];
          const estadoChoferes: ChoferEstado[] = rawChs.length > 0
            ? rawChs.map((c:Record<string,unknown>) => {
                const nombre = str(c.usuario??c.nombre??'');
                const info   = reporteMap.get(nombre.toLowerCase().trim());
                return { nombre, usuario: nombre, vehiculo: str(c.vehiculo??''),
                  tieneReporte: info?.reporteHoy ?? false,
                  hace: info?.hace ?? '', lat: info?.lat, lng: info?.lng };
              })
            : (Array.isArray(d.estadoChoferes) ? d.estadoChoferes : []).map((c:Record<string,unknown>) => ({
                nombre: str(c.nombre??c.NOMBRE??c.usuario??c.USUARIO??''),
                usuario: str(c.usuario??c.USUARIO??''),
                vehiculo: str(c.vehiculo??c.VEHICULO??c.patente??c.PATENTE??''),
                tieneReporte: Boolean(c.reporteHoy??c.reportehoy??c.tieneReporte??false),
                hace: str(c.hace??''), lat: c.lat ? num(c.lat) : undefined,
                lng: c.lng ? num(c.lng) : undefined,
              }));
          setTab({
            beneficiariosActivos: num(d.beneficiariosActivos),
            bajasMes:             num(d.bajasMes),
            egresosMes:           num(d.egresosMes),
            totalEgresosMes:      num(d.totalEgresosMes),
            ingresosMes:          num(d.ingresosMes),
            totalIngresosMes:     num(d.totalIngresosMes),
            totalPagadoMes:       num(d.totalPagadoMes),
            totalPresentadoMes:   num(d.totalPresentadoMes),
            kmMes:                num(d.kmMes),
            combustibleMes:       num(d.combustibleMes),
            estadoChoferes,
            mesNombre:    str(d.mesNombre)||MESES[mes-1],
            anio:         num(d.anio)||anio,
            empresaNombre:str(d.empresaNombre??d.empresa?.nombre??''),
            empresaLogo:  str(d.empresaLogo??d.logo??''),
          });
          resumenOk = true;
        }
      } catch { /* fallback */ }

      /* 2. Fallback: endpoints individuales */
      if (!resumenOk) {
        const [bResp,eResp,iResp,rResp,uResp] = await Promise.allSettled([
          api.get('/api/beneficiarios'),
          api.get('/api/egresos'),
          api.get('/api/ingresos'),
          api.get(`/api/reportes/mensual?mes=${mes}&anio=${anio}`),
          api.get('/api/usuarios/choferes'),
        ]);
        const benefs = bResp.status==='fulfilled'?toArray(bResp.value.data).map(serializarFirestore):[];
        const egresos= eResp.status==='fulfilled'?toArray(eResp.value.data).map(serializarFirestore):[];
        const ingresos=iResp.status==='fulfilled'?toArray(iResp.value.data).map(serializarFirestore):[];
        const repMens= rResp.status==='fulfilled'?rResp.value.data:null;
        const chs: Record<string,unknown>[] = uResp.status==='fulfilled'
          ? ((uResp.value.data?.choferes ?? []) as Record<string,unknown>[])
          : [];

        const egMes  = egresos.filter((e:Record<string,unknown>)=>fechaEnMes(getFecha(e),mesStr,anio));
        const ingMes = ingresos.filter((i:Record<string,unknown>)=>fechaEnMes(getFecha(i),mesStr,anio));
        const totEg  = egMes.reduce((s:number,e:Record<string,unknown>)=>s+getMonto(e),0);
        const totIng = ingMes.reduce((s:number,i:Record<string,unknown>)=>s+getMonto(i),0);
        const totPag = ingMes.filter((i:Record<string,unknown>)=>getEstado(i)==='PAGADO').reduce((s:number,i:Record<string,unknown>)=>s+getMonto(i),0);
        const totPres= ingMes.filter((i:Record<string,unknown>)=>getEstado(i)==='PRESENTADO').reduce((s:number,i:Record<string,unknown>)=>s+getMonto(i),0);

        setTab({
          beneficiariosActivos: benefs.filter((b:Record<string,unknown>)=>b.activo!==false).length,
          bajasMes:0, egresosMes:egMes.length, totalEgresosMes:totEg,
          ingresosMes:ingMes.length, totalIngresosMes:totIng,
          totalPagadoMes:totPag, totalPresentadoMes:totPres,
          kmMes:num(repMens?.resumen?.kmTotal), combustibleMes:num(repMens?.resumen?.litrosTotal),
          estadoChoferes: chs.map((c:Record<string,unknown>)=>({
            nombre:str(c.usuario??c.nombre??''), usuario:str(c.usuario??c.nombre??''),
            vehiculo:str(c.vehiculo??''),
            tieneReporte:false,
          })),
          mesNombre:MESES[mes-1], anio, empresaNombre:'',
        });

        const movs:Movimiento[] = [
          ...egMes.map((e:Record<string,unknown>)=>({ id:str(e.id), tipo:'egreso' as const, fecha:getFecha(e), concepto:getConcepto(e), monto:getMonto(e), estado:getEstado(e) })),
          ...ingMes.map((i:Record<string,unknown>)=>({ id:str(i.id), tipo:'ingreso' as const, fecha:getFecha(i), concepto:getConcepto(i), monto:getMonto(i), estado:getEstado(i) })),
        ].filter(m=>m.monto>0||m.concepto).sort((a,b)=>parseFecha(b.fecha)-parseFecha(a.fecha)).slice(0,10);
        setMovimientos(movs);
      }
    } catch(e) { console.error('[DASHBOARD]',e); setError('Error al cargar el tablero'); }
    finally { setLoading(false); }
  };

  /* ── Ubicaciones en tiempo real ─────────────────────────────────── */
  const fetchUbicaciones = async () => {
    try {
      const r = await api.get('/api/ubicaciones');
      // Backend returns { ok, ubicaciones: [...] }
      const lista = r.data?.ubicaciones ?? toArray(r.data);
      const todas: UbicChofer[] = lista.map(serializarFirestore).map((u:Record<string,unknown>)=>({
        nombre:  str(u.nombre||u.NOMBRE||u.usuario||''),
        vehiculo:str(u.vehiculo||u.VEHICULO||''),
        lat:     num(u.lat||u.LAT||0),
        lng:     num(u.lng||u.LNG||u.lon||0),
        hace:    str(u.hace||u.tiempoDesde||''),
        online:  Boolean(u.online??u.activo??false),
      }));
      const unicas: UbicChofer[] = Array.from(
        new Map(todas.map((u: UbicChofer) => [u.nombre.toLowerCase().split('@')[0], u])).values()
      );
      setUbicaciones(unicas);
    } catch { /* sin mapa */ }
  };

  /* ── Asistencia hoy ─────────────────────────────────────────────── */
  const fetchAsistHoy = async () => {
    try {
      const r = await api.get('/api/asistencia/estado-hoy');
      setAsistHoy(toArray(r.data).map(serializarFirestore).map((a:Record<string,unknown>)=>({
        chofer:    str(a.chofer||a.CHOFER||a.nombre||''),
        presentes: num(a.presentes||0),
        ausentes:  num(a.ausentes||0),
        pendientes:num(a.pendientes||0),
        total:     num(a.total||0),
      })));
    } catch { /* opcional */ }
  };

  /* Fetch perfil first, then conditionally load admin data */
  useEffect(() => {
    api.get('/api/usuarios/perfil')
      .then(r => setPerfil(serializarFirestore(r.data) as PerfilChofer))
      .catch(() => {})
      .finally(() => setPerfilLoaded(true));
  }, []);

  useEffect(() => {
    if (!perfilLoaded) return;
    if (perfil?.rol === 'chofer') { setLoading(false); return; }
    fetchTablero();
    fetchUbicaciones();
    fetchAsistHoy();
    const intervalUbic    = setInterval(fetchUbicaciones, 30_000);
    const intervalTablero = setInterval(() => { fetchTablero(); fetchAsistHoy(); }, 120_000);
    const onVisible = () => { if (!document.hidden) { fetchTablero(); fetchAsistHoy(); } };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(intervalUbic);
      clearInterval(intervalTablero);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [perfilLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ─── Estados de carga ─────────────────────────────────────────── */
  if (!perfilLoaded) return (
    <div style={{ display:'flex', alignItems:'center', gap:'.75rem', color:'var(--text3)', paddingTop:'2rem' }}>
      <span className="spinner" /> Cargando…
    </div>
  );

  /* ─── Módulo chofer ─────────────────────────────────────────────── */
  if (perfil?.rol === 'chofer') return <ChoferDashboard perfil={perfil} />;

  if (loading) return (
    <div style={{ display:'flex', alignItems:'center', gap:'.75rem', color:'var(--text3)', paddingTop:'2rem' }}>
      <span className="spinner" /> Cargando tablero…
    </div>
  );
  if (error) return (
    <div style={{ display:'flex', alignItems:'center', gap:'.75rem', color:'var(--red)', paddingTop:'2rem' }}>
      <IconAlertTriangle size={20} stroke={1.8} aria-hidden="true" className="ico" /> {error}
      <button className="btn btn-secondary" onClick={fetchTablero} style={{ fontSize:'.8rem' }}>Reintentar</button>
    </div>
  );
  if (!tab) return null;

  const saldo = tab.totalPagadoMes - tab.totalEgresosMes;

  // Segmentos de la barra de datos del Inicio (un solo renglón de ancho completo).
  const plural = (n:number, uno:string, varios:string) => `${n} ${n===1?uno:varios}`;
  const segmentos: SegmentoDato[] = [
    { id:'t-activos',  etiqueta:'Beneficiarios activos', valor:String(tab.beneficiariosActivos), tono:'blue',
      sub:`${tab.mesNombre} ${tab.anio}` },
    { id:'t-bajas',    etiqueta:'Bajas del mes', valor:String(tab.bajasMes), tono:'red',
      sub: tab.bajasMes>0 ? plural(tab.bajasMes,'beneficiario','beneficiarios') : 'Ninguna este mes' },
    { id:'t-egresos',  etiqueta:'Gasto del mes', valor:fmtK(tab.totalEgresosMes), tono:'amber',
      sub: plural(tab.egresosMes,'registro','registros') },
    { id:'t-ingresos', etiqueta:'Facturado pagado', valor:fmtK(tab.totalPagadoMes), tono:'green',
      sub:`Presentado: ${fmtK(tab.totalPresentadoMes)}` },
    { id:'t-km',       etiqueta:'Km del mes', valor: tab.kmMes>0 ? <>{tab.kmMes.toLocaleString('es-AR')}<span className="databar-unidad"> km</span></> : '-', tono:'purple',
      sub: tab.combustibleMes>0 ? `${tab.combustibleMes.toFixed(0)} L` : 'Sin reportes' },
    { id:'t-saldo',    etiqueta:'Saldo del mes', valor:`${saldo>=0?'+':''}${fmt(saldo)}`, tono: saldo>=0 ? 'green' : 'red', largo:true,
      desglose:[
        { etiqueta:'Cobrado',   valor:fmtK(tab.totalPagadoMes),      completo:fmt(tab.totalPagadoMes),      tono:'green' },
        { etiqueta:'Pendiente', valor:fmtK(tab.totalPresentadoMes),  completo:fmt(tab.totalPresentadoMes),  tono:'amber' },
        { etiqueta:'Egresos',   valor:fmtK(tab.totalEgresosMes),     completo:fmt(tab.totalEgresosMes),     tono:'red' },
      ] },
  ];

  // Módulos visibles para este tipo de empresa
  const modVisibles = MODULOS.filter(m => !m.tipos || (tipo && m.tipos.includes(tipo)));

  /* ─── Render ──────────────────────────────────────────────────────── */
  return (
    <div>
      {/* ── Cabecera compacta: empresa + chips de "Reporte KM hoy" + Actualizar, en una sola línea ── */}
      <div className="inicio-cab-wrap">
        <div className="inicio-cab">
          <div className="inicio-cab-id">
            {tab.empresaLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={tab.empresaLogo} alt="Empresa" className="inicio-logo" />
            ) : (
              <div className="inicio-logo inicio-logo--iniciales">
                {(tab.empresaNombre || 'T').split(' ').slice(0,2).map(w => w[0]).join('').toUpperCase() || <><IconBus size={16} stroke={1.8} aria-hidden="true" className="ico" /></>}
              </div>
            )}
            <div className="inicio-cab-texto">
              <div className="inicio-cab-nombre">{tab.empresaNombre || 'TRANSPORTE FLORES'}</div>
              <div className="inicio-cab-sub">{tab.mesNombre} {tab.anio} · Datos en tiempo real</div>
            </div>
          </div>

          {/* Semáforo reportes KM — los mismos chips de siempre, ahora en la línea de la cabecera */}
          {tab.estadoChoferes.length > 0 && (
            <div className="inicio-chips" role="group" aria-label="Reporte KM hoy">
              <span className="inicio-chips-titulo"><IconRoad size={16} stroke={1.8} aria-hidden="true" className="ico" /> Reporte KM hoy</span>
              {tab.estadoChoferes.map((ch,i) => (
                <div key={ch.nombre||i} className={`inicio-chip ${ch.tieneReporte ? 'inicio-chip--ok' : 'inicio-chip--falta'}`}
                  title={`${ch.nombre||ch.usuario}: ${ch.tieneReporte ? 'ya cargó los km de hoy' : 'todavía no cargó los km de hoy'}`}>
                  <span className="inicio-chip-icono">{ch.tieneReporte ? <><IconCircleCheck size={16} stroke={1.8} aria-hidden="true" className="ico" /></> : <><IconCircleX size={16} stroke={1.8} aria-hidden="true" className="ico" /></>}</span>
                  <div className="inicio-chip-texto">
                    <div className="inicio-chip-nombre">{ch.nombre||ch.usuario}</div>
                    {ch.vehiculo && <div className="inicio-chip-veh">{ch.vehiculo}</div>}
                  </div>
                </div>
              ))}
            </div>
          )}

          <button className="btn btn-secondary inicio-cab-act" onClick={()=>{fetchTablero();fetchUbicaciones();fetchAsistHoy();}}>
            ↻ Actualizar
          </button>
        </div>
      </div>

      {/* ── Barra de datos: una sola franja con los números del mes ───────────── */}
      <BarraDatos titulo="Resumen del mes" segmentos={segmentos} />

      {/* Pizarra de pendientes: solo admin. Carga su propio endpoint, no depende del tablero. */}
      {(perfil?.rol === 'admin' || perfil?.rol === 'administrador') && <PizarraInicio />}

      {/* Últimos movimientos — debajo de la pizarra; sin datos, una línea fina */}
      {movimientos.length===0 ? (
        <p className="movs-linea">
          <span><IconClipboardList size={20} stroke={1.8} aria-hidden="true" className="ico" /> <strong>Últimos movimientos, {tab.mesNombre}</strong></span>
          <span>Sin movimientos registrados este mes</span>
        </p>
      ) : (
        <div style={{ marginBottom:'1.5rem' }}>
          <div className="card">
            <p style={{ fontSize:'.85rem', fontWeight:600, color:'var(--text)', marginBottom:'.85rem' }}>
              <IconClipboardList size={16} stroke={1.8} aria-hidden="true" className="ico" /> Últimos movimientos, {tab.mesNombre}
            </p>
            <div style={{ display:'flex', flexDirection:'column', gap:'.35rem' }}>
              {movimientos.map((m,i)=>(
                <div key={m.id||i} style={{ display:'flex', alignItems:'center', gap:'.75rem',
                  padding:'.4rem .5rem', borderRadius:'var(--radius)', background:'var(--bg4)' }}>
                  <span style={{ fontSize:'.95rem', flexShrink:0 }}>{m.tipo==='ingreso'?<><IconCash size={16} stroke={1.8} aria-hidden="true" className="ico" /></>:<><IconCashOff size={16} stroke={1.8} aria-hidden="true" className="ico" /></>}</span>
                  <div style={{ flex:1, minWidth:0 }}>
                    <p style={{ fontSize:'.82rem', color:'var(--text)', fontWeight:500, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                      {m.concepto||(m.tipo==='ingreso'?'Ingreso':'Egreso')}
                    </p>
                    <p style={{ fontSize:'.72rem', color:'var(--text3)' }}>{m.fecha}{m.estado&&` · ${m.estado}`}</p>
                  </div>
                  <p style={{ fontSize:'.88rem', fontWeight:700, whiteSpace:'nowrap',
                    color:m.tipo==='ingreso'?'var(--green)':'var(--red)' }}>
                    {m.tipo==='ingreso'?'+':'−'}{fmtK(m.monto)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mapa en tiempo real */}
      {ubicaciones.length > 0 && (
        <div className="card" style={{ marginBottom:'1.5rem', padding:'1rem' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'.75rem' }}>
            <div>
              <p style={{ fontSize:'.85rem', fontWeight:600, color:'var(--text)' }}><IconMapPin size={16} stroke={1.8} aria-hidden="true" className="ico" /> Choferes en tiempo real</p>
              <p style={{ fontSize:'.72rem', color:'var(--text3)' }}>
                {ubicaciones.filter(u=>u.online).length} en línea · actualiza cada 30 s
              </p>
            </div>
            <div style={{ display:'flex', gap:'.4rem', alignItems:'center' }}>
              {ubicaciones.map(u=>(
                <span key={u.nombre} style={{ display:'flex', alignItems:'center', gap:'.3rem',
                  fontSize:'.72rem', color:'var(--text3)', padding:'.2rem .5rem',
                  background:'var(--bg4)', borderRadius:99 }}>
                  <span style={{ width:6, height:6, borderRadius:'50%', background:u.online?'var(--green)':'var(--red)', display:'inline-block' }}/>
                  {u.nombre}
                </span>
              ))}
              <button className="btn btn-secondary" style={{ fontSize:'.75rem', padding:'.3rem .6rem' }}
                onClick={()=>setMapaFull(f=>!f)}>
                {mapaFull?'⊡ Reducir':'⊞ Ampliar'}
              </button>
            </div>
          </div>
          <MapaChoferes ubicaciones={ubicaciones} fullscreen={mapaFull} />
        </div>
      )}

      {/* Asistencia hoy */}
      {asistHoy.length > 0 && (
        <div className="card" style={{ marginBottom:'1.5rem' }}>
          <p style={{ fontSize:'.85rem', fontWeight:600, color:'var(--text)', marginBottom:'.75rem' }}><IconCircleCheck size={16} stroke={1.8} aria-hidden="true" className="ico" /> Asistencia hoy por chofer</p>
          <div className="tabla-wrap">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Chofer</th>
                  <th style={{ textAlign:'center' }}>Presentes</th>
                  <th style={{ textAlign:'center' }}>Ausentes</th>
                  <th style={{ textAlign:'center' }}>Pendientes</th>
                  <th style={{ textAlign:'center' }}>Total</th>
                  <th style={{ textAlign:'center' }}>%</th>
                </tr>
              </thead>
              <tbody>
                {asistHoy.map(a=>(
                  <tr key={a.chofer}>
                    <td style={{ fontWeight:500 }}>{a.chofer||'Sin asignar'}</td>
                    <td style={{ textAlign:'center', color:'var(--green)', fontWeight:600 }}>{a.presentes}</td>
                    <td style={{ textAlign:'center', color:'var(--red)' }}>{a.ausentes}</td>
                    <td style={{ textAlign:'center', color:'var(--amber)' }}>{a.pendientes}</td>
                    <td style={{ textAlign:'center' }}>{a.total}</td>
                    <td style={{ textAlign:'center' }}>
                      {a.total>0&&(
                        <span className={`badge ${a.presentes/a.total>=.8?'badge-green':a.presentes/a.total>=.5?'badge-amber':'badge-red'}`}>
                          {Math.round(a.presentes/a.total*100)}%
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Grid de módulos */}
      {modVisibles.length > 0 && (
        <div>
          <p style={{ fontSize:'.82rem', fontWeight:700, color:'var(--text3)', textTransform:'uppercase',
            letterSpacing:'.06em', marginBottom:'.75rem' }}>
            Módulos disponibles
          </p>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(160px,1fr))', gap:'.75rem' }}>
            {modVisibles.map(m=>(
              <div key={m.href} className="card"
                style={{ padding:'1rem', cursor:'pointer', textAlign:'center',
                  transition:'transform .15s,box-shadow .15s' }}
                onClick={()=>router.push(m.href)}
                onMouseEnter={e=>{(e.currentTarget as HTMLDivElement).style.transform='translateY(-2px)';(e.currentTarget as HTMLDivElement).style.boxShadow='0 4px 12px rgba(0,0,0,.2)';}}
                onMouseLeave={e=>{(e.currentTarget as HTMLDivElement).style.transform='';(e.currentTarget as HTMLDivElement).style.boxShadow='';}}>
                <div style={{ fontSize:'1.6rem', marginBottom:'.4rem' }}>{m.icon}</div>
                <p style={{ fontSize:'.82rem', fontWeight:600, color:'var(--text)', marginBottom:'.15rem' }}>{m.nombre}</p>
                <p style={{ fontSize:'.72rem', color:'var(--text3)', lineHeight:1.3 }}>{m.desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
