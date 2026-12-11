// Cola local del chofer: lo que se carga en Mis viajes se guarda primero en el celular y se sube cuando hay
// señal. Lógica pura (sin navegador ni red) para poder probarla con node:test; el almacenamiento y el envío
// se pasan como funciones.
//
// Reglas:
// - Se sube en el orden en que se cargó (un "Salió" nunca llega antes que su "Cargado").
// - Sin señal, timeout o error del servidor (5xx, 408, 429): se deja en la cola y se corta la vuelta; se
//   reintenta más tarde sin perder nada.
// - Rechazo definitivo (400, 403, 404, 409, 413…): queda marcado con el mensaje para que el chofer lo vea y
//   decida descartarlo; no frena al resto.
// - Cada operación lleva una clave (uuid) que el backend usa para no duplicar si llega dos veces.

export type OpHito = { tipo: 'hito'; envioId: string; hito: 'cargado' | 'salio' | 'llego'; fecha: string };
export type OpOperacion = { tipo: 'operacion'; envioId: string; datos: Record<string, string | number | null> };
export type OpRegistro = {
  tipo: 'registro'; envioId: string;
  registro: { tipo: 'remito' | 'combustible' | 'adelanto' | 'ticket'; monto?: number; litros?: number; nota?: string; foto?: string; capturadoEn: string };
};
export type Operacion = OpHito | OpOperacion | OpRegistro;

export interface ItemCola {
  clave: string;
  creadoEn: string;
  descripcion: string;
  op: Operacion;
  intentos: number;
  estado: 'pendiente' | 'error';
  ultimoError?: string;
}

export interface RespuestaEnvio { ok: boolean; status?: number; mensaje?: string }

/** uuid v4 (con crypto del navegador o de Node; si no hay, uno armado con Math.random). */
export function nuevaClave(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => {
    const r = Math.random() * 16 | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function encolar(items: ItemCola[], op: Operacion, descripcion: string, ahora = new Date(), clave = nuevaClave()): ItemCola[] {
  return [...items, { clave, creadoEn: ahora.toISOString(), descripcion, op, intentos: 0, estado: 'pendiente' }];
}

/** ¿Qué hacer con una respuesta? */
export function clasificar(r: RespuestaEnvio): 'listo' | 'reintentar' | 'rechazado' {
  if (r.ok) return 'listo';
  const s = r.status;
  if (s === undefined || s === 0 || s >= 500 || s === 408 || s === 429) return 'reintentar';
  return 'rechazado';
}

/**
 * Sube lo pendiente en orden. Devuelve la cola que queda (los rechazados se conservan marcados como error
 * hasta que el chofer los descarte) y qué pasó en esta vuelta.
 */
export async function procesarCola(
  items: ItemCola[],
  enviar: (item: ItemCola) => Promise<RespuestaEnvio>,
): Promise<{ items: ItemCola[]; subidos: number; rechazados: number; sinSenal: boolean }> {
  const resto: ItemCola[] = [];
  let subidos = 0, rechazados = 0, sinSenal = false;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (sinSenal || it.estado === 'error') { resto.push(it); continue; }
    let r: RespuestaEnvio;
    try { r = await enviar(it); } catch { r = { ok: false }; }
    const que = clasificar(r);
    if (que === 'listo') { subidos++; continue; }
    if (que === 'reintentar') {
      sinSenal = true;
      resto.push({ ...it, intentos: it.intentos + 1, ultimoError: r.mensaje || 'Sin conexión. Se reintenta solo.' });
      continue;
    }
    rechazados++;
    resto.push({ ...it, intentos: it.intentos + 1, estado: 'error', ultimoError: r.mensaje || 'El servidor no lo aceptó.' });
  }
  return { items: resto, subidos, rechazados, sinSenal };
}

export function descartar(items: ItemCola[], clave: string): ItemCola[] {
  return items.filter(i => i.clave !== clave);
}

/** Vuelve a intentar los rechazados (por ejemplo, después de que administración corrigió algo). */
export function reactivar(items: ItemCola[], clave: string): ItemCola[] {
  return items.map(i => (i.clave === clave ? { ...i, estado: 'pendiente', ultimoError: undefined } : i));
}

/** Pendientes de un viaje, para mostrarlos en pantalla junto a lo que ya está en el servidor. */
export function pendientesDe(items: ItemCola[], envioId: string): ItemCola[] {
  return items.filter(i => i.op.envioId === envioId);
}

/** Hito marcado en el celular y todavía no subido (para mostrarlo como hecho, con aviso). */
export function hitoPendiente(items: ItemCola[], envioId: string, hito: OpHito['hito']): OpHito | null {
  const it = items.find(i => i.op.tipo === 'hito' && i.op.envioId === envioId && i.op.hito === hito && i.estado === 'pendiente');
  return it ? (it.op as OpHito) : null;
}

/** Km: valida igual que el backend antes de encolar (final no menor que inicial). */
export function validarKm(inicial: string, final: string): string | null {
  const ni = inicial.trim() === '' ? null : Number(inicial.replace(',', '.'));
  const nf = final.trim() === '' ? null : Number(final.replace(',', '.'));
  if ((ni !== null && (!Number.isFinite(ni) || ni < 0)) || (nf !== null && (!Number.isFinite(nf) || nf < 0))) return 'Los kilómetros tienen que ser números mayores o iguales a 0.';
  if (ni !== null && nf !== null && nf < ni) return 'El km final no puede ser menor que el inicial.';
  return null;
}
