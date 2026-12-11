'use client';
import { use, useEffect, useRef, useState } from 'react';
import PublicShell from '@/components/PublicShell';
import {
  IconClock, IconCircleCheck, IconCar, IconFlag, IconCircleX, IconUser, IconCalendar,
  IconMapPin, IconRefresh, type Icon,
} from '@tabler/icons-react';

interface ViajeData {
  id: string;
  estado: string;
  pasajero: string;
  chofer: string;
  origen: string;
  destino: string;
  fecha: string;
  hora: string;
  choferLat?: number | string;
  choferLng?: number | string;
  choferUltimaActualizacion?: string;
}

// Cada estado se reconoce por su ícono y su nombre, además del color.
const ESTADOS: Record<string, { tono: 'gray' | 'blue' | 'amber' | 'green' | 'red'; color: string; Icon: Icon }> = {
  Reservado:   { tono: 'gray',  color: 'var(--text2)',  Icon: IconClock },
  Confirmado:  { tono: 'blue',  color: 'var(--cobalto)', Icon: IconCircleCheck },
  'En curso':  { tono: 'amber', color: 'var(--amber)',  Icon: IconCar },
  Completado:  { tono: 'green', color: 'var(--green)',  Icon: IconFlag },
  Cancelado:   { tono: 'red',   color: 'var(--red)',    Icon: IconCircleX },
};

// Componente mapa aislado (Leaflet no funciona en SSR)
function MapaChofer({ lat, lng, nombre }: { lat: number; lng: number; nombre: string }) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInst = useRef<unknown>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !mapRef.current) return;
    import('leaflet').then(L => {
      if (!mapInst.current) {
        const map = L.map(mapRef.current!).setView([lat, lng], 14);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OSM' }).addTo(map);

        const icon = L.divIcon({
          html: '<div style="background:#2563C9;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:3px solid #F7FAFD;box-shadow:0 2px 8px rgba(13,27,51,.4)"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F7FAFD" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M15 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M5 17h-2v-6l2 -5h9l4 5h1a2 2 0 0 1 2 2v4h-2m-4 0h-6m-6 -6h15m-6 0v-5"/></svg></div>',
          className: '',
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        });
        L.marker([lat, lng], { icon }).bindPopup(`<b>${nombre}</b><br>Última posición conocida`).addTo(map).openPopup();
        setTimeout(() => map.invalidateSize(), 100);
        mapInst.current = map;
      }
    });
  }, [lat, lng, nombre]);

  return <div ref={mapRef} style={{ width:'100%', height:280, borderRadius:10, overflow:'hidden' }} />;
}

export default function SeguimientoViajePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [viaje,   setViaje]   = useState<ViajeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');

  useEffect(() => {
    if (!id) return;
    const buscar = async () => {
      setLoading(true); setError('');
      try {
        const res = await fetch(`/api/seguimiento/viaje/${encodeURIComponent(id)}`);
        if (!res.ok) {
          setError(res.status === 404 ? 'Viaje no encontrado.' : 'Error al obtener el viaje.');
          return;
        }
        setViaje(await res.json());
      } catch {
        setError('Error de conexión.');
      } finally { setLoading(false); }
    };
    buscar();
    // Refrescar ubicación cada 30 segundos si viaje en curso
    const interval = setInterval(buscar, 30000);
    return () => clearInterval(interval);
  }, [id]);

  const info = viaje ? (ESTADOS[viaje.estado] ?? ESTADOS.Reservado) : null;
  const choferLat = viaje?.choferLat ? parseFloat(String(viaje.choferLat)) : null;
  const choferLng = viaje?.choferLng ? parseFloat(String(viaje.choferLng)) : null;
  const tieneUbicacion = choferLat && choferLng && !isNaN(choferLat) && !isNaN(choferLng);

  return (
    <PublicShell subtitulo="Estado de tu viaje" pie="Transit·Ya · Seguimiento en tiempo real" ancho={480}>
      {loading && (
        <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '.75rem', color: 'var(--text2)', padding: '2rem' }} role="status">
          <span className="spinner" /> Cargando información del viaje…
        </div>
      )}

      {error && <div className="alert alert-error" role="alert">{error}</div>}

      {viaje && info && (
        <>
          {/* Card estado */}
          <div className="card" style={{ borderColor: info.color, borderWidth: 2 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '.75rem', marginBottom: '1.25rem' }}>
              <div>
                <p style={{ color: 'var(--text2)', fontSize: '.76rem', marginBottom: '.2rem' }}>ID del viaje</p>
                <p style={{ color: 'var(--text)', fontFamily: 'var(--font-display)', fontVariantNumeric: 'tabular-nums', fontSize: '.95rem', fontWeight: 800 }}>{viaje.id}</p>
              </div>
              <span className={`badge badge-${info.tono} badge--ico`} style={{ fontSize: '.85rem' }}>
                <info.Icon size={15} stroke={2} aria-hidden /> {viaje.estado}
              </span>
            </div>

            <div style={{ display: 'grid', gap: '.75rem' }}>
              {([
                [IconUser,     'Pasajero',     viaje.pasajero],
                [IconCar,      'Chofer',       viaje.chofer],
                [IconCalendar, 'Fecha / Hora', `${viaje.fecha}${viaje.hora ? ' ' + viaje.hora : ''}`],
                [IconMapPin,   'Origen',       viaje.origen],
                [IconFlag,     'Destino',      viaje.destino],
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

          {/* Mapa ubicación chofer */}
          {tieneUbicacion && (
            <div className="card" style={{ padding: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '.5rem', marginBottom: '.75rem' }}>
                <p style={{ color: 'var(--text)', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '.95rem', display: 'flex', alignItems: 'center', gap: '.4rem' }}>
                  <IconMapPin size={18} stroke={1.8} aria-hidden style={{ color: 'var(--cobalto)' }} /> Ubicación del chofer
                </p>
                {viaje.choferUltimaActualizacion && (
                  <p style={{ color: 'var(--text2)', fontSize: '.74rem' }}>
                    Actualizado: {new Date(viaje.choferUltimaActualizacion).toLocaleTimeString('es-AR')}
                  </p>
                )}
              </div>
              <MapaChofer lat={choferLat!} lng={choferLng!} nombre={viaje.chofer || 'Chofer'} />
              {viaje.estado === 'En curso' && (
                <p style={{ color: 'var(--text2)', fontSize: '.78rem', marginTop: '.6rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '.35rem' }}>
                  <IconRefresh size={14} stroke={2} aria-hidden /> La ubicación se actualiza automáticamente cada 30 segundos
                </p>
              )}
            </div>
          )}

          {!tieneUbicacion && viaje.estado === 'En curso' && (
            <div className="alert alert-info" role="status">El chofer aún no ha compartido su ubicación</div>
          )}
        </>
      )}
    </PublicShell>
  );
}
