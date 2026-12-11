// Menú del chofer por rubro: "Mis viajes" aparece SOLO en paquetería. Para escolar, especial, traslado (y
// mientras el rubro no cargó) el menú del chofer tiene que ser exactamente el de antes de este cambio.
import { test, describe } from 'node:test';
import assert from 'node:assert';

const G = await import('../src/lib/navGrupos.ts');
const N = await import('../src/lib/navAccess.ts');

const L = h => ({ href: h, label: h });
// Los links del chofer en el orden de Sidebar.tsx (ALL_SIDEBAR_ITEMS): UNIVERSAL + Mi ruta + Mis viajes.
const UNIVERSAL = ['/dashboard', '/dashboard/registro', '/dashboard/asistencia', '/dashboard/egresos', '/dashboard/ingresos',
  '/dashboard/remitos', '/dashboard/reportes-km', '/dashboard/vencimientos', '/dashboard/correo', '/dashboard/administrador'].map(L);
const ITEMS = [...UNIVERSAL, L('/dashboard/mi-ruta'), L('/dashboard/mis-viajes')];
const hrefs = grupos => grupos.flatMap(g => g.links.map(l => l.href));

// Lo que pasaba antes del cambio (Sidebar.tsx en main): filtro por CHOFER_HREFS y sin grupo del rubro.
const ANTES = ['/dashboard', '/dashboard/asistencia', '/dashboard/mi-ruta', '/dashboard/egresos', '/dashboard/remitos', '/dashboard/reportes-km', '/dashboard/vencimientos'];
const menuAntes = () => G.armarGrupos(ITEMS.filter(l => ANTES.includes(l.href)), G.PRINCIPALES_CHOFER, [], 'General');
// Lo que hace Sidebar.tsx ahora.
const menuAhora = tipo => {
  const { pool, delRubro } = N.linksChofer(ITEMS, tipo);
  return G.armarGrupos(pool, G.PRINCIPALES_CHOFER, delRubro, delRubro.length ? (G.TITULO_GESTION[tipo || ''] ?? 'Gestión') : 'General');
};

describe('chofer de escolar, especial, traslado o sin rubro cargado: sin cambios', () => {
  test('la lista base de permisos no cambió', () => {
    assert.deepStrictEqual([...N.CHOFER_HREFS], ANTES);
  });
  for (const tipo of ['transporte_escolar', 'transporte_especial', 'traslado', null, undefined, '', 'rubro_desconocido']) {
    test(`${String(tipo)}: mismos permisos y mismo menú (grupos, orden y títulos)`, () => {
      assert.deepStrictEqual([...N.hrefsChofer(tipo)], ANTES);
      assert.deepStrictEqual(menuAhora(tipo), menuAntes());
      assert.ok(!hrefs(menuAhora(tipo)).includes('/dashboard/mis-viajes'));
    });
  }
});

describe('chofer de paquetería', () => {
  const g = menuAhora('paqueteria');
  test('suma "Mis viajes" y nada más', () => {
    assert.deepStrictEqual([...N.hrefsChofer('paqueteria')], [...ANTES, '/dashboard/mis-viajes']);
    assert.deepStrictEqual(hrefs(g).filter(h => !ANTES.includes(h)), ['/dashboard/mis-viajes']);
  });
  test('"Mis viajes" va en su propio grupo "Paquetería"; lo demás queda igual', () => {
    assert.deepStrictEqual(g.map(x => x.titulo), ['Principal', 'Paquetería', 'General']);
    assert.deepStrictEqual(g[1].links.map(l => l.href), ['/dashboard/mis-viajes']);
    const sinRubro = g.filter(x => x.titulo !== 'Paquetería');
    assert.deepStrictEqual(sinRubro, menuAntes());
  });
  test('un admin no recibe nada de esto (el menú del admin no usa linksChofer)', () => {
    assert.ok(!N.CHOFER_HREFS.has('/dashboard/mis-viajes'));
  });
});
