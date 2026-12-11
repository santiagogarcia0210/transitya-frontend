// Envíos (rubro paquetería / transporte de carga): lo que comparten las pantallas del módulo.
// Los nombres de campos y estados son los del backend (routes/paqueteria.js, services/enviosOperacion.js).

export const API_PAQ = '/api/paqueteria';

export const ESTADOS_ENVIO = ['pendiente', 'asignado', 'cargado', 'en_camino', 'entregado', 'devuelto', 'cancelado'] as const;
export type EstadoEnvio = typeof ESTADOS_ENVIO[number];

export const ESTADO_LABEL: Record<EstadoEnvio, string> = {
  pendiente: 'Pendiente', asignado: 'Asignado', cargado: 'Cargado', en_camino: 'En camino',
  entregado: 'Entregado', devuelto: 'Devuelto', cancelado: 'Cancelado',
};
export const ESTADO_BADGE: Record<EstadoEnvio, string> = {
  pendiente: 'badge-amber', asignado: 'badge-blue', cargado: 'badge-blue', en_camino: 'badge-blue',
  entregado: 'badge-green', devuelto: 'badge-red', cancelado: 'badge-gray',
};

/** Código de estado a partir de lo guardado (código nuevo o etiqueta vieja). Igual que el backend. */
export function normalizarEstado(e: unknown): EstadoEnvio {
  const s = String(e ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '_');
  if ((ESTADOS_ENVIO as readonly string[]).includes(s)) return s as EstadoEnvio;
  if (s === 'no_entregado') return 'devuelto';
  if (s === 'en_curso') return 'en_camino';
  return 'pendiente';
}

export type Hito = 'cargado' | 'salio' | 'llego';
export const HITOS: Hito[] = ['cargado', 'salio', 'llego'];
export const HITO_LABEL: Record<Hito, string> = { cargado: 'Cargado', salio: 'Salió', llego: 'Llegó' };
export const HITO_DESCRIPCION: Record<Hito, string> = { cargado: 'Camión cargado', salio: 'Salió a destino', llego: 'Llegó a destino' };

export interface MarcaHito { fecha: string; registradoEn?: string; uid?: string; usuario?: string }
export interface Horarios { cargaInicio?: string; cargaFin?: string; descargaInicio?: string; descargaFin?: string }
export interface Km { inicial?: number; final?: number; recorrido?: number }
export interface HistorialItem { estado: string; fecha: string; usuario?: string; nota?: string }

export interface Envio {
  id: string; nroEnvio: string; fecha: string;
  clienteId: string; clienteNombre: string; clienteTelefono: string;
  repartidorId: string; repartidorNombre: string;
  direccionOrigen: string; direccionDestino: string; localidadDestino: string;
  descripcion: string; bultos: number; pesoKg: number; valorDeclarado: number; precio: number;
  prioridad: string; notas: string; estado: EstadoEnvio;
  hitos: Partial<Record<Hito, MarcaHito>>; horarios: Horarios; km: Km;
  facturaId: string; facturadoEn: string; facturado: boolean; fechaEntrega: string;
  creadoEn: string; historial: HistorialItem[];
}

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const obj = <T,>(v: unknown): T => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as T;

/** Envío como lo usan las pantallas, tolerando nombres viejos (direccionEntrega, monto, observaciones). */
export function normEnvio(e: Record<string, unknown>): Envio {
  const facturaId = str(e.facturaId);
  return {
    id: str(e.id || e._fsId), nroEnvio: str(e.nroEnvio || e.tracking), fecha: str(e.fecha),
    clienteId: str(e.clienteId), clienteNombre: str(e.clienteNombre || e.cliente), clienteTelefono: str(e.clienteTelefono),
    repartidorId: str(e.repartidorId), repartidorNombre: str(e.repartidorNombre || e.repartidor),
    direccionOrigen: str(e.direccionOrigen), direccionDestino: str(e.direccionDestino || e.direccionEntrega || e.direccion),
    localidadDestino: str(e.localidadDestino), descripcion: str(e.descripcion),
    bultos: num(e.bultos), pesoKg: num(e.pesoKg), valorDeclarado: num(e.valorDeclarado), precio: num(e.precio ?? e.monto),
    prioridad: str(e.prioridad) || 'normal', notas: str(e.notas || e.observaciones), estado: normalizarEstado(e.estado),
    hitos: obj(e.hitos), horarios: obj(e.horarios), km: obj(e.km),
    facturaId, facturadoEn: str(e.facturadoEn), facturado: !!facturaId || e.facturado === true,
    fechaEntrega: str(e.fechaEntrega), creadoEn: str(e.creadoEn),
    historial: Array.isArray(e.historial) ? (e.historial as HistorialItem[]) : [],
  };
}

/** Lista de una respuesta del backend: { envios: [...] }, { clientes: [...] }, etc. */
export function lista<T = Record<string, unknown>>(data: unknown, clave: string): T[] {
  if (Array.isArray(data)) return data as T[];
  const v = data && typeof data === 'object' ? (data as Record<string, unknown>)[clave] : undefined;
  return Array.isArray(v) ? (v as T[]) : [];
}

/** Mensaje para mostrar en pantalla a partir de un error de axios (o cualquier otro). */
export function mensajeError(err: unknown, defecto = 'No se pudo completar la operación.'): string {
  const e = err as { response?: { status?: number; data?: { mensaje?: string } }; message?: string } | null;
  if (e?.response?.data?.mensaje) return e.response.data.mensaje;
  if (e?.response?.status === 403) return 'No tenés permiso para hacer esto.';
  if (e?.response?.status === 404) return 'No se encontró lo que buscabas.';
  if (e && !e.response) return 'Sin conexión con el servidor. Revisá tu señal e intentá de nuevo.';
  return defecto;
}

export const fmtPesos = (n: number) =>
  n.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });

/** dd/MM/yyyy HH:mm de un ISO; si no se entiende, el texto como vino. */
export function fmtFechaHora(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** yyyy-MM-dd (input type=date) a partir de dd/MM/yyyy o ISO. */
export function aInputFecha(f: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(f || '');
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return /^\d{4}-\d{2}-\d{2}/.test(f || '') ? f.slice(0, 10) : '';
}

export const CONDICIONES_IVA = ['Responsable Inscripto', 'Monotributo', 'IVA Exento', 'Consumidor Final'] as const;
