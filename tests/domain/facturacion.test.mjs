/**
 * Empaque de la ronda multipedido, tarea 35 (SDD 2026-11-30-empaque-ronda-multipedido de exodus-gtm-pwa, sobre
 * `2026-10-27-empacar-pedido` y `2026-10-27-empacar-traspaso`). Cada prueba nombra el requisito (y, si lo tiene, el
 * escenario) que comprueba, sobre las semillas del catálogo de la demo.
 *
 * Correr con: npm run test:domain
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  alAceptar,
  alGenerar,
  embarquesCompatibles,
  facturacionDesdeRevision,
  facturacionReducer,
  indicador,
  llegar,
  pedidoEnCurso,
  rondaNoEmpacable,
  siguientePaso,
  tareaTerminada,
  opcionesPaqueteria,
  paqueteriaInicial,
} from '../../src/domain/facturacion.ts';
import { revisionReducer } from '../../src/domain/revision.ts';
import { SIMULACION_INICIAL, empaqueEnHH, fallaConsultaServicios, serviciosEmbarque, situacionEmpaque } from '../../src/domain/simulacion.ts';
import { FACTURACION_BASE, PRECIOS, datosFactura } from '../../src/mocks/facturacion.ts';
import { ESCENARIOS } from '../../src/navigation/escenarios.ts';

const fac = (id) => ESCENARIOS[id].facturacion;
const sim = (id) => ({ ...SIMULACION_INICIAL, ...ESCENARIOS[id].simulacion });
const sit = (id) => situacionEmpaque(sim(id));
const ids = (s) => s.pedidos.map((p) => `${p.letra}·${p.id}`);
const avisos = (r) => r.avisos.map((a) => `${a.tipo} ${a.pedido.letra}`);
const facturar = (s) => facturacionReducer(s, { type: 'facturar', timbrada: true });
const embarcar = (s) => facturacionReducer(s, { type: 'crearEmbarque', paqueteria: 'PAQUETERIA INTERNA', comentario: 'Recibe almacén' });

test('Recorrido del empaque · Ronda de tres pedidos: A, B y C en su orden, "Pedido 1 de 3"', () => {
  const s = fac('facturacion');
  assert.deepEqual(ids(s), ['A·1001', 'B·1002', 'C·1003']);
  assert.equal(pedidoEnCurso(s).id, '1001');
  assert.deepEqual(indicador(s), { n: 1, total: 3 });
  // Total de A: 11×285.50 + 2×189 + 4×39.90 + 1×612
  assert.equal(pedidoEnCurso(s).total, 4290.1);
});

test('Recorrido · Pedido corporativo sacado en la revisión: no entra y C conserva su letra ("Pedido 2 de 2")', () => {
  const rev = revisionReducer(ESCENARIOS['revision-corporativo'].revision, { type: 'retirarPedido' });
  const cerrada = { ...rev, pedidos: rev.pedidos.map((p) => (p.estado === 'pendiente' ? { ...p, estado: 'revisado' } : p)) };
  let s = facturacionDesdeRevision(cerrada, PRECIOS, datosFactura(), FACTURACION_BASE);
  assert.deepEqual(ids(s), ['A·1001', 'C·1003']);
  s = embarcar(facturar(s));
  assert.deepEqual(indicador(s), { n: 2, total: 2 });
});

test('Recorrido · Ronda con un traspaso (G-510): 1011 con factura y después la petición 147796 sin factura', () => {
  let s = fac('facturacion-g510');
  assert.equal(s.rondaId, 'G-510');
  assert.deepEqual(s.pedidos.map((p) => `${p.letra}·${p.id}·${p.tipo}`), ['A·1011·cliente', 'B·147796·traspaso']);
  s = embarcar(facturar(s));
  const r = siguientePaso(s, sit('facturacion-g510'));
  assert.equal(r.abrir.id, '147796');
  assert.deepEqual(indicador(r.estado, '147796'), { n: 2, total: 2 });
  // La petición no se factura: genera su traspaso y crea su embarque con una de las tres opciones y comentario (SDD
  // paquetería · Captura del embarque nuevo del traspaso local).
  let t = facturacionReducer(r.estado, { type: 'facturar', timbrada: true });
  assert.equal(t.pedidos[1].factura, null);
  t = facturacionReducer(t, { type: 'generarTraspaso' });
  assert.equal(t.pedidos[1].traspaso, '52310');
  assert.deepEqual(embarquesCompatibles(t, t.pedidos[1]), [], 'el embarque de 1011 no lleva traspasos');
  t = facturacionReducer(t, { type: 'crearEmbarque', paqueteria: 'PAQUETERÍAS', comentario: 'Entregar en almacén' });
  assert.equal(t.embarques[1].paqueteria, 'PAQUETERÍAS');
  assert.equal(t.embarques[1].comentario, 'Entregar en almacén');
  assert.ok(tareaTerminada(t));
});

test('Recorrido · Petición de traspaso con letra anterior (G-520): primero la petición 147800, después 1021', () => {
  const s = fac('facturacion-g520');
  assert.deepEqual(s.pedidos.map((p) => `${p.letra}·${p.id}·${p.tipo}`), ['A·147800·traspaso', 'B·1021·cliente']);
  assert.equal(alAceptar(s, sit('facturacion-g520')).abrir.id, '147800');
});

test('Petición que no se puede empacar · al confirmar: su causa y se abre 1011 (A)', () => {
  const r = alAceptar(fac('facturacion-g510-peticion-cancelada'), sit('facturacion-g510-peticion-cancelada'));
  assert.deepEqual(r.avisos.map((a) => `${a.tipo} ${a.pedido.id}`), ['causa 147796']);
  assert.equal(r.abrir.id, '1011');
  assert.equal(r.estado.pedidos[1].estado, 'en-sucursales');
  assert.equal(rondaNoEmpacable(fac('facturacion-g510-peticion-cancelada'), sit('facturacion-g510-peticion-cancelada')), false);
});

test('Petición que no se puede empacar · al llegar a ella: la causa y no queda nada (tarea pendiente)', () => {
  const s = embarcar(fac('facturacion-g510-peticion-al-llegar'));
  const r = siguientePaso(s, sit('facturacion-g510-peticion-al-llegar'));
  assert.equal(r.abrir.id, '147796', 'el aviso de paso nombra a la petición');
  assert.deepEqual(llegar(r.abrir, sit('facturacion-g510-peticion-al-llegar')), { tipo: 'causa', causa: 'peticion' });
  const despues = facturacionReducer(r.estado, { type: 'mandarASucursales' });
  assert.equal(siguientePaso(despues, sit('facturacion-g510-peticion-al-llegar')).abrir, null);
  assert.equal(tareaTerminada(despues), false);
});

test('Pedido cancelado después de la revisión: "Pedido B cancelado" y C con "Pedido 2 de 2"', () => {
  const s = embarcar(fac('facturacion-cancelado'));
  const r = siguientePaso(s, sit('facturacion-cancelado'));
  assert.deepEqual(avisos(r), ['cancelado B']);
  assert.equal(r.abrir.id, '1003');
  assert.deepEqual(indicador(r.estado, '1003'), { n: 2, total: 2 });
});

test('Pedido de la ronda que no se puede empacar en la HH: "Tarea incompleta" genérico, también al retomar', () => {
  assert.equal(rondaNoEmpacable(fac('facturacion-no-empacable'), sit('facturacion-no-empacable')), true);
  assert.equal(rondaNoEmpacable(fac('facturacion-no-empacable-retomada'), sit('facturacion-no-empacable-retomada')), true);
  assert.equal(rondaNoEmpacable(fac('facturacion'), sit('facturacion')), false);
});

test('Pedido retenido · en medio: su aviso, no se factura y se abre C; al retomar liberado se abre con "Generar factura"', () => {
  const s = embarcar(fac('facturacion-retenido'));
  const r = siguientePaso(s, sit('facturacion-retenido'));
  assert.deepEqual(avisos(r), ['retenido B']);
  assert.equal(r.abrir.id, '1003');
  const liberado = alAceptar(fac('facturacion-retenido-liberado'), sit('facturacion-retenido-liberado'));
  assert.equal(liberado.abrir.id, '1002');
  assert.equal(liberado.abrir.factura, null);
});

test('Pedidos que no cuentan en la evaluación · Ronda con un pedido retenido al confirmar: se abre A', () => {
  const s = fac('facturacion-retenido-al-confirmar');
  assert.equal(rondaNoEmpacable(s, sit('facturacion-retenido-al-confirmar')), false);
  assert.equal(alAceptar(s, sit('facturacion-retenido-al-confirmar')).abrir.id, '1001');
});

test('Usuario sin permiso: al confirmar ve su mensaje (no "Tarea incompleta"); al retomar embarca lo facturado', () => {
  const r = alAceptar(fac('facturacion-sin-permiso-existencia'), sit('facturacion-sin-permiso-existencia'));
  assert.deepEqual(llegar(r.abrir, sit('facturacion-sin-permiso-existencia')), { tipo: 'sin-permiso' });
  const retomar = alAceptar(fac('facturacion-sin-permiso-retomar'), sit('facturacion-sin-permiso-retomar'));
  assert.equal(retomar.abrir.id, '1002');
  assert.deepEqual(llegar(retomar.abrir, sit('facturacion-sin-permiso-retomar')), { tipo: 'abrir' });
  const despues = embarcar(retomar.estado);
  const paso = siguientePaso(despues, sit('facturacion-sin-permiso-retomar'));
  assert.equal(paso.abrir.id, '1003');
  assert.deepEqual(llegar(paso.abrir, sit('facturacion-sin-permiso-retomar')), { tipo: 'sin-permiso' });
});

test('Deja de poderse facturar a mitad del recorrido: la causa, B queda para Exodus Sucursales y se abre C', () => {
  for (const id of ['facturacion-direccion-fiscal', 'facturacion-existencia-al-generar', 'facturacion-pue']) {
    const s = fac(id);
    assert.equal(pedidoEnCurso(s).id, '1002');
    assert.equal(alGenerar(pedidoEnCurso(s), sit(id)).tipo, 'causa');
    const despues = facturacionReducer(s, { type: 'mandarASucursales' });
    const r = siguientePaso(despues, sit(id));
    assert.equal(r.abrir.id, '1003');
    assert.deepEqual(indicador(r.estado, '1003'), { n: 2, total: 2 }, 'Indicador recalculado a mitad de la ronda');
  }
  const ultimo = facturacionReducer(fac('facturacion-causa-ultimo'), { type: 'mandarASucursales' });
  assert.equal(siguientePaso(ultimo, sit('facturacion-causa-ultimo')).abrir, null, 'en el último regresa a la asignación');
  assert.equal(tareaTerminada(ultimo), false);
});

test('Pedido terminado en Exodus Sucursales · antes de llegar a él: el paso salta a C sin aviso', () => {
  const s = embarcar(fac('facturacion-embarcado-durante'));
  const r = siguientePaso(s, sit('facturacion-embarcado-durante'));
  assert.deepEqual(r.avisos, []);
  assert.equal(r.abrir.id, '1003');
  assert.equal(r.estado.pedidos[1].estado, 'externo');
});

test('Pedido terminado en Exodus Sucursales · con la pantalla abierta: "Tarea finalizada"; al retomar, su aviso y C', () => {
  const s = fac('facturacion-embarcado-pantalla');
  assert.deepEqual(alGenerar(pedidoEnCurso(s), sit('facturacion-embarcado-pantalla')), { tipo: 'tarea-finalizada' });
  const r = alAceptar(s, sit('facturacion-embarcado-pantalla'));
  assert.deepEqual(avisos(r), ['externo B']);
  assert.equal(r.abrir.id, '1003');
});

test('Pedido ya empacado en Exodus Sucursales al aceptar · último pendiente: su aviso y no queda nada (tarea terminada)', () => {
  const r = alAceptar(fac('facturacion-ultimo-embarcado-sucursales'), sit('facturacion-ultimo-embarcado-sucursales'));
  assert.deepEqual(avisos(r), ['externo C']);
  assert.equal(r.abrir, null);
  assert.ok(tareaTerminada(r.estado));
});

test('Retomar el empaque · Salir con un pedido facturado sin embarque: B en "Continuar a embarque", "Pedido 2 de 3"', () => {
  const s = fac('facturacion-retomar');
  const r = alAceptar(s, sit('facturacion-retomar'));
  assert.equal(r.abrir.id, '1002');
  assert.equal(r.abrir.factura.folio, 'TENF-1251');
  assert.deepEqual(indicador(r.estado), { n: 2, total: 3 });
});

test('Retomar con un pedido mandado a Exodus Sucursales: facturado allá, ya facturable o sigue sin poder', () => {
  const facturado = alAceptar(fac('facturacion-mandado-facturado'), sit('facturacion-mandado-facturado'));
  assert.equal(facturado.abrir.id, '1002');
  assert.equal(facturado.abrir.factura.folio, 'TENF-1260');
  assert.deepEqual(indicador(facturado.estado), { n: 2, total: 3 });

  const facturable = alAceptar(fac('facturacion-mandado-facturable'), sit('facturacion-mandado-facturable'));
  assert.equal(facturable.abrir.id, '1002');
  assert.equal(facturable.abrir.factura, null);

  const sigue = alAceptar(fac('facturacion-mandado-sigue'), sit('facturacion-mandado-sigue'));
  assert.deepEqual(avisos(sigue), ['causa B']);
  assert.equal(sigue.abrir.id, '1003');
  assert.equal(rondaNoEmpacable(fac('facturacion-mandado-sigue'), sit('facturacion-mandado-sigue')), false, 'no cae en "Tarea incompleta"');
});

test('Cierre de la ronda con un pedido mandado a Exodus Sucursales: C cierra y la tarea sigue pendiente', () => {
  let s = fac('embarque-cierre-con-mandado');
  assert.equal(pedidoEnCurso(s).id, '1003');
  assert.deepEqual(embarquesCompatibles(s, pedidoEnCurso(s)).map((e) => e.id), ['881']);
  s = facturacionReducer(s, { type: 'ligarEmbarque', embarqueId: '881' });
  assert.equal(siguientePaso(s, sit('embarque-cierre-con-mandado')).abrir, null);
  assert.equal(tareaTerminada(s), false, 'sin "Factura y embarque finalizados"');
});

test('Facturar asigna el folio TENF y no avanza de pedido hasta embarcar; sin timbrar no se reintenta', () => {
  let s = facturar(fac('facturacion'));
  assert.deepEqual(pedidoEnCurso(s).factura, { folio: 'TENF-1250', estado: 'timbrada' });
  assert.equal(pedidoEnCurso(s).id, '1001');
  s = facturar(s);
  assert.equal(s.siguienteFolio, 1251, 'facturar dos veces no genera otro folio');
  const sinTimbrar = facturacionReducer(fac('facturacion'), { type: 'facturar', timbrada: false });
  assert.equal(pedidoEnCurso(sinTimbrar).factura.estado, 'sin-timbrar');
  const ligada = embarcar(sinTimbrar);
  assert.equal(ligada.pedidos[0].estado, 'embarcado', 'se embarca sin timbrar');
  assert.equal(ligada.pedidos[0].factura.estado, 'sin-timbrar', 'el timbrado queda pendiente en Exodus Sucursales');
});

test('Embarque compatible: mismo cliente, misma dirección y transporte interno', () => {
  assert.deepEqual(embarquesCompatibles(fac('embarque-nuevo'), pedidoEnCurso(fac('embarque-nuevo'))), []);
  const otra = fac('embarque-otra-direccion');
  assert.deepEqual(embarquesCompatibles(otra, pedidoEnCurso(otra)), [], 'el de otra dirección no se ofrece');
  const b = fac('embarque-previo-b');
  assert.equal(pedidoEnCurso(b).id, '1002');
  assert.deepEqual(embarquesCompatibles(b, pedidoEnCurso(b)).map((e) => e.id), ['870'], 'Pedido de otro cliente de la ronda: el 881 no');
  // SDD paquetería · Embarque compatible solo de transporte interno: ni el 888 (Paqueterías de otra ronda) ni el 889
  // (Estafeta de Exodus Sucursales), aunque sean del mismo cliente y dirección.
  const distinta = fac('embarque-paqueteria-distinta');
  assert.deepEqual(distinta.embarques.map((e) => e.id), ['888', '889']);
  assert.deepEqual(embarquesCompatibles(distinta, pedidoEnCurso(distinta)), []);
});

test('Paquetería · Embarque de la misma ronda: C ve el 881 de Paqueterías de A; un pedido de otro cliente no', () => {
  const s = fac('embarque-c-mismo-cliente');
  const a881 = s.embarques.find((e) => e.id === '881');
  assert.equal(a881.paqueteria, 'PAQUETERÍAS');
  assert.equal(a881.rondaId, s.rondaId);
  assert.deepEqual(embarquesCompatibles(s, pedidoEnCurso(s)).map((e) => e.id), ['881']);
  // El mismo embarque, si fuera de otra ronda, ya no se ofrece.
  const otra = { ...s, embarques: s.embarques.map((e) => (e.id === '881' ? { ...e, rondaId: 'G-480' } : e)) };
  assert.deepEqual(embarquesCompatibles(otra, pedidoEnCurso(otra)), []);
});

test('Paquetería · Opciones de paquetería según la sucursal', () => {
  assert.deepEqual(opcionesPaqueteria({ uber: true, bluego: true }), ['UBER', 'BLUEGO', 'PAQUETERÍAS']);
  assert.deepEqual(opcionesPaqueteria({ uber: true, bluego: false }), ['UBER', 'PAQUETERÍAS']);
  assert.deepEqual(opcionesPaqueteria({ uber: false, bluego: false }), ['PAQUETERÍAS']);
  assert.equal(paqueteriaInicial(['UBER', 'PAQUETERÍAS']), null, 'sin preselección');
  assert.equal(paqueteriaInicial(['PAQUETERÍAS']), 'PAQUETERÍAS', 'única opción ya elegida');
  assert.deepEqual(serviciosEmbarque({ ...SIMULACION_INICIAL, operaBlueGo: false }), { uber: true, bluego: false });
});

test('Paquetería · Uber y BlueGo por sucursal · Consulta fallida: no se toman como apagadas, aviso con "Reintentar"', () => {
  const s = { ...SIMULACION_INICIAL, consultaServiciosEmbarque: 'falla' };
  // Las opciones siguen siendo las de la sucursal; lo que falla es la consulta, una vez, y al reintentar responde.
  assert.deepEqual(serviciosEmbarque(s), { uber: true, bluego: true });
  assert.equal(fallaConsultaServicios(s), true, 'la primera vez falla: aviso con "Reintentar" y sin embarque');
  assert.equal(fallaConsultaServicios(s), false, 'al reintentar responde');
  assert.equal(fallaConsultaServicios(SIMULACION_INICIAL), false);
});

test('Paquetería · Embarque compatible solo de transporte interno · Embarque de Uber del mismo cliente', () => {
  const s = fac('embarque-uber-mismo-cliente');
  // El 891 es de Uber (transporte interno); el 888, de Paqueterías de otra ronda, no se ofrece.
  assert.deepEqual(embarquesCompatibles(s, pedidoEnCurso(s)).map((e) => e.id), ['891']);
  const bluego = { ...s, embarques: s.embarques.map((e) => (e.id === '891' ? { ...e, paqueteria: 'BLUEGO' } : e)) };
  assert.deepEqual(embarquesCompatibles(bluego, pedidoEnCurso(bluego)).map((e) => e.id), ['891'], 'BlueGo también');
});

test('Embarque de otro pedido de la ronda · C se agrega al 881 de A y la tarea termina', () => {
  let s = fac('embarque-c-mismo-cliente');
  const c = pedidoEnCurso(s);
  assert.equal(c.id, '1003');
  assert.deepEqual(indicador(s), { n: 3, total: 3 });
  assert.deepEqual(embarquesCompatibles(s, c).map((e) => e.id), ['881'], 'el de B (otro cliente) no se ofrece');
  s = facturacionReducer(s, { type: 'ligarEmbarque', embarqueId: '881' });
  assert.equal(s.embarques.find((e) => e.id === '881').facturas, 2);
  assert.equal(pedidoEnCurso(s), null);
  assert.ok(tareaTerminada(s));
});

test('Paso al siguiente pedido · Paso de A a B: crear el 881 liga A y lo siguiente es B', () => {
  const s = embarcar(fac('embarque-nuevo'));
  assert.equal(s.pedidos[0].embarqueId, '881');
  const r = siguientePaso(s, sit('embarque-nuevo'));
  assert.equal(r.abrir.id, '1002');
  assert.deepEqual(indicador(r.estado), { n: 2, total: 3 });
});

test('Banderas: las dos para la ronda; un pedido solo con la de facturación; sin consultar, último valor guardado', () => {
  assert.equal(empaqueEnHH(SIMULACION_INICIAL, 3), true);
  assert.equal(empaqueEnHH(sim('facturacion-sin-bandera'), 3), false, 'Solo la bandera de facturación de la ronda');
  assert.equal(empaqueEnHH(sim('facturacion-sin-bandera-ronda'), 3), false, 'Sin la bandera de facturación de la ronda');
  assert.equal(empaqueEnHH(sim('facturacion-pedido-solo'), fac('facturacion-pedido-solo').pedidos.length), true, 'Pedido solo sin la bandera de la ronda');
  assert.equal(empaqueEnHH(sim('facturacion-bandera-guardada'), 3), true);
  assert.equal(empaqueEnHH(sim('facturacion-bandera-nunca'), 3), false);
});
