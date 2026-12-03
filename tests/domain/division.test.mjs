/**
 * Pedido dividido (división de factura), tareas 34 y 35: SDD 2026-12-02-division-factura-hh de exodus-gtm-pwa
 * (`revision-surtido`, `asignacion-tarea`, `catalogo-bandera-sucursal`, `empacar-pedido`, `embarque-pedido`). Cada prueba
 * nombra el requisito (y, si lo tiene, el escenario) que comprueba, sobre las semillas del catálogo de la demo.
 *
 * Correr con: npm run test:domain
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { etiqueta } from '../../src/domain/codigos.ts';
import {
  evaluarLectura,
  pasoFinalizar,
  pedidoEnPantalla,
  pedidosDeDivision,
  revisionReducer,
  textoDivision,
  vistaDivision,
} from '../../src/domain/revision.ts';
import {
  desgloseDivision,
  divisionNoFacturable,
  embarquesCompatiblesDivision,
  facturacionDesdeRevision,
  facturacionReducer,
  faltanFacturas,
  tareaTerminada,
} from '../../src/domain/facturacion.ts';
import {
  SIMULACION_INICIAL,
  empaqueDeDivisionEnHH,
  esRondaMultipedido,
  revisionDeDivisionEnHH,
  situacionEmpaque,
} from '../../src/domain/simulacion.ts';
import { FACTURACION_BASE_DIVISION, PRECIOS, datosFactura } from '../../src/mocks/facturacion.ts';
import { ESCENARIOS } from '../../src/navigation/escenarios.ts';

const rev = (id) => ESCENARIOS[id].revision;
const fac = (id) => ESCENARIOS[id].facturacion;
const sim = (id) => ({ ...SIMULACION_INICIAL, ...ESCENARIOS[id].simulacion });
const partida = (s, codigo) => vistaDivision(s).partidas.find((x) => x.codigo === codigo);
const porPedido = (s, codigo) => s.pedidos.map((p) => p.partidas.find((x) => x.codigo === codigo)?.revisado ?? null);

/* ---------- Revisión (34) ---------- */

test('Revisión de la división en una sola ventana · Productos de los tres pedidos', () => {
  const s = rev('division-revision');
  assert.equal(s.division, true);
  assert.deepEqual(s.pedidos.map((p) => p.id), ['2001', '2002', '2003']);
  assert.equal(textoDivision(s), 'División de factura · 3 pedidos');
  assert.equal(pedidosDeDivision(s), 'Pedidos 2001, 2002 y 2003');
  const v = pedidoEnPantalla(s);
  assert.deepEqual(v.partidas.map((x) => x.codigo).sort(), ['5501882', '5502010', '5503115', '5504220']);
});

test('Sin negar mercancía en la división · Producto que viene en dos pedidos: 5501882 una vez con 5 piezas', () => {
  let s = rev('division-revision');
  assert.equal(partida(s, '5501882').surtido, 5);
  // La lectura se valida contra la cantidad sumada: 5 entra, 6 es sobrante.
  assert.equal(evaluarLectura(vistaDivision(s), etiqueta('5501882', 6)).tipo, 'sobrante');
  const ok = evaluarLectura(vistaDivision(s), etiqueta('5501882', 5));
  assert.deepEqual(ok, { tipo: 'ok', codigo: '5501882', cantidad: 5 });
  s = revisionReducer(s, { type: 'sumar', codigo: '5501882', cantidad: 5 });
  assert.equal(partida(s, '5501882').revisado, 5);
  // Por dentro se reparte en el orden de los pedidos (2 en 2001 y 3 en 2002).
  assert.deepEqual(porPedido(s, '5501882'), [2, 3, null]);
});

test('Sin negar mercancía en la división: negar, quitar negaciones y sacar un corporativo no cambian nada', () => {
  const s = rev('division-revision');
  for (const a of [
    { type: 'negar', codigo: '5501882', negacion: { tipo: 'negado', motivo: 'Sin existencia' } },
    { type: 'quitarNegaciones' },
    { type: 'retirarPedido' },
  ]) {
    assert.equal(revisionReducer(s, a), s);
  }
  // Con diferencias, el gestor de discrepancias sale (en la pantalla, solo con "Regresar").
  assert.equal(pasoFinalizar(vistaDivision(s)).tipo, 'discrepancias');
});

test('Revisión de la división · fijar una cantidad sumada la reparte hasta lo surtido de cada pedido', () => {
  let s = rev('division-revision');
  s = revisionReducer(s, { type: 'fijar', codigo: '5501882', cantidad: 4 });
  assert.deepEqual(porPedido(s, '5501882'), [2, 2, null]);
  s = revisionReducer(s, { type: 'fijar', codigo: '5501882', cantidad: 0 });
  assert.deepEqual(porPedido(s, '5501882'), [0, 0, null]);
});

test('Finalizar la revisión de la división · Revisión completa: los tres pedidos revisados en un solo paso', () => {
  let s = rev('division-revision-casi');
  assert.equal(partida(s, '5503115').revisado, 0);
  s = revisionReducer(s, { type: 'fijar', codigo: '5503115', cantidad: 2 });
  assert.deepEqual(pasoFinalizar(vistaDivision(s)), { tipo: 'confirmar', sinDiferencias: true });
  s = revisionReducer(s, { type: 'finalizarPedido' });
  assert.deepEqual(s.pedidos.map((p) => p.estado), ['revisado', 'revisado', 'revisado']);
  assert.equal(pedidoEnPantalla(s), null);
});

test('Finalizar la revisión de la división · Sin red: la falla se simula con el folio de la tarea', () => {
  const s = rev('division-revision-sin-red');
  assert.equal(sim('division-revision-sin-red').fallaFinalizarRevision, vistaDivision(s).id);
});

test('Salir y retomar la revisión de la división · Salir a mitad: se pierde el avance de toda la división', () => {
  const s = revisionReducer(rev('division-revision-casi'), { type: 'descartarAvance' });
  assert.ok(s.pedidos.every((p) => p.estado === 'pendiente' && p.partidas.every((x) => x.revisado === 0)));
});

test('Bandera de división de factura en HH: con la revisión independiente; las de la ronda no cuentan', () => {
  assert.equal(revisionDeDivisionEnHH(sim('division-revision-tareas')), true);
  assert.equal(revisionDeDivisionEnHH(sim('division-sin-bandera')), false);
  assert.equal(revisionDeDivisionEnHH(sim('division-solo-bandera')), false);
  // Pedido dividido con las banderas de la ronda multipedido: "Tarea incompleta" de todos modos.
  const ronda = sim('division-banderas-ronda');
  assert.equal(ronda.revisionMultipedidoEnHH && ronda.facturacionRondaEnHH, true);
  assert.equal(revisionDeDivisionEnHH(ronda), false);
  // Sin consultar: último valor guardado o, si nunca se consultó, apagada.
  assert.equal(revisionDeDivisionEnHH(sim('division-bandera-guardada')), true);
  assert.equal(revisionDeDivisionEnHH(sim('division-bandera-nunca')), false);
  // Nunca se abre como ronda multipedido.
  assert.equal(esRondaMultipedido(sim('division-revision-tareas'), 3), false);
});

test('Bandera apagada con un pedido solo: el pedido 1001 no es división y se revisa como hoy', () => {
  const s = rev('division-pedido-solo');
  assert.equal(s.division, undefined);
  assert.equal(pedidoEnPantalla(s).id, '1001');
});

/* ---------- Facturación y embarque (35) ---------- */

test('Tarea de empacar después de la revisión de la división: la 35 es de la división, con folios desde TENF-1301', () => {
  let r = revisionReducer(rev('division-revision-casi'), { type: 'fijar', codigo: '5503115', cantidad: 2 });
  r = revisionReducer(r, { type: 'finalizarPedido' });
  const s = facturacionDesdeRevision(r, PRECIOS, datosFactura(), FACTURACION_BASE_DIVISION);
  assert.equal(s.division, true);
  assert.deepEqual(s.pedidos.map((p) => p.id), ['2001', '2002', '2003']);
  assert.equal(s.siguienteFolio, 1301);
});

test('Desglose de facturas de la división · División de tres pedidos: 3 facturas y total $4,850.00', () => {
  const d = desgloseDivision(fac('division-facturacion'));
  assert.deepEqual(
    d.facturas.map((f) => [f.pedido, f.monto, f.folio]),
    [
      ['2001', 2000, null],
      ['2002', 2000, null],
      ['2003', 850, null],
    ],
  );
  assert.equal(d.total, 4850);
});

test('Generar las facturas de la división · Tres facturas generadas: TENF-1301, TENF-1302 y TENF-1303', () => {
  let s = fac('division-facturacion');
  for (const p of faltanFacturas(s)) s = facturacionReducer(s, { type: 'facturarPedido', pedidoId: p.id, timbrada: true });
  assert.deepEqual(desgloseDivision(s).facturas.map((f) => f.folio), ['TENF-1301', 'TENF-1302', 'TENF-1303']);
  assert.equal(faltanFacturas(s).length, 0);
});

test('Generar las facturas de la división · Falla al generar la tercera: el reintento genera solo la del 2003', () => {
  let s = fac('division-falla-tercera');
  assert.equal(sim('division-falla-tercera').fallaGenerarFactura, '2003');
  s = facturacionReducer(s, { type: 'facturarPedido', pedidoId: '2001', timbrada: true });
  s = facturacionReducer(s, { type: 'facturarPedido', pedidoId: '2002', timbrada: true });
  assert.deepEqual(faltanFacturas(s).map((p) => p.id), ['2003']);
  // Generar otra vez una que ya existe no hace nada (no se duplica).
  assert.equal(facturacionReducer(s, { type: 'facturarPedido', pedidoId: '2001', timbrada: true }), s);
  s = facturacionReducer(s, { type: 'facturarPedido', pedidoId: '2003', timbrada: true });
  assert.deepEqual(desgloseDivision(s).facturas.map((f) => f.folio), ['TENF-1301', 'TENF-1302', 'TENF-1303']);
});

test('Generar las facturas de la división: una sin timbrar queda "sin-timbrar" y se embarca igual', () => {
  let s = fac('division-sin-timbrar');
  for (const p of faltanFacturas(s)) {
    s = facturacionReducer(s, { type: 'facturarPedido', pedidoId: p.id, timbrada: !sim('division-sin-timbrar').facturaSinTimbrar.includes(p.id) });
  }
  assert.deepEqual(s.pedidos.map((p) => p.factura.estado), ['timbrada', 'sin-timbrar', 'timbrada']);
  s = facturacionReducer(s, { type: 'crearEmbarqueDivision', paqueteria: 'PAQUETERIA INTERNA', comentario: 'Andén 1' });
  assert.equal(tareaTerminada(s), true);
});

test('Pedido de la división que no se puede facturar en la HH · Existencia insuficiente en el 2002', () => {
  const no = divisionNoFacturable(fac('division-no-facturable'), situacionEmpaque(sim('division-no-facturable')));
  assert.equal(no.pedido.id, '2002');
  assert.equal(no.causa, 'existencia');
  assert.equal(divisionNoFacturable(fac('division-facturacion'), situacionEmpaque(sim('division-facturacion'))), null);
});

test('División sin las banderas · Revisión en HH y facturación en Exodus Sucursales', () => {
  assert.equal(empaqueDeDivisionEnHH(sim('division-facturacion-tareas')), true);
  assert.equal(empaqueDeDivisionEnHH(sim('division-sin-facturacion')), false);
  assert.equal(revisionDeDivisionEnHH(sim('division-sin-facturacion')), true);
});

test('Retomar la facturación de la división · Facturas generadas sin embarque: no falta ninguna', () => {
  const s = fac('division-retomar');
  assert.equal(faltanFacturas(s).length, 0);
  assert.equal(tareaTerminada(s), false);
  // Ya facturados, no cuentan en la evaluación al confirmar.
  assert.equal(divisionNoFacturable(s, situacionEmpaque({ ...sim('division-retomar'), causaAlConfirmar: { '2002': 'existencia' } })), null);
});

test('Embarque de la división · Las tres facturas en un embarque nuevo (890) y Cierre de la tarea', () => {
  const s0 = fac('division-embarque-nuevo');
  const s = facturacionReducer(s0, { type: 'crearEmbarqueDivision', paqueteria: 'PAQUETERIA INTERNA', comentario: 'Recibe almacén' });
  assert.deepEqual(s.pedidos.map((p) => `${p.id}:${p.embarqueId}:${p.estado}`), ['2001:890:embarcado', '2002:890:embarcado', '2003:890:embarcado']);
  assert.equal(s.embarques.find((e) => e.id === '890').facturas, 3);
  assert.equal(tareaTerminada(s), true);
  // Sin todas las facturas generadas no se liga nada.
  const sinFacturas = fac('division-facturacion');
  assert.equal(facturacionReducer(sinFacturas, { type: 'crearEmbarqueDivision', paqueteria: 'PAQUETERIA INTERNA', comentario: 'x' }), sinFacturas);
});

test('Embarque de la división · existente: las tres al 880 (el más viejo va primero) y se guarda el comentario', () => {
  const s0 = fac('division-embarque-existente');
  assert.deepEqual(embarquesCompatiblesDivision(s0).map((e) => e.id), ['880', '885']);
  const s = facturacionReducer(s0, { type: 'ligarEmbarqueDivision', embarqueId: '880', comentario: 'Entregar por andén 4' });
  assert.ok(s.pedidos.every((p) => p.embarqueId === '880' && p.estado === 'embarcado'));
  const e = s.embarques.find((x) => x.id === '880');
  assert.equal(e.facturas, 4);
  assert.equal(e.comentario, 'Entregar por andén 4');
});

test('Cierre de la tarea de empacar de la división · Falla al ligar: la falla se simula sobre un pedido de la división', () => {
  assert.equal(sim('division-falla-ligar').fallaLigarEmbarque, '2001');
  assert.equal(tareaTerminada(fac('division-falla-ligar')), false);
});
