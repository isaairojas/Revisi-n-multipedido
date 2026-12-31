/**
 * Ajustes de impresión de la factura y del embarque existente: SDD 2026-12-02-ajustes-impresion-embarque-hh de
 * exodus-gtm-pwa (`impresion-documento-pedido`, `embarque-pedido`, `catalogo-bandera-sucursal`). Aplican igual a un pedido
 * solo, a la ronda multipedido y al pedido dividido.
 *
 * Correr con: npm run test:domain
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { cambiosEmbarqueValidos, embarquesCompatibles, facturacionReducer, pedidoEnCurso } from '../../src/domain/facturacion.ts';
import { SIMULACION_INICIAL, imprimeFactura } from '../../src/domain/simulacion.ts';
import { ESCENARIOS } from '../../src/navigation/escenarios.ts';

const fac = (id) => ESCENARIOS[id].facturacion;
const sim = (id) => ({ ...SIMULACION_INICIAL, ...ESCENARIOS[id].simulacion });
const TI = 'PAQUETERIA INTERNA';

test('Configuración de impresión de factura en HH: solo apagada quita la impresión', () => {
  assert.equal(imprimeFactura(sim('facturacion')), true);
  assert.equal(imprimeFactura(sim('impresion-apagada')), false);
  // Sucursal sin alta o configuración sin consultar: imprime como hoy.
  assert.equal(imprimeFactura(sim('impresion-sin-alta')), true);
  assert.equal(imprimeFactura(sim('impresion-sin-consultar')), true);
  // Avisos de impresora con la impresión apagada: el estado de la impresora no cambia.
  assert.equal(sim('impresion-apagada-sin-impresora').impresora, 'no-configurada');
  assert.equal(imprimeFactura(sim('division-impresion-apagada')), false);
});

test('Orden de los embarques compatibles · Dos embarques compatibles: primero el 880 y después el 885', () => {
  const s = fac('embarque-existente');
  assert.deepEqual(s.embarques.map((e) => e.id), ['885', '880']);
  assert.deepEqual(embarquesCompatibles(s, pedidoEnCurso(s)).map((e) => e.id), ['880', '885']);
});

test('Cambiar paquetería y comentario del embarque existente: reglas de comentario solo si se edita', () => {
  const largo = ESCENARIOS['embarque-comentarios-previos'].facturacion.embarques.find((e) => e.id === '887').comentario;
  assert.ok(largo.length > 50);
  // Embarque sin comentario que no se edita / comentario de más de 50 sin tocar: se puede confirmar.
  assert.equal(cambiosEmbarqueValidos(TI, '', false), true);
  assert.equal(cambiosEmbarqueValidos(TI, largo, false), true);
  // Comentario vacío (editado): ✔ deshabilitado; editado y de más de 50, tampoco.
  assert.equal(cambiosEmbarqueValidos(TI, '', true), false);
  assert.equal(cambiosEmbarqueValidos(TI, '   ', true), false);
  assert.equal(cambiosEmbarqueValidos(TI, largo, true), false);
  assert.equal(cambiosEmbarqueValidos(TI, 'Entregar por andén 4', true), true);
  // SDD paquetería · Opciones al cambiar la paquetería del embarque existente: la que ya tiene o una de las tres.
  assert.equal(cambiosEmbarqueValidos('PAQUETERÍAS', 'Entregar por andén 2', false), true);
  assert.equal(cambiosEmbarqueValidos('ESTAFETA', 'Entregar por andén 2', false), false);
  assert.equal(cambiosEmbarqueValidos('UBER', 'Entregar por andén 2', false, [TI, 'PAQUETERÍAS']), false, 'sin Uber en la sucursal');
});

test('Guardar los cambios del embarque al confirmar · Confirmar con cambios: el 880 guarda el comentario nuevo', () => {
  const s = facturacionReducer(fac('embarque-existente'), { type: 'ligarEmbarque', embarqueId: '880', comentario: 'Entregar por andén 4' });
  const e = s.embarques.find((x) => x.id === '880');
  assert.equal(e.comentario, 'Entregar por andén 4');
  assert.equal(e.paqueteria, TI);
  assert.equal(e.facturas, 2);
  assert.equal(s.pedidos[0].embarqueId, '880');
});

test('Guardar los cambios del embarque al confirmar · sin cambios el embarque queda como estaba', () => {
  const s = facturacionReducer(fac('embarque-comentarios-previos'), { type: 'ligarEmbarque', embarqueId: '886' });
  assert.equal(s.embarques.find((x) => x.id === '886').comentario, '');
});

test('Confirmar con cambios en la ronda: C, del mismo cliente, ve el 880 con el comentario guardado', () => {
  let s = facturacionReducer(fac('embarque-existente'), { type: 'ligarEmbarque', embarqueId: '880', comentario: 'Entregar por andén 4' });
  // B ya se embarcó en Exodus Sucursales: lo siguiente es C (1003).
  assert.deepEqual(sim('embarque-existente').embarcadosEnSucursales, { '1002': '870' });
  s = { ...s, pedidos: s.pedidos.map((p) => (p.id === '1002' ? { ...p, estado: 'externo' } : p)) };
  s = facturacionReducer(s, { type: 'facturar', timbrada: true });
  const c = pedidoEnCurso(s);
  assert.equal(c.id, '1003');
  assert.equal(embarquesCompatibles(s, c).find((e) => e.id === '880').comentario, 'Entregar por andén 4');
});

test('Paquetería · Embarque de transporte interno con la paquetería cambiada · Segundo pedido de la ronda al embarque cambiado', () => {
  let s = facturacionReducer(fac('embarque-existente'), { type: 'ligarEmbarque', embarqueId: '880', paqueteria: 'PAQUETERÍAS' });
  assert.equal(s.embarques.find((e) => e.id === '880').cambiadoEnHH, true);
  s = { ...s, pedidos: s.pedidos.map((p) => (p.id === '1002' ? { ...p, estado: 'externo' } : p)) };
  s = facturacionReducer(s, { type: 'facturar', timbrada: true });
  const c = pedidoEnCurso(s);
  assert.equal(c.id, '1003');
  const e880 = embarquesCompatibles(s, c).find((e) => e.id === '880');
  assert.ok(e880, 'el 880 se sigue ofreciendo aunque ya es de Paqueterías');
  assert.equal(e880.paqueteria, 'PAQUETERÍAS');
});

test('Guardar los cambios · Cambiar la paquetería del existente la guarda al confirmar', () => {
  const s = facturacionReducer(fac('embarque-existente'), { type: 'ligarEmbarque', embarqueId: '880', paqueteria: 'ESTAFETA' });
  const e = s.embarques.find((x) => x.id === '880');
  assert.equal(e.paqueteria, 'ESTAFETA');
  assert.equal(e.comentario, 'Entregar por andén 2');
});
