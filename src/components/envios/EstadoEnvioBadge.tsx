import { IconClock, IconUserCheck, IconPackage, IconTruck, IconCircleCheck, IconArrowBackUp, IconCircleX, type Icon } from '@tabler/icons-react';
import { ESTADO_BADGE, ESTADO_LABEL, type EstadoEnvio } from '@/lib/envios';

// El estado se reconoce por el ícono y el nombre, no solo por el color.
const ICONO: Record<EstadoEnvio, Icon> = {
  pendiente: IconClock, asignado: IconUserCheck, cargado: IconPackage, en_camino: IconTruck,
  entregado: IconCircleCheck, devuelto: IconArrowBackUp, cancelado: IconCircleX,
};

export default function EstadoEnvioBadge({ estado }: { estado: EstadoEnvio }) {
  const Ico = ICONO[estado];
  return (
    <span className={`badge ${ESTADO_BADGE[estado]} badge--ico`}>
      <Ico size={14} stroke={2} aria-hidden="true" className="ico" /> {ESTADO_LABEL[estado]}
    </span>
  );
}
