// Dónde guarda el celular la cola de Mis viajes: IndexedDB (aguanta fotos; localStorage se queda corto con
// unas pocas). Una cola por usuario, para que dos choferes que comparten el teléfono no mezclen lo suyo.
// Si IndexedDB no está disponible (modo privado, navegador viejo) queda en memoria: se avisa en pantalla
// porque, sin señal, cerrar la pestaña perdería lo pendiente.
import type { ItemCola } from './enviosCola';

const BASE = 'transitya-envios';
const STORE = 'cola';

let memoria: Record<string, ItemCola[]> = {};

function abrir(): Promise<IDBDatabase | null> {
  return new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(BASE, 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
}

export async function persistente(): Promise<boolean> {
  const db = await abrir();
  if (db) db.close();
  return !!db;
}

export async function leerCola(uid: string): Promise<ItemCola[]> {
  const db = await abrir();
  if (!db) return memoria[uid] || [];
  return new Promise(resolve => {
    try {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get('cola:' + uid);
      req.onsuccess = () => { db.close(); resolve(Array.isArray(req.result) ? req.result : []); };
      req.onerror = () => { db.close(); resolve(memoria[uid] || []); };
    } catch { db.close(); resolve(memoria[uid] || []); }
  });
}

export async function guardarCola(uid: string, items: ItemCola[]): Promise<void> {
  memoria = { ...memoria, [uid]: items };
  const db = await abrir();
  if (!db) return;
  await new Promise<void>(resolve => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(items, 'cola:' + uid);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); resolve(); };
    } catch { db.close(); resolve(); }
  });
}
