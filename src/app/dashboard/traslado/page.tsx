'use client';
import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { serializarFirestore, toArray } from '@/lib/utils';
import { IconCar, IconUsers } from '@tabler/icons-react';

type Tab = 'viajes' | 'pasajeros' | 'choferes';

export default function TrasladoPage() {
  const [tab, setTab] = useState<Tab>('viajes');
  const [datos, setDatos] = useState<Record<Tab, any[]>>({ viajes: [], pasajeros: [], choferes: [] });
  const [loading, setLoading] = useState<Record<Tab, boolean>>({ viajes: true, pasajeros: true, choferes: true });

  useEffect(() => {
    const tabs: Tab[] = ['viajes', 'pasajeros', 'choferes'];
    tabs.forEach(t => {
      api.get(`/api/traslado/${t}`).then(r => {
        setDatos(prev => ({ ...prev, [t]: toArray(r.data).map(serializarFirestore) }));
        setLoading(prev => ({ ...prev, [t]: false }));
      }).catch(() => setLoading(prev => ({ ...prev, [t]: false })));
    });
  }, []);

  const tabs: { key: Tab; label: React.ReactNode }[] = [
    { key: 'viajes', label: <><IconCar size={16} stroke={1.8} aria-hidden="true" className="ico" />{" Viajes"}</> },
    { key: 'pasajeros', label: <><IconUsers size={16} stroke={1.8} aria-hidden="true" className="ico" />{" Pasajeros"}</> },
    { key: 'choferes', label: <><IconCar size={16} stroke={1.8} aria-hidden="true" className="ico" />{" Choferes"}</> },
  ];

  const lista = datos[tab];
  const isLoading = loading[tab];

  return (
    <div>
      <h2 className="text-2xl font-bold text-[var(--text)] mb-6">Traslado</h2>
      <div className="flex gap-2 mb-6">
        {tabs.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2 rounded-lg text-sm transition ${
              tab === t.key ? 'bg-[var(--cobalto)] text-[var(--nieve)]' : 'bg-[var(--bg4)] text-[var(--text2)] hover:text-[var(--text)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {isLoading ? <p className="text-[var(--text2)]">Cargando...</p> : (
        <div className="space-y-2">
          {lista.map((item, i) => (
            <div key={item.id || i} className="bg-[var(--bg3)] border border-[var(--border)] rounded-xl p-4">
              {tab === 'viajes' && (
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-[var(--text)] font-medium">{item.pasajero || item.PASAJERO || item.nombre || `Viaje #${i + 1}`}</p>
                    <p className="text-[var(--text2)] text-sm">{item.origen || item.ORIGEN || ''} → {item.destino || item.DESTINO || ''}</p>
                    <p className="text-[var(--text2)] text-xs">{item.chofer || item.CHOFER || ''} · {item.fecha || item.FECHA || ''}</p>
                  </div>
                  <p className="text-[var(--cobalto)] font-bold">$ {parseFloat(item.monto || item.MONTO || 0).toLocaleString('es-AR')}</p>
                </div>
              )}
              {tab === 'pasajeros' && (
                <div>
                  <p className="text-[var(--text)] font-medium">{item.nombre || item.NOMBRE || item['APELLIDO Y NOMBRE'] || `Pasajero #${i + 1}`}</p>
                  <p className="text-[var(--text2)] text-sm">{item.telefono || item.TELEFONO || ''} · {item.domicilio || item.DOMICILIO || ''}</p>
                </div>
              )}
              {tab === 'choferes' && (
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-[var(--text)] font-medium">{item.nombre || item.NOMBRE || item.usuario || `Chofer #${i + 1}`}</p>
                    <p className="text-[var(--text2)] text-sm">{item.vehiculo || item.VEHICULO || 'Sin vehículo'}</p>
                  </div>
                  <span className="text-xs px-2 py-1 rounded-full bg-[var(--bg4)] text-[var(--cobalto)]">Chofer</span>
                </div>
              )}
            </div>
          ))}
          {lista.length === 0 && <p className="text-[var(--text2)]">Sin registros.</p>}
        </div>
      )}
    </div>
  );
}
