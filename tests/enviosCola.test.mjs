// Cola local de Mis viajes (src/lib/enviosCola.ts): lo que el chofer carga sin señal no se pierde, se sube en
// orden cuando vuelve la señal, y un rechazo del servidor queda a la vista sin frenar al resto.
import { test, describe } from 'node:test';
import assert from 'node:assert';

const C = await import('../src/lib/enviosCola.ts');
const I = await import('../src/lib/imagenEnvios.ts');

const AHORA = new Date('2026-12-11T15:00:00.000Z');
const hito = (h, envioId = 'v1') => ({ tipo: 'hito', envioId, hito: h, fecha: AHORA.toISOString() });
const armar = () => {
  let q = [];
  q = C.encolar(q, hito('cargado'), 'Cargado', AHORA, 'k1');
  q = C.encolar(q, hito('salio'), 'Salió', AHORA, 'k2');
  q = C.encolar(q, { tipo: 'registro', envioId: 'v1', registro: { tipo: 'adelanto', monto: 100, capturadoEn: AHORA.toISOString() } }, 'Adelanto', AHORA, 'k3');
  return q;
};

describe('cola sin señal', () => {
  test('encolar guarda clave, hora y descripción', () => {
    const q = armar();
    assert.deepStrictEqual(q.map(i => [i.clave, i.estado, i.intentos, i.descripcion]), [['k1', 'pendiente', 0, 'Cargado'], ['k2', 'pendiente', 0, 'Salió'], ['k3', 'pendiente', 0, 'Adelanto']]);
  });
  test('sin señal: no se pierde nada y se corta la vuelta (no se intenta lo siguiente)', async () => {
    const enviados = [];
    const r = await C.procesarCola(armar(), async it => { enviados.push(it.clave); throw new Error('Network Error'); });
    assert.deepStrictEqual(enviados, ['k1']);
    assert.deepStrictEqual([r.items.length, r.sinSenal, r.subidos], [3, true, 0]);
    assert.strictEqual(r.items[0].intentos, 1);
    assert.ok(r.items.every(i => i.estado === 'pendiente'));
  });
  test('5xx, 408 y 429 se reintentan; 4xx es rechazo definitivo', () => {
    assert.deepStrictEqual([503, 500, 408, 429, undefined, 0].map(s => C.clasificar({ ok: false, status: s })), Array(6).fill('reintentar'));
    assert.deepStrictEqual([400, 403, 404, 409, 413].map(s => C.clasificar({ ok: false, status: s })), Array(5).fill('rechazado'));
    assert.strictEqual(C.clasificar({ ok: true, status: 200 }), 'listo');
  });
  test('vuelve la señal: se sube todo en el orden en que se cargó', async () => {
    const orden = [];
    const r = await C.procesarCola(armar(), async it => { orden.push(it.clave); return { ok: true, status: 200 }; });
    assert.deepStrictEqual([orden, r.items, r.subidos], [['k1', 'k2', 'k3'], [], 3]);
  });
  test('un rechazo queda marcado con el mensaje del servidor y no frena al resto', async () => {
    const r = await C.procesarCola(armar(), async it => it.clave === 'k2' ? { ok: false, status: 409, mensaje: 'Primero marcá "Camión cargado".' } : { ok: true });
    assert.deepStrictEqual(r.items.map(i => [i.clave, i.estado, i.ultimoError]), [['k2', 'error', 'Primero marcá "Camión cargado".']]);
    assert.deepStrictEqual([r.subidos, r.rechazados], [2, 1]);
    // Un rechazado no se reintenta solo; el chofer lo reactiva o lo descarta.
    const otra = await C.procesarCola(r.items, async () => { throw new Error('no debería llamarse'); });
    assert.strictEqual(otra.items[0].estado, 'error');
    assert.strictEqual(C.reactivar(r.items, 'k2')[0].estado, 'pendiente');
    assert.deepStrictEqual(C.descartar(r.items, 'k2'), []);
  });
  test('pendientes por viaje y hito pendiente (para mostrarlo en pantalla)', () => {
    const q = C.encolar(armar(), hito('cargado', 'v2'), 'Cargado v2', AHORA, 'k4');
    assert.deepStrictEqual(C.pendientesDe(q, 'v2').map(i => i.clave), ['k4']);
    assert.strictEqual(C.hitoPendiente(q, 'v1', 'salio').hito, 'salio');
    assert.strictEqual(C.hitoPendiente(q, 'v1', 'llego'), null);
  });
  test('claves únicas (uuid v4)', () => {
    const a = C.nuevaClave(), b = C.nuevaClave();
    assert.notStrictEqual(a, b);
    assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('validaciones antes de encolar', () => {
  test('km final no menor que el inicial (igual que el backend)', () => {
    assert.strictEqual(C.validarKm('1000', '1320'), null);
    assert.strictEqual(C.validarKm('', '50'), null);
    assert.match(C.validarKm('500', '400'), /no puede ser menor/);
    assert.match(C.validarKm('-1', ''), /mayores o iguales a 0/);
    assert.match(C.validarKm('abc', ''), /mayores o iguales a 0/);
  });
  test('compresión de fotos: lado mayor 1200 px, sin agrandar, manteniendo la proporción', () => {
    assert.deepStrictEqual(I.medidas(4000, 3000), { ancho: 1200, alto: 900 });
    assert.deepStrictEqual(I.medidas(3000, 4000), { ancho: 900, alto: 1200 });
    assert.deepStrictEqual(I.medidas(800, 600), { ancho: 800, alto: 600 });
    assert.deepStrictEqual([I.LADO_MAX, I.CALIDAD], [1200, 0.75]);
  });
});
