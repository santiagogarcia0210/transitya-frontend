// Agrupación del menú lateral: lo más usado arriba, sin perder ni repetir links, y sin dar acceso de más.
import { test, describe } from 'node:test';
import assert from 'node:assert';

const G = await import('../src/lib/navGrupos.ts');
const { CHOFER_HREFS } = await import('../src/lib/navAccess.ts');

const L = h => ({ href: h, label: h });
const UNIVERSAL = ['/dashboard', '/dashboard/registro', '/dashboard/asistencia', '/dashboard/egresos', '/dashboard/ingresos',
  '/dashboard/remitos', '/dashboard/reportes-km', '/dashboard/vencimientos', '/dashboard/correo', '/dashboard/administrador'].map(L);
const ESCOLAR = ['/dashboard/panel-admin', '/dashboard/legajos', '/dashboard/presupuestos', '/dashboard/planilla-incluir', '/dashboard/facturacion'].map(L);
const PAQ = ['/dashboard/envios', '/dashboard/clientes', '/dashboard/repartidores'].map(L);
const hrefs = grupos => grupos.flatMap(g => g.links.map(l => l.href));

describe('menú de un admin de transporte escolar', () => {
  const pool = [...UNIVERSAL, L('/dashboard/beneficiarios'), ...ESCOLAR];
  const g = G.armarGrupos(pool, G.PRINCIPALES_ADMIN, ESCOLAR, 'Gestión');
  test('arriba, en este orden: Inicio, Registro, Beneficiarios, Asistencia, Egresos, Ingresos, Remitos', () => {
    assert.strictEqual(g[0].titulo, 'Principal');
    assert.deepStrictEqual(g[0].links.map(l => l.href), G.PRINCIPALES_ADMIN);
  });
  test('después los módulos del rubro y al final el resto', () => {
    assert.deepStrictEqual(g.map(x => x.titulo), ['Principal', 'Gestión', 'General']);
    assert.deepStrictEqual(g[2].links.map(l => l.href), ['/dashboard/reportes-km', '/dashboard/vencimientos', '/dashboard/correo', '/dashboard/administrador']);
  });
  test('no se pierde ni se repite ningún link', () => {
    const todos = hrefs(g);
    assert.strictEqual(todos.length, new Set(todos).size);
    assert.deepStrictEqual([...todos].sort(), pool.map(l => l.href).sort());
  });
});

describe('otros rubros', () => {
  test('paquetería: sin Beneficiarios; Principal con lo que existe y los módulos del rubro aparte', () => {
    const g = G.armarGrupos([...UNIVERSAL, ...PAQ], G.PRINCIPALES_ADMIN, PAQ, 'Paquetería');
    assert.ok(!hrefs(g).includes('/dashboard/beneficiarios'));
    assert.deepStrictEqual(g[0].links.map(l => l.href), ['/dashboard', '/dashboard/registro', '/dashboard/asistencia', '/dashboard/egresos', '/dashboard/ingresos', '/dashboard/remitos']);
    assert.strictEqual(g[1].titulo, 'Paquetería');
  });
  test('solo escolar y especial llevan Beneficiarios', () => {
    assert.ok(G.TIPOS_CON_BENEFICIARIOS.has('transporte_escolar') && G.TIPOS_CON_BENEFICIARIOS.has('transporte_especial'));
    assert.ok(!G.TIPOS_CON_BENEFICIARIOS.has('paqueteria') && !G.TIPOS_CON_BENEFICIARIOS.has('traslado'));
  });
});

describe('menú del chofer', () => {
  const pool = [...UNIVERSAL, L('/dashboard/mi-ruta')].filter(l => CHOFER_HREFS.has(l.href));
  const g = G.armarGrupos(pool, G.PRINCIPALES_CHOFER, [], 'General');
  test('solo ve lo que permite CHOFER_HREFS (el orden no da acceso de más)', () => {
    assert.ok(hrefs(g).every(h => CHOFER_HREFS.has(h)));
    assert.strictEqual(hrefs(g).length, CHOFER_HREFS.size);
  });
  test('Inicio, Mi ruta, Asistencia, Egresos y Remitos arriba; Reportes y Vencimientos después', () => {
    assert.deepStrictEqual(g[0].links.map(l => l.href), ['/dashboard', '/dashboard/mi-ruta', '/dashboard/asistencia', '/dashboard/egresos', '/dashboard/remitos']);
    assert.deepStrictEqual(g[1].links.map(l => l.href), ['/dashboard/reportes-km', '/dashboard/vencimientos']);
  });
  test('Beneficiarios no está en lo permitido al chofer', () => assert.ok(!CHOFER_HREFS.has('/dashboard/beneficiarios')));
});

test('los grupos vacíos no se muestran', () => {
  assert.deepStrictEqual(G.armarGrupos([L('/dashboard')], G.PRINCIPALES_ADMIN, [], 'Gestión').map(g => g.titulo), ['Principal']);
});
