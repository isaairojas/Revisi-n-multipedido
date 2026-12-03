/**
 * Revisión de la ronda multipedido (SDD 2026-11-30-revision-multipedido-ronda de exodus-gtm-pwa). Cada prueba nombra el
 * requisito (y, si lo tiene, el escenario) que comprueba, sobre las semillas que usa el catálogo de la demo.
 *
 * Correr con: npm run test:domain
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { etiqueta } from '../../src/domain/codigos.ts';
import {
  alAbrirRevision,
  avance,
  despuesDeCerrar,
  detalleRevision,
  evaluarLectura,
  indicador,
  marcarFinalizadosEnSucursales,
  ordenarPartidas,
  pasoFinalizar,
  pedidoEnCurso,
  pedidoNegadoCompleto,
  revisionReducer,
} from '../../src/domain/revision.ts';
import { SIMULACION_INICIAL, esRondaMultipedido, revisionDeRondaEnHH } from '../../src/domain/simulacion.ts';
import { facturacionDesdeRevision } from '../../src/domain/facturacion.ts';
import { FACTURACION_BASE, PRECIOS, datosFactura } from '../../src/mocks/facturacion.ts';
import { ESCENARIOS } from '../../src/navigation/escenarios.ts';
import { CASOS } from '../../src/navigation/catalogo.ts';

const rev = (id) => ESCENARIOS[id].revision;
const sim = (id) => ({ ...SIMULACION_INICIAL, ...ESCENARIOS[id].simulacion });
const ids = (s) => s.pedidos.map((p) => `${p.letra}·${p.id}`);
/** Finaliza el pedido en curso como lo hace la pantalla: envío exitoso y avisos de la ronda. */
function finalizar(s, cancelados = []) {
  const despues = revisionReducer(s, { type: 'finalizarPedido' });
  const cerrado = despues.pedidos.find((p) => p.id === pedidoEnCurso(s).id);
  return despuesDeCerrar(despues, cerrado, cancelados);
}
const avisos = (paso) => paso.avisos.map((a) => `${a.tipo} ${a.pedido.letra}`);

test('Recorrido de la ronda multipedido · Ronda completa en orden: abre A, luego B, luego C', () => {
  const s = rev('revision');
  assert.deepEqual(ids(s), ['A·1001', 'B·1002', 'C·1003']);
  assert.equal(pedidoEnCurso(s).id, '1001');
  assert.deepEqual(indicador(s), { n: 1, total: 3 });
  assert.deepEqual(pedidoEnCurso(s).partidas.map((x) => x.codigo).sort(), ['0486600', '1365800', '1394010', '2389475']);
});

test('Recorrido · Pedido retirado durante el surtido: no entra y C conserva su letra ("Pedido 2 de 2")', () => {
  let s = rev('revision-sin-b');
  assert.deepEqual(ids(s), ['A·1001', 'C·1003']);
  assert.deepEqual(indicador(s), { n: 1, total: 2 });
  s = revisionReducer(revisionReducer(s, { type: 'fijar', codigo: '1365800', cantidad: 1 }), { type: 'finalizarPedido' });
  assert.equal(pedidoEnCurso(s).letra, 'C');
  assert.deepEqual(indicador(s), { n: 2, total: 2 });
});

test('Recorrido · Pedido negado por completo en el surtido: no entra', () => {
  assert.deepEqual(ids(rev('revision-b-negado')), ['A·1001', 'C·1003']);
});

test('Tarea de revisión después del surtido: con las dos banderas; sin cualquiera, "Tarea incompleta"', () => {
  assert.equal(revisionDeRondaEnHH(SIMULACION_INICIAL), true);
  assert.equal(ESCENARIOS['revision-fin-surtido'].simulacion.revisionMultipedidoEnHH, true);
  assert.equal(revisionDeRondaEnHH(sim('revision-sin-bandera')), false, 'sin la de revisión multipedido');
  assert.equal(revisionDeRondaEnHH(sim('revision-solo-multipedido')), false, 'sin la de revisión independiente');
});

test('Bandera de revisión multipedido sin consultar: último valor guardado; nunca consultada → apagada', () => {
  assert.equal(revisionDeRondaEnHH(sim('revision-bandera-guardada')), true);
  assert.equal(revisionDeRondaEnHH(sim('revision-bandera-nunca')), false);
});

test('Pedido dividido no es ronda multipedido: solo la ronda del multipedido V2 abre la revisión de la ronda', () => {
  assert.equal(esRondaMultipedido(SIMULACION_INICIAL, 3), true);
  assert.equal(esRondaMultipedido({ ...SIMULACION_INICIAL, origenRonda: 'factura-dividida' }, 2), false);
  assert.equal(esRondaMultipedido(SIMULACION_INICIAL, 1), false);
});

test('Paso al siguiente pedido · Paso de A a B: "Pedido A revisado" con "Continúa con: B · Pedido 1002 · REFACCIONARIA LA ÚNICA"', () => {
  let s = rev('revision-a-casi');
  const a = pedidoEnCurso(s);
  assert.deepEqual(evaluarLectura(a, etiqueta('1365800', 1)), { tipo: 'ok', codigo: '1365800', cantidad: 1 });
  s = revisionReducer(s, { type: 'sumar', codigo: '1365800', cantidad: 1 });
  assert.equal(avance(pedidoEnCurso(s)), 100);
  assert.deepEqual(pasoFinalizar(pedidoEnCurso(s)), { tipo: 'confirmar', sinDiferencias: true });
  const paso = finalizar(s);
  assert.deepEqual(avisos(paso), ['revisado A']);
  assert.equal(paso.siguiente.id, '1002');
  assert.equal(detalleRevision(paso.siguiente), 'REFACCIONARIA LA ÚNICA');
  assert.deepEqual(indicador(paso.estado), { n: 2, total: 3 });
});

test('Resultado de la finalización · Último pedido de la ronda: sin aviso de paso ("Revisión finalizada")', () => {
  let s = rev('revision-c-ultimo');
  assert.equal(pedidoEnCurso(s).id, '1003');
  s = revisionReducer(s, { type: 'fijar', codigo: '2010000', cantidad: 1 });
  const paso = finalizar(s);
  assert.deepEqual(paso.avisos, []);
  assert.equal(paso.siguiente, null);
});

test('Retomar la revisión de la ronda · Salir a mitad del segundo pedido: B sin avance, "Pedido 2 de 3"', () => {
  let s = rev('revision-retomar');
  assert.equal(pedidoEnCurso(s).id, '1002');
  assert.ok(avance(pedidoEnCurso(s)) > 0);
  s = revisionReducer(s, { type: 'descartarAvance' });
  assert.equal(s.pedidos[0].estado, 'revisado');
  assert.equal(pedidoEnCurso(s).id, '1002');
  assert.equal(avance(pedidoEnCurso(s)), 0);
  assert.deepEqual(indicador(s), { n: 2, total: 3 });
  assert.equal(pedidoEnCurso(rev('revision-salir-aviso')).id, '1002', 'Salir en el aviso entre pedidos: se abre B');
});

test('Orden de la lista: parciales, sin revisar, completos; por código', () => {
  const s = revisionReducer(revisionReducer(rev('revision'), { type: 'sumar', codigo: '0486600', cantidad: 3 }), {
    type: 'fijar',
    codigo: '1394010',
    cantidad: 4,
  });
  assert.deepEqual(ordenarPartidas(pedidoEnCurso(s).partidas).map((x) => x.codigo), ['0486600', '1365800', '2389475', '1394010']);
});

test('Producto de otro pedido de la ronda: "Producto incorrecto" (y los demás rechazos de hoy)', () => {
  const a = pedidoEnCurso(rev('revision'));
  assert.equal(evaluarLectura(a, '12345').tipo, 'invalido');
  assert.equal(evaluarLectura(a, etiqueta('9999999', 1)).tipo, 'incorrecto');
  // 2012000 está en B y C, no en A.
  assert.equal(evaluarLectura(a, etiqueta('2012000', 1)).tipo, 'incorrecto');
  assert.equal(evaluarLectura(a, '0486600').tipo, 'manual');
  assert.equal(evaluarLectura(a, etiqueta('0486600', 12)).tipo, 'sobrante');
  assert.equal(evaluarLectura(a, '1394010').tipo, 'simplificada');
});

test('Finalizar en el orden de hoy: promoción (solo del pedido), discrepancias y corporativo', () => {
  const promo = pasoFinalizar(pedidoEnCurso(rev('revision-promocion')));
  assert.equal(promo.tipo, 'promocion');
  assert.deepEqual(promo.codigos.map((x) => `${x.codigo} ${x.revisado} de ${x.surtido}`), ['0486600 5 de 11', '2389475 2 de 2']);

  let s = rev('revision-discrepancias');
  assert.deepEqual(pasoFinalizar(pedidoEnCurso(s)), { tipo: 'discrepancias', codigos: ['0486600', '1365800'] });
  s = revisionReducer(s, { type: 'negar', codigo: '0486600', negacion: { tipo: 'parcialidad', motivo: 'Sin existencia' } });
  s = revisionReducer(s, { type: 'negar', codigo: '1365800', negacion: { tipo: 'negado', motivo: 'Sin existencia' } });
  assert.deepEqual(pasoFinalizar(pedidoEnCurso(s)), { tipo: 'confirmar', sinDiferencias: false });
  assert.equal(pedidoNegadoCompleto(pedidoEnCurso(s)), false, 'una parcialidad no es negar todo');
  s = revisionReducer(s, { type: 'quitarNegaciones' });
  assert.equal(pasoFinalizar(pedidoEnCurso(s)).tipo, 'discrepancias');
});

test('Pedido corporativo retirado · dentro de una ronda: "Pedido retirado de la ronda" y se abre C con "Pedido 2 de 2"', () => {
  const corp = rev('revision-corporativo');
  assert.equal(pedidoEnCurso(corp).id, '1002');
  assert.deepEqual(pasoFinalizar(pedidoEnCurso(corp)), { tipo: 'corporativo' });
  const despues = revisionReducer(corp, { type: 'retirarPedido' });
  const paso = despuesDeCerrar(despues, despues.pedidos[1], []);
  assert.deepEqual(avisos(paso), ['retirado B']);
  assert.equal(paso.siguiente.id, '1003');
  assert.deepEqual(indicador(paso.estado), { n: 2, total: 2 }, 'el sacado ya no cuenta');
});

test('Pedido corporativo retirado · Retirar el último pendiente: solo su aviso y después "Revisión finalizada"', () => {
  const s = rev('revision-corporativo-ultimo');
  const despues = revisionReducer(s, { type: 'retirarPedido' });
  const paso = despuesDeCerrar(despues, despues.pedidos[2], []);
  assert.deepEqual(avisos(paso), ['retirado C']);
  assert.equal(paso.siguiente, null);
});

test('Pedido de la ronda cancelado · a mitad: "Pedido A revisado" → "Pedido B cancelado" → C con "Pedido 2 de 2"', () => {
  const s = revisionReducer(rev('revision-cancelado-mitad'), { type: 'fijar', codigo: '1365800', cantidad: 1 });
  const paso = finalizar(s, sim('revision-cancelado-mitad').canceladosRevision);
  assert.deepEqual(avisos(paso), ['revisado A', 'cancelado B']);
  assert.equal(paso.siguiente.id, '1003', '"Continúa con" nombra al que sí se revisa');
  assert.deepEqual(indicador(paso.estado), { n: 2, total: 2 });
});

test('Qué sigue después del aviso de pedido cancelado · Último pedido cancelado: "Pedido B revisado" sin "Continúa con", "Pedido C cancelado" y "Revisión finalizada"', () => {
  const s = revisionReducer(rev('revision-cancelado-ultimo'), { type: 'fijar', codigo: '0486600', cantidad: 5 });
  const paso = finalizar(s, sim('revision-cancelado-ultimo').canceladosRevision);
  assert.deepEqual(avisos(paso), ['revisado B', 'cancelado C']);
  assert.equal(paso.siguiente, null);
});

test('Pedido de la ronda cancelado · Primer pedido cancelado al abrir y Único pendiente cancelado al retomar', () => {
  const abrir = alAbrirRevision(rev('revision-cancelado-al-abrir'), sim('revision-cancelado-al-abrir').canceladosRevision);
  assert.deepEqual(avisos(abrir), ['cancelado A']);
  assert.equal(abrir.siguiente.id, '1002');
  assert.deepEqual(indicador(abrir.estado), { n: 1, total: 2 });
  const retomar = alAbrirRevision(rev('revision-cancelado-al-retomar'), sim('revision-cancelado-al-retomar').canceladosRevision);
  assert.deepEqual(avisos(retomar), ['cancelado C']);
  assert.equal(retomar.siguiente, null);
});

test('Pedido de la ronda negado por completo en la revisión · Pedido A: "Pedido A cancelado" y B con "Pedido 1 de 2"', () => {
  const s = rev('revision-negado-a');
  assert.ok(pedidoNegadoCompleto(pedidoEnCurso(s)));
  assert.deepEqual(pasoFinalizar(pedidoEnCurso(s)), { tipo: 'confirmar', sinDiferencias: false });
  const paso = finalizar(s);
  assert.deepEqual(avisos(paso), ['negado A']);
  assert.equal(paso.estado.pedidos[0].estado, 'negado');
  assert.equal(paso.siguiente.id, '1002');
  assert.deepEqual(indicador(paso.estado), { n: 1, total: 2 });
});

test('Negado por completo · Último pedido negado: la tarea de empacar no incluye 1003', () => {
  const paso = finalizar(rev('revision-negado-c'));
  assert.deepEqual(avisos(paso), ['negado C']);
  assert.equal(paso.siguiente, null);
  const fac = facturacionDesdeRevision(paso.estado, PRECIOS, datosFactura(), FACTURACION_BASE);
  assert.deepEqual(ids(fac), ['A·1001', 'B·1002']);
});

test('Pedido de la ronda finalizado en Exodus Sucursales · Quedan pedidos: al regresar, B con "Pedido 1 de 2"', () => {
  const s = marcarFinalizadosEnSucursales(rev('revision-finalizado-sucursales'), sim('revision-finalizado-sucursales').revisionFinalizadaEnSucursales);
  assert.equal(s.pedidos[0].estado, 'externo');
  assert.equal(pedidoEnCurso(s).id, '1002');
  assert.deepEqual(indicador(s), { n: 1, total: 2 });
});

test('Finalizado en Exodus Sucursales · Toda la ronda: no queda pendiente y la tarea 35 los incluye', () => {
  const s = marcarFinalizadosEnSucursales(rev('revision-todo-sucursales'), sim('revision-todo-sucursales').revisionFinalizadaEnSucursales);
  assert.equal(pedidoEnCurso(s), null);
  const fac = facturacionDesdeRevision(s, PRECIOS, datosFactura(), FACTURACION_BASE);
  assert.deepEqual(ids(fac), ['A·1001', 'B·1002', 'C·1003']);
});

test('Petición de traspaso en la revisión · Ronda con una petición de traspaso (G-510): B "Pedido 2 de 2"', () => {
  let s = rev('revision-g510');
  assert.equal(s.rondaId, 'G-510');
  assert.deepEqual(ids(s), ['A·1011', 'B·147796']);
  s = revisionReducer(s, { type: 'fijar', codigo: '1365800', cantidad: 1 });
  const paso = finalizar(s);
  assert.equal(paso.siguiente.id, '147796');
  assert.equal(paso.siguiente.traspaso, true);
  assert.equal(detalleRevision(paso.siguiente), 'Sucursal 12');
  assert.deepEqual(indicador(paso.estado), { n: 2, total: 2 });
});

test('Envío de la revisión y manejo de fallas: las semillas de red, servidor y apertura del siguiente', () => {
  assert.equal(sim('revision-falla-red').fallaFinalizarRevision, '1001');
  assert.equal(sim('revision-error-servidor').errorServidorRevision, '1001');
  assert.equal(sim('revision-falla-abrir').fallaAbrirSiguienteRevision, '1002');
});

test('cada caso de revisión del catálogo apunta a una semilla que existe', () => {
  const sueltos = CASOS.filter((x) => x.propuesta && !ESCENARIOS[x.semilla]).map((x) => x.id);
  assert.deepEqual(sueltos, []);
});
