/**
 * Semillas de la demo. `?escenario=<id>` siembra el store al arrancar: la ronda, la configuración simulada de
 * la sucursal y el servidor (`simulacion`) y la etapa. La pantalla va en el hash (`#/surtido`).
 * Mantiene el patrón del proyecto base: la semilla se lee una vez en main.tsx.
 *
 * Cada caso del catálogo (`catalogo.ts`) apunta a una de estas semillas; varias comparten la misma. Cada semilla
 * prepara, sobre la ronda de `src/mocks/ronda.ts`, el estado que describe el GIVEN de sus escenarios, con los
 * mismos números; `tests/domain/escenarios.test.mjs` lo comprueba.
 */
import { estadoInicial, type PartidaPedido, type Pedido, type RondaState } from '../domain/ronda';
import type { Semilla } from '../store/AppStore';
import { revisionDeDivision, revisionDesdeRonda, type PedidoRevision, type RevisionState } from '../domain/revision';
import { facturacionDesdeRevision, facturacionReducer, type Embarque, type FacturacionState, type PedidoFacturacion } from '../domain/facturacion';
import {
  EMBARQUE_880,
  EMBARQUE_885,
  EMBARQUE_COMENTARIO_LARGO,
  EMBARQUE_OTRA_DIRECCION,
  EMBARQUE_PREVIO_B,
  EMBARQUE_SIN_COMENTARIO,
  EMBARQUE_ESTAFETA,
  EMBARQUE_PAQUETERIAS_OTRA_RONDA,
  EMBARQUE_UBER,
  FACTURACION_BASE,
  FACTURACION_BASE_DIVISION,
  PRECIOS,
  SUCURSAL_12,
  datosFactura,
} from '../mocks/facturacion';
import { DIVISION } from '../mocks/ronda';

type Retoque = (p: PartidaPedido) => PartidaPedido;

/** Aplica un retoque a las partidas del pedido indicado por su índice en la ronda. */
function retocar(base: RondaState, cambios: Record<number, Retoque>): RondaState {
  const pedidos = base.ronda.pedidos.map((pedido, i) => {
    const fn = cambios[i];
    return fn ? { ...pedido, partidas: pedido.partidas.map(fn) } : pedido;
  });
  return { ...base, ronda: { ...base.ronda, pedidos } };
}

/** Quita códigos de los pedidos indicados, cuando el escenario habla de menos pedidos con ese código. */
function sinCodigos(base: RondaState, cambios: Record<number, string[]>): RondaState {
  const pedidos = base.ronda.pedidos.map((pedido, i) => {
    const fuera = cambios[i];
    return fuera ? { ...pedido, partidas: pedido.partidas.filter((x) => !fuera.includes(x.codigo)) } : pedido;
  });
  return { ...base, ronda: { ...base.ronda, pedidos } };
}

/** Cambia datos del pedido (p. ej. corporativo con orden de compra). */
function conPedido(base: RondaState, idx: number, cambios: Partial<Pedido>): RondaState {
  const pedidos = base.ronda.pedidos.map((p, i) => (i === idx ? { ...p, ...cambios } : p));
  return { ...base, ronda: { ...base.ronda, pedidos } };
}

/** Deja en la ronda solo los pedidos indicados (por índice), en ese orden y con su letra de origen. */
function soloPedidos(base: RondaState, idxs: number[]): RondaState {
  return { ...base, ronda: { ...base.ronda, pedidos: idxs.map((i) => base.ronda.pedidos[i]) } };
}


const completar: Retoque = (p) => ({ ...p, surtido: p.solicitado });
const surtir = (codigo: string, n: number): Retoque => (p) => (p.codigo === codigo ? { ...p, surtido: n } : p);
const negar = (codigo: string, motivo = 'Sin existencia'): Retoque => (p) =>
  p.codigo === codigo ? { ...p, surtido: 0, motivoNegacion: motivo } : p;
/** Completa todo salvo el código indicado, que queda con `n` piezas. */
const todoMenos = (codigo: string, n: number): Retoque => (p) => (p.codigo === codigo ? { ...p, surtido: n } : completar(p));
const sinPromocion: Retoque = (p) => ({ ...p, promocion: null });
/** Niega todas las partidas del pedido. */
const negarTodo: Retoque = (p) => ({ ...p, surtido: 0, motivoNegacion: 'Sin existencia' });
const y = (...fns: Retoque[]): Retoque => (p) => fns.reduce((acc, fn) => fn(acc), p);

/* ------------------------------------------------------------------ *
 * Rondas (A · 1001, B · 1002, C · 1003)
 * ------------------------------------------------------------------ */

const base = () => estadoInicial();

/** 1001 con 3 de 11 de 0486600 y lo demás en 0: hay avance y hay códigos en 0. */
const conAvance = () => retocar(base(), { 0: surtir('0486600', 3) });






/** Solo falta 1 pieza de 2010000 en 1003: el próximo surtido resuelve la ronda. */
const rondaAlFilo = () => retocar(base(), { 0: completar, 1: completar, 2: todoMenos('2010000', 0) });


/**
 * "Kit afinación" (0486600 + 2389475) completo en 1001; en 1002 se negó 2389475 con 0486600 en 5 de 5. Falta 1
 * pieza de 2010000 en 1003 para resolver la ronda.
 */
const promocionIncompleta = () =>
  retocar(base(), { 0: completar, 1: y(completar, negar('2389475')), 2: todoMenos('2010000', 0) });

/** Promoción incompleta en 1001 (2389475 negado) y 1003 con 2012000 parcial (1 de 2). */
const promocionYParciales = () =>
  retocar(base(), { 0: y(completar, negar('2389475')), 1: completar, 2: todoMenos('2012000', 1) });

/**
 * Corporativo 1002 incompleto (0486600 en 2 de 5, lo demás en 0), promoción incompleta en 1001 (2389475 negado),
 * 1394010 parcial en 1001 (2 de 4) y 2012000 parcial en 1003 (1 de 2): el cierre recorre los avisos en orden.
 */
const cierreEnOrden = () =>
  conPedido(
    retocar(base(), {
      0: y(completar, negar('2389475'), surtir('1394010', 2)),
      1: surtir('0486600', 2),
      2: todoMenos('2012000', 1),
    }),
    1,
    { corporativoOC: true },
  );

/**
 * "Parciales en varios pedidos": 0486600 con 3 de 11 en A y 5 de 5 en B, y 2389475 con 1 de 2 solo en C; lo
 * demás completo. Sin promociones en esta ronda, para que el único aviso sea el de parciales.
 */
const parcialesEnVarios = () =>
  retocar(
    sinCodigos(base(), { 0: ['2389475'], 1: ['2389475'], 2: ['0486600'] }),
    { 0: y(sinPromocion, todoMenos('0486600', 3)), 1: y(sinPromocion, completar), 2: todoMenos('2389475', 1) },
  );

/** 1001 con 1394010 parcial (2 de 4); lo demás completo y la promoción completa. */
const parcialEnA = () => retocar(base(), { 0: todoMenos('1394010', 2), 1: completar, 2: completar });

/** Un solo pedido (1001), opcionalmente retocado. */
const pedidoUnico = (fn?: Retoque) => soloPedidos(fn ? retocar(base(), { 0: fn }) : base(), [0]);





/** Los tres pedidos son corporativos con orden de compra e incompletos. */
const tresCorporativos = () => {
  let s = retocar(base(), { 0: surtir('0486600', 3), 1: surtir('0486600', 2), 2: surtir('0486600', 1) });
  for (const i of [0, 1, 2]) s = conPedido(s, i, { corporativoOC: true });
  return s;
};

/** 1002 y 1003 corporativos con orden de compra e incompletos; 1001 completo. */
const dosCorporativos = () =>
  conPedido(conPedido(retocar(base(), { 0: completar, 1: surtir('0486600', 2), 2: surtir('0486600', 1) }), 1, { corporativoOC: true }), 2, {
    corporativoOC: true,
  });

/** 1002 corporativo con orden de compra e incompleto (0486600 en 2 de 5); 1001 y 1003 completos. */
const corporativoIncompleto = () =>
  conPedido(retocar(base(), { 0: completar, 1: surtir('0486600', 2), 2: completar }), 1, { corporativoOC: true });

/**
 * "Kit afinación" en 1002 con 0486600 en 5 de 5 y 2389475 en 1 de 2, sin ningún código negado; 1001 y 1003 completos
 * (Promoción incompleta al finalizar la ronda · "Incompleta sin códigos negados").
 */
const promocionSinNegados = () => retocar(base(), { 0: completar, 1: todoMenos('2389475', 1), 2: completar });

/** "Kit afinación" incompleta en 1001 y en 1002 (2389475 negado en los dos); lo demás completo. */
const promocionEnAyB = () => retocar(base(), { 0: y(completar, negar('2389475')), 1: y(completar, negar('2389475')), 2: completar });

/** Solo la promoción de 1001 incompleta (2389475 negado); sin parciales, códigos en 0 ni corporativos. */
const soloPromocionEnA = () => retocar(base(), { 0: y(completar, negar('2389475')), 1: completar, 2: completar });

/**
 * Solo códigos en cero: 1002 tiene 2389475 en 0 sin negar y lo demás está completo. El "Kit afinación" de 1002 no
 * cuenta como incompleto porque no todos sus códigos se iniciaron (regla del V2).
 */
const soloCeros = () => retocar(base(), { 0: completar, 1: todoMenos('2389475', 0), 2: completar });

/** La ronda G-500 con 1001 completo y 1002 corporativo completo salvo 1 pieza de 1394010. */
const corporativoAlFilo = () =>
  conPedido(soloPedidos(retocar(base(), { 0: completar, 1: todoMenos('1394010', 1) }), [0, 1]), 1, { corporativoOC: true });





/* ------------------------------------------------------------------ *
 * Semillas
 * ------------------------------------------------------------------ */

const tareas = (s: Omit<Semilla, 'etapa'> = {}): Semilla => ({ etapa: 'tareas', ...s });
const surtido = (s: Omit<Semilla, 'etapa'> = {}): Semilla => ({ etapa: 'surtido', ...s });

/* ------------------------------------------------------------------ *
 * Revisión de la ronda, tarea 34 (SDD 2026-11-30-revision-multipedido-ronda)
 * ------------------------------------------------------------------ */

/** G-500 surtida completa: A · 1001, B · 1002 y C · 1003. */
const rondaSurtida = () => retocar(base(), { 0: completar, 1: completar, 2: completar });

/** La petición de traspaso de los ejemplos va a la sucursal 12. */
const PETICION = { traspaso: true, cliente: { id: '12', nombre: 'Sucursal 12' }, destino: SUCURSAL_12 };

/**
 * G-510 de la spec: el pedido de cliente 1011 (A, del 48213) y la petición de traspaso 147796 (B, destino sucursal 12),
 * los dos surtidos (con las partidas de A y B de la G-500).
 */
const rondaG510 = (): RondaState => {
  const s = rondaSurtida();
  const [a, b] = s.ronda.pedidos;
  return { ...s, ronda: { id: 'G-510', pedidos: [{ ...a, id: '1011' }, { ...b, id: '147796', ...PETICION }] } };
};

/** G-520 de la spec: la petición de traspaso 147800 (A) y el pedido 1021 (B) del 51077, los dos surtidos. */
const rondaG520 = (): RondaState => {
  const s = rondaSurtida();
  const [a, b] = s.ronda.pedidos;
  return { ...s, ronda: { id: 'G-520', pedidos: [{ ...a, id: '147800', ...PETICION }, { ...b, id: '1021' }] } };
};

type RetoqueRevision = (p: PedidoRevision) => PedidoRevision;

/** Revisión de una ronda surtida, con retoques por pedido (índice dentro de la revisión). */
function revisionDe(rs: RondaState, cambios: Record<number, RetoqueRevision> = {}): RevisionState {
  const r = revisionDesdeRonda(rs.ronda);
  return { ...r, pedidos: r.pedidos.map((p, i) => (cambios[i] ? cambios[i](p) : p)) };
}

/** Todo revisado salvo los códigos indicados, que quedan con esa cantidad revisada. */
const revisadoMenos = (faltan: Record<string, number> = {}): RetoqueRevision => (p) => ({
  ...p,
  partidas: p.partidas.map((x) => ({ ...x, revisado: x.codigo in faltan ? faltan[x.codigo] : x.surtido })),
});
/** Pedido ya revisado y finalizado. */
const finalizado: RetoqueRevision = (p) => ({ ...revisadoMenos()(p), estado: 'revisado' });
/** Solo esos códigos llevan revisión; lo demás en 0. */
const revisadoSolo = (hechos: Record<string, number>): RetoqueRevision => (p) => ({
  ...p,
  partidas: p.partidas.map((x) => ({ ...x, revisado: hechos[x.codigo] ?? 0 })),
});
/** Todas las piezas negadas en el gestor de discrepancias (falta finalizar). */
const todoNegado: RetoqueRevision = (p) => ({
  ...p,
  partidas: p.partidas.map((x) => ({ ...x, revisado: 0, negacion: { tipo: 'negado', motivo: 'Sin existencia' } })),
});

/** Semilla de revisión: la ronda surtida, su revisión cargada y las banderas de la revisión de la ronda activas. */
const revision = (rev: RevisionState, etapa: 'tareas' | 'revision', simulacion: Semilla['simulacion'] = {}, ronda = rondaSurtida()): Semilla => ({
  etapa,
  ronda,
  revision: rev,
  simulacion: { revisionMultipedidoEnHH: true, ...simulacion },
});

/** A solo le falta escanear 1365800 (1 pieza). */
const aCasi = () => revisionDe(rondaSurtida(), { 0: revisadoMenos({ '1365800': 0 }) });

const ESCENARIOS_REVISION: Record<string, Semilla> = {
  // C le falta 2010000 (misceláneo): al capturarlo, la ronda se completa y se finaliza.
  'revision-fin-surtido': surtido({ ronda: rondaAlFilo(), simulacion: { revisionMultipedidoEnHH: true } }),
  'revision-tareas': revision(revisionDe(rondaSurtida()), 'tareas'),
  revision: revision(revisionDe(rondaSurtida()), 'revision'),
  'revision-a-casi': revision(aCasi(), 'revision'),
  // A y B ya revisados; a C le falta 2010000 (simplificada).
  'revision-c-ultimo': revision(revisionDe(rondaSurtida(), { 0: finalizado, 1: finalizado, 2: revisadoMenos({ '2010000': 0 }) }), 'revision'),
  // A ya revisado; B lleva 2 de 5 de 0486600.
  'revision-retomar': revision(revisionDe(rondaSurtida(), { 0: finalizado, 1: revisadoSolo({ '0486600': 2 }) }), 'revision'),
  // A ya revisado y el usuario salió en el aviso "Pedido A revisado".
  'revision-salir-aviso': revision(revisionDe(rondaSurtida(), { 0: finalizado }), 'tareas'),
  // B se retiró durante el surtido.
  'revision-sin-b': revision(revisionDe(soloPedidos(rondaSurtida(), [0, 2])), 'tareas', {}, soloPedidos(rondaSurtida(), [0, 2])),
  // B se negó completo en el surtido.
  'revision-b-negado': revision(
    revisionDe(retocar(rondaSurtida(), { 1: negarTodo })),
    'tareas',
    {},
    retocar(rondaSurtida(), { 1: negarTodo }),
  ),
  // A sin promoción, con 0486600 en 8 de 11 y 1365800 en 0.
  'revision-discrepancias': revision(
    revisionDe(retocar(rondaSurtida(), { 0: sinPromocion }), { 0: revisadoMenos({ '0486600': 8, '1365800': 0 }) }),
    'revision',
  ),
  // SDD revisión · Corregir un producto en la revisión de la ronda: en A, 1394010 (simplificada) con 4 confirmadas de 4.
  'revision-simplificada-confirmada': revision(revisionDe(rondaSurtida(), { 0: revisadoSolo({ '1394010': 4 }) }), 'revision'),
  // El Kit afinación de A (0486600 + 2389475) con 0486600 en 5 de 11.
  'revision-promocion': revision(revisionDe(rondaSurtida(), { 0: revisadoMenos({ '0486600': 5 }) }), 'revision'),
  // B corporativo con orden de compra, con 2 de 5 de 0486600 revisadas; A ya revisado.
  'revision-corporativo': revision(
    revisionDe(conPedido(rondaSurtida(), 1, { corporativoOC: true }), { 0: finalizado, 1: revisadoSolo({ '0486600': 2 }) }),
    'revision',
  ),
  // C corporativo con 1 de 3 de 0486600 revisada; A y B ya revisados.
  'revision-corporativo-ultimo': revision(
    revisionDe(conPedido(rondaSurtida(), 2, { corporativoOC: true }), { 0: finalizado, 1: finalizado, 2: revisadoSolo({ '0486600': 1 }) }),
    'revision',
  ),
  'revision-falla-red': revision(aCasi(), 'revision', { fallaFinalizarRevision: '1001' }),
  'revision-error-servidor': revision(aCasi(), 'revision', { errorServidorRevision: '1001' }),
  'revision-falla-abrir': revision(aCasi(), 'revision', { fallaAbrirSiguienteRevision: '1002' }),
  // Banderas de la revisión de la ronda.
  'revision-sin-bandera': revision(revisionDe(rondaSurtida()), 'tareas', { revisionMultipedidoEnHH: false }),
  'revision-solo-multipedido': revision(revisionDe(rondaSurtida()), 'tareas', { revisionIndependienteEnHH: false }),
  'revision-bandera-guardada': revision(revisionDe(rondaSurtida()), 'tareas', { consultaBanderaRevisionRonda: 'falla-con-guardado' }),
  'revision-bandera-nunca': revision(revisionDe(rondaSurtida()), 'tareas', { consultaBanderaRevisionRonda: 'falla-sin-guardado' }),
  'revision-no-surtida': revision(revisionDe(rondaSurtida()), 'tareas', { revisionNoSurtida: true }),
  // Pedidos cancelados después del surtido.
  'revision-cancelado-mitad': revision(aCasi(), 'revision', { canceladosRevision: ['1002'] }),
  'revision-cancelado-ultimo': revision(revisionDe(rondaSurtida(), { 0: finalizado, 1: revisadoMenos({ '0486600': 4 }) }), 'revision', {
    canceladosRevision: ['1003'],
  }),
  'revision-cancelado-al-abrir': revision(revisionDe(rondaSurtida()), 'tareas', { canceladosRevision: ['1001'] }),
  'revision-cancelado-al-retomar': revision(revisionDe(rondaSurtida(), { 0: finalizado, 1: finalizado }), 'tareas', { canceladosRevision: ['1003'] }),
  // Todas las piezas negadas en la revisión (sin promoción, para que no la bloquee).
  'revision-negado-a': revision(revisionDe(retocar(rondaSurtida(), { 0: sinPromocion }), { 0: todoNegado }), 'revision'),
  'revision-negado-c': revision(revisionDe(retocar(rondaSurtida(), { 2: sinPromocion }), { 0: finalizado, 1: finalizado, 2: todoNegado }), 'revision'),
  // Pedidos finalizados en Exodus Sucursales.
  'revision-finalizado-sucursales': revision(aCasi(), 'revision', { revisionFinalizadaEnSucursales: ['1001'] }),
  'revision-todo-sucursales': revision(aCasi(), 'revision', { revisionFinalizadaEnSucursales: ['1001', '1002', '1003'] }),
  // G-510: el pedido 1011 (A) casi revisado y la petición de traspaso 147796 (B).
  'revision-g510': revision(revisionDe(rondaG510(), { 0: revisadoMenos({ '1365800': 0 }) }), 'revision', {}, rondaG510()),
};

/* ------------------------------------------------------------------ *
 * Empaque de la ronda, tarea 35 (SDD 2026-11-30-empaque-ronda-multipedido)
 * ------------------------------------------------------------------ */

/** Revisión de la G-500 cerrada: A, B y C revisados completos. */
const revisionCerrada = () => revisionDe(rondaSurtida(), { 0: finalizado, 1: finalizado, 2: finalizado });
const revisionCerradaG510 = () => revisionDe(rondaG510(), { 0: finalizado, 1: finalizado });
const revisionCerradaG520 = () => revisionDe(rondaG520(), { 0: finalizado, 1: finalizado });

/** Tarea 35 recién cargada de una revisión cerrada (con embarques previos de la sucursal y entregas distintas, opcionales). */
function facturacionDeRev(rev: RevisionState, embarques: Embarque[] = [], entregas: Record<string, string> = {}): FacturacionState {
  return facturacionDesdeRevision(rev, PRECIOS, datosFactura(entregas), { ...FACTURACION_BASE, embarques });
}
const facturacionDe = (embarques: Embarque[] = [], entregas: Record<string, string> = {}) => facturacionDeRev(revisionCerrada(), embarques, entregas);

const facturar = (s: FacturacionState, timbrada = true) => facturacionReducer(s, { type: 'facturar', timbrada });
// SDD paquetería: la HH ya no crea embarques de transporte interno; los nuevos son de una de las tres opciones.
const embarcar = (s: FacturacionState, paqueteria = 'PAQUETERÍAS', comentario = 'Entregar en almacén de recepción') =>
  facturacionReducer(s, { type: 'crearEmbarque', paqueteria, comentario });
/** El pedido en curso, facturado y en un embarque nuevo. */
const facturadoYEmbarcado = (s: FacturacionState, paqueteria?: string) => embarcar(facturar(s), paqueteria);
/** A facturado y embarcado (881), B facturado y embarcado (882): queda C. */
const AyBEmbarcados = (s: FacturacionState) => embarcar(facturar(embarcar(facturar(s))), 'UBER', 'Recibe compras');
/** El pedido en curso se dejó para Exodus Sucursales a mitad del recorrido. */
const mandado = (s: FacturacionState) => facturacionReducer(s, { type: 'mandarASucursales' });
/** Cambia el estado de un pedido del empaque. */
const conEstado = (s: FacturacionState, id: string, estado: PedidoFacturacion['estado']): FacturacionState => ({
  ...s,
  pedidos: s.pedidos.map((p) => (p.id === id ? { ...p, estado } : p)),
});

/** Semilla de la tarea 35: la ronda surtida, la revisión cerrada y las banderas de revisión y facturación activas. */
const fac = (
  st: FacturacionState,
  etapa: 'tareas' | 'facturacion',
  simulacion: Semilla['simulacion'] = {},
  ronda = rondaSurtida(),
  rev = revisionCerrada(),
): Semilla => ({
  etapa,
  ronda,
  revision: rev,
  facturacion: st,
  simulacion: { revisionMultipedidoEnHH: true, facturacionEnHH: true, ...simulacion },
});
const facG510 = (st: FacturacionState, etapa: 'tareas' | 'facturacion', simulacion: Semilla['simulacion'] = {}) =>
  fac(st, etapa, simulacion, rondaG510(), revisionCerradaG510());

/** Una tarea 35 de un solo pedido (1001), sin ronda. */
const revisionPedidoSolo = () => revisionDe(soloPedidos(rondaSurtida(), [0]), { 0: finalizado });

const ESCENARIOS_FACTURACION: Record<string, Semilla> = {
  // A y B revisados; a C le falta 2010000. Al cerrar C queda cargada la tarea 35 de la G-500.
  'facturacion-desde-revision': revision(
    revisionDe(rondaSurtida(), { 0: finalizado, 1: finalizado, 2: revisadoMenos({ '2010000': 0 }) }),
    'revision',
    { facturacionEnHH: true },
  ),
  // B es una petición de traspaso: se revisa como un pedido más y entra a la tarea 35 en el orden de su letra.
  'facturacion-con-traspaso': revision(
    revisionDe(conPedido(rondaSurtida(), 1, { id: '147796', ...PETICION }), { 0: finalizado, 1: finalizado, 2: revisadoMenos({ '2010000': 0 }) }),
    'revision',
    {},
    conPedido(rondaSurtida(), 1, { id: '147796', ...PETICION }),
  ),
  // Recorrido completo desde el fin del surtido: surtido → revisión → facturación y embarque.
  'flujo-completo': surtido({ ronda: rondaAlFilo(), simulacion: { revisionMultipedidoEnHH: true, facturacionEnHH: true } }),
  'facturacion-tareas': fac(facturacionDe(), 'tareas'),
  facturacion: fac(facturacionDe(), 'facturacion'),
  'facturacion-error': fac(facturacionDe(), 'facturacion', { fallaGenerarFactura: '1001' }),
  'facturacion-sin-timbrar': fac(facturacionDe(), 'facturacion', { facturaSinTimbrar: ['1001'] }),
  'facturacion-impresora-no-configurada': fac(facturar(facturacionDe()), 'facturacion', { impresora: 'no-configurada' }),
  'facturacion-impresora-sin-conexion': fac(facturar(facturacionDe()), 'facturacion', { impresora: 'sin-conexion' }),
  // A facturada, sin embarques activos → "Nuevo embarque".
  'embarque-nuevo': fac(facturar(facturacionDe()), 'facturacion'),
  // 48213 tiene un embarque activo en OTRA dirección: no es compatible con A → "Nuevo embarque".
  'embarque-otra-direccion': fac(facturar(facturacionDe([EMBARQUE_OTRA_DIRECCION])), 'facturacion'),
  // A en el 881; B facturado y 51077 con el embarque 870 activo en su dirección → solo se ofrece el 870.
  'embarque-previo-b': fac(facturar(facturadoYEmbarcado(facturacionDe([EMBARQUE_PREVIO_B]))), 'facturacion'),
  // A (881) y B (882) embarcados; C (mismo cliente y dirección que A) facturada: se agrega al 881 y cierra.
  'embarque-c-mismo-cliente': fac(facturar(AyBEmbarcados(facturacionDe())), 'facturacion'),
  // SDD paquetería: 48213 tiene el 888 (Paqueterías, de otra ronda) y el 889 (Estafeta, de Exodus Sucursales) en la
  // misma dirección; A facturada: ninguno se ofrece y sale "Nuevo embarque".
  'embarque-paqueteria-distinta': fac(facturar(facturacionDe([EMBARQUE_PAQUETERIAS_OTRA_RONDA, EMBARQUE_ESTAFETA])), 'facturacion'),
  // SDD paquetería: 48213 tiene el 891 (Uber, creado en la HH para otro pedido) y el 888 (Paqueterías, de otra ronda) en
  // la misma dirección; A facturada: solo se ofrece el 891, porque Uber es transporte interno.
  'embarque-uber-mismo-cliente': fac(facturar(facturacionDe([EMBARQUE_PAQUETERIAS_OTRA_RONDA, EMBARQUE_UBER])), 'facturacion'),
  // La liga de A al embarque falla la primera vez.
  'embarque-falla-ligar': fac(facturar(facturacionDe()), 'facturacion', { fallaLigarEmbarque: '1001' }),
  // A embarcado y B facturado sin embarque: al retomar desde Tareas se abre B en "Continuar a embarque".
  'facturacion-retomar': fac(facturar(facturadoYEmbarcado(facturacionDe())), 'tareas'),
  // A embarcado y B abierto sin factura (para "Cancelar" y volver a aceptar).
  'facturacion-b-abierto': fac(facturadoYEmbarcado(facturacionDe()), 'facturacion'),
  // A ligado al 881 y el usuario salió en el aviso de paso.
  'facturacion-salir-aviso': fac(facturadoYEmbarcado(facturacionDe()), 'tareas'),
  // Banderas.
  'facturacion-sin-bandera': fac(facturacionDe(), 'tareas', { facturacionEnHH: false }),
  'facturacion-sin-bandera-ronda': fac(facturacionDe(), 'tareas', { facturacionRondaEnHH: false }),
  'facturacion-bandera-guardada': fac(facturacionDe(), 'tareas', { consultaBanderaFacturacionRonda: 'falla-con-guardado' }),
  'facturacion-bandera-nunca': fac(facturacionDe(), 'tareas', { consultaBanderaFacturacionRonda: 'falla-sin-guardado' }),
  'facturacion-pedido-solo': fac(facturacionDeRev(revisionPedidoSolo()), 'tareas', { facturacionRondaEnHH: false }, soloPedidos(rondaSurtida(), [0]), revisionPedidoSolo()),
  'facturacion-concluida-en-otro': fac(facturacionDe(), 'tareas', { facturacionConcluidaEnOtro: true }),
  // Petición de traspaso en la ronda (G-510 y G-520).
  'facturacion-g510': facG510(facturacionDeRev(revisionCerradaG510()), 'tareas'),
  'facturacion-g520': fac(facturacionDeRev(revisionCerradaG520()), 'tareas', {}, rondaG520(), revisionCerradaG520()),
  'facturacion-g510-peticion-cancelada': facG510(facturacionDeRev(revisionCerradaG510()), 'tareas', { peticionesNoEmpacables: ['147796'] }),
  'facturacion-g510-peticion-al-llegar': facG510(facturar(facturacionDeRev(revisionCerradaG510())), 'facturacion', { peticionesNoEmpacables: ['147796'] }),
  // Pedido cancelado o retenido.
  'facturacion-cancelado': fac(facturar(facturacionDe()), 'facturacion', { canceladosEmpaque: ['1002'] }),
  'facturacion-retenido': fac(facturar(facturacionDe()), 'facturacion', { retenidosEmpaque: ['1002'] }),
  'facturacion-retenido-al-confirmar': fac(facturacionDe(), 'tareas', { retenidosEmpaque: ['1002'] }),
  'facturacion-retenido-liberado': fac(facturadoYEmbarcado(conEstado(facturadoYEmbarcado(facturacionDe()), '1002', 'retenido')), 'tareas'),
  // Pedido que no se puede facturar al confirmar ("Tarea incompleta" genérico).
  'facturacion-no-empacable': fac(facturacionDe(), 'tareas', { causaAlConfirmar: { '1002': 'existencia' } }),
  'facturacion-no-empacable-retomada': fac(facturadoYEmbarcado(facturacionDe()), 'tareas', { causaAlConfirmar: { '1002': 'existencia' } }),
  // Permiso de facturar.
  'facturacion-sin-permiso': fac(facturacionDe(), 'tareas', { sinPermisoFacturar: true }),
  'facturacion-sin-permiso-existencia': fac(facturacionDe(), 'tareas', { sinPermisoFacturar: true, causaAlConfirmar: { '1002': 'existencia' } }),
  'facturacion-sin-permiso-retomar': fac(facturar(facturadoYEmbarcado(facturacionDe())), 'tareas', { sinPermisoFacturar: true }),
  'facturacion-permiso-retirado': fac(facturadoYEmbarcado(facturacionDe()), 'facturacion', { permisoRetiradoEn: '1002' }),
  // Causa que aparece al generar, a mitad del recorrido.
  'facturacion-direccion-fiscal': fac(facturadoYEmbarcado(facturacionDe()), 'facturacion', { causaAlGenerar: { '1002': 'direccion-fiscal' } }),
  'facturacion-existencia-al-generar': fac(facturadoYEmbarcado(facturacionDe()), 'facturacion', { causaAlGenerar: { '1002': 'existencia' } }),
  'facturacion-pue': fac(facturadoYEmbarcado(facturacionDe()), 'facturacion', { causaAlGenerar: { '1002': 'pue-por-definir' } }),
  'facturacion-causa-ultimo': fac(AyBEmbarcados(facturacionDe()), 'facturacion', { causaAlGenerar: { '1003': 'existencia' } }),
  // Pedidos embarcados en Exodus Sucursales.
  'facturacion-embarcado-durante': fac(facturar(facturacionDe()), 'facturacion', { embarcadosEnSucursales: { '1002': '880' } }),
  'facturacion-embarcado-pantalla': fac(facturadoYEmbarcado(facturacionDe()), 'facturacion', { embarcadosEnSucursales: { '1002': '880' } }),
  'facturacion-embarcado-pausa': fac(facturadoYEmbarcado(facturacionDe()), 'tareas', { embarcadosEnSucursales: { '1002': '880' } }),
  'facturacion-ultimo-embarcado-sucursales': fac(AyBEmbarcados(facturacionDe()), 'tareas', { embarcadosEnSucursales: { '1003': '880' } }),
  // Retomar con B dejado para Exodus Sucursales a mitad del recorrido.
  'facturacion-mandado-facturado': fac(mandado(facturadoYEmbarcado(facturacionDe())), 'tareas', { facturadosEnSucursales: { '1002': 'TENF-1260' } }),
  'facturacion-mandado-facturable': fac(mandado(facturadoYEmbarcado(facturacionDe())), 'tareas'),
  'facturacion-mandado-sigue': fac(mandado(facturadoYEmbarcado(facturacionDe())), 'tareas', { causaAlGenerar: { '1002': 'existencia' } }),
  // A en el 881, B dejado para Exodus Sucursales y C facturada: C cierra sin "Factura y embarque finalizados".
  'embarque-cierre-con-mandado': fac(facturar(mandado(facturadoYEmbarcado(facturacionDe()))), 'facturacion'),
};

/* ------------------------------------------------------------------ *
 * Ajustes de impresión y embarque existente (SDD 2026-12-02-ajustes-impresion-embarque-hh)
 * ------------------------------------------------------------------ */

/** Embarques 885 y 880 del cliente 48213 sembrados en ese orden: la HH los lista del más viejo al más nuevo. */
const CON_880_Y_885 = [EMBARQUE_885, EMBARQUE_880];

const ESCENARIOS_AJUSTES: Record<string, Semilla> = {
  // SDD 2026-12-10-paqueteria-tres-opciones-embarque-hh: A facturada y la sucursal opera según cada semilla.
  'paqueteria-tres-opciones': fac(facturar(facturacionDe()), 'facturacion'),
  'paqueteria-solo-uber': fac(facturar(facturacionDe()), 'facturacion', { operaBlueGo: false }),
  'paqueteria-sin-uber-bluego': fac(facturar(facturacionDe()), 'facturacion', { operaUber: false, operaBlueGo: false }),
  'paqueteria-consulta-falla': fac(facturar(facturacionDe()), 'facturacion', { consultaServiciosEmbarque: 'falla' }),
  // G-510: A (1011) ya embarcado; sigue la petición de traspaso 147796 a la sucursal 12, sin embarques compatibles.
  'paqueteria-traspaso': facG510(facturadoYEmbarcado(facturacionDeRev(revisionCerradaG510())), 'facturacion'),
  // Impresión de la factura según la configuración de la sucursal.
  'impresion-apagada': fac(facturacionDe(), 'facturacion', { impresionFactura: 'apagada' }),
  'impresion-apagada-sin-timbrar': fac(facturacionDe(), 'facturacion', { impresionFactura: 'apagada', facturaSinTimbrar: ['1001'] }),
  'impresion-apagada-retomar': fac(facturar(facturacionDe()), 'tareas', { impresionFactura: 'apagada' }),
  'impresion-apagada-sin-impresora': fac(facturacionDe(), 'facturacion', { impresionFactura: 'apagada', impresora: 'no-configurada' }),
  'impresion-sin-consultar': fac(facturacionDe(), 'facturacion', { impresionFactura: 'falla-consulta' }),
  'impresion-sin-alta': fac(facturacionDe(), 'facturacion', { impresionFactura: 'sin-alta' }),
  // A facturada; 48213 tiene los embarques compatibles 880 (más viejo) y 885. B ya se embarcó en Exodus Sucursales,
  // así que después de A sigue C, del mismo cliente: ahí se ve lo que quedó guardado en el embarque.
  'embarque-existente': fac(facturar(facturacionDe(CON_880_Y_885)), 'facturacion', { embarcadosEnSucursales: { '1002': '870' } }),
  'embarque-existente-falla': fac(facturar(facturacionDe(CON_880_Y_885)), 'facturacion', { fallaLigarEmbarque: '1001' }),
  // Embarques creados en Exodus Sucursales: el 886 sin comentario y el 887 con más de 50 caracteres.
  'embarque-comentarios-previos': fac(facturar(facturacionDe([EMBARQUE_SIN_COMENTARIO, EMBARQUE_COMENTARIO_LARGO])), 'facturacion'),
};

/* ------------------------------------------------------------------ *
 * Pedido dividido, tareas 34 y 35 (SDD 2026-12-02-division-factura-hh)
 * ------------------------------------------------------------------ */

/** La división 2001, 2002 y 2003 del cliente 48213, surtida completa. */
const divisionSurtida = (): RondaState => retocar(estadoInicial(DIVISION), { 0: completar, 1: completar, 2: completar });

/** Su revisión, con retoque opcional de lo revisado por pedido (índice). */
const revisionDivision = (cambios: Record<number, RetoqueRevision> = {}): RevisionState => {
  const r = revisionDeDivision(divisionSurtida().ronda);
  return { ...r, pedidos: r.pedidos.map((p, i) => (cambios[i] ? cambios[i](p) : p)) };
};

/** Banderas de la división encendidas; las de la ronda multipedido no cuentan para el pedido dividido. */
const SIM_DIVISION: Semilla['simulacion'] = {
  origenRonda: 'factura-dividida',
  divisionFacturaEnHH: true,
  revisionIndependienteEnHH: true,
  facturacionEnHH: true,
};

const revDivision = (rev: RevisionState, etapa: 'tareas' | 'revision', simulacion: Semilla['simulacion'] = {}): Semilla => ({
  etapa,
  ronda: divisionSurtida(),
  revision: rev,
  simulacion: { ...SIM_DIVISION, ...simulacion },
});

/** Todo revisado salvo 5503115 (misceláneo de 2002): al capturarlo se ofrece finalizar. */
const divisionCasi = () => revisionDivision({ 0: revisadoMenos(), 1: revisadoMenos({ '5503115': 0 }), 2: revisadoMenos() });
/** La revisión de la división terminada en la HH. */
const divisionRevisada = () => revisionDivision({ 0: finalizado, 1: finalizado, 2: finalizado });

/** Tarea 35 de la división recién cargada (folios TENF-1301… y embarque 890). */
const facturacionDivision = (embarques: Embarque[] = []): FacturacionState =>
  facturacionDesdeRevision(divisionRevisada(), PRECIOS, datosFactura(), { ...FACTURACION_BASE_DIVISION, embarques });
/** Las tres facturas de la división generadas. */
const divisionFacturada = (embarques: Embarque[] = []): FacturacionState => {
  let s = facturacionDivision(embarques);
  for (const p of s.pedidos) s = facturacionReducer(s, { type: 'facturarPedido', pedidoId: p.id, timbrada: true });
  return s;
};

const facDivision = (st: FacturacionState, etapa: 'tareas' | 'facturacion', simulacion: Semilla['simulacion'] = {}): Semilla => ({
  etapa,
  ronda: divisionSurtida(),
  revision: divisionRevisada(),
  facturacion: st,
  simulacion: { ...SIM_DIVISION, ...simulacion },
});

const ESCENARIOS_DIVISION: Record<string, Semilla> = {
  // Revisión (34).
  'division-revision-tareas': revDivision(revisionDivision(), 'tareas'),
  'division-revision': revDivision(revisionDivision(), 'revision'),
  'division-revision-casi': revDivision(divisionCasi(), 'revision'),
  'division-revision-sin-red': revDivision(divisionCasi(), 'revision', { fallaFinalizarRevision: DIVISION.id }),
  'division-revision-no-surtida': revDivision(revisionDivision(), 'tareas', { revisionNoSurtida: true }),
  // Banderas de la sucursal.
  'division-sin-bandera': revDivision(revisionDivision(), 'tareas', { divisionFacturaEnHH: false }),
  'division-solo-bandera': revDivision(revisionDivision(), 'tareas', { revisionIndependienteEnHH: false }),
  'division-banderas-ronda': revDivision(revisionDivision(), 'tareas', {
    divisionFacturaEnHH: false,
    revisionMultipedidoEnHH: true,
    facturacionRondaEnHH: true,
  }),
  'division-bandera-guardada': revDivision(revisionDivision(), 'tareas', { consultaBanderaDivision: 'falla-con-guardado' }),
  'division-bandera-nunca': revDivision(revisionDivision(), 'tareas', { consultaBanderaDivision: 'falla-sin-guardado' }),
  // Un pedido solo (1001) con la revisión independiente y sin la bandera de división: se revisa como hoy.
  'division-pedido-solo': revision(revisionDe(soloPedidos(rondaSurtida(), [0])), 'tareas', { divisionFacturaEnHH: false }, soloPedidos(rondaSurtida(), [0])),
  // Facturación y embarque (35).
  'division-facturacion-tareas': facDivision(facturacionDivision(), 'tareas'),
  'division-facturacion': facDivision(facturacionDivision(), 'facturacion'),
  'division-falla-tercera': facDivision(facturacionDivision(), 'facturacion', { fallaGenerarFactura: '2003' }),
  'division-sin-timbrar': facDivision(facturacionDivision(), 'facturacion', { facturaSinTimbrar: ['2002'] }),
  'division-no-facturable': facDivision(facturacionDivision(), 'tareas', { causaAlConfirmar: { '2002': 'existencia' } }),
  'division-sin-facturacion': facDivision(facturacionDivision(), 'tareas', { facturacionEnHH: false }),
  'division-retomar': facDivision(divisionFacturada(), 'tareas'),
  'division-embarque-nuevo': facDivision(divisionFacturada(), 'facturacion'),
  'division-embarque-existente': facDivision(divisionFacturada(CON_880_Y_885), 'facturacion'),
  'division-falla-ligar': facDivision(divisionFacturada(), 'facturacion', { fallaLigarEmbarque: '2001' }),
  'division-impresion-apagada': facDivision(facturacionDivision(), 'facturacion', { impresionFactura: 'apagada' }),
};

export const ESCENARIOS: Record<string, Semilla> = {
  ...ESCENARIOS_REVISION,
  ...ESCENARIOS_FACTURACION,
  ...ESCENARIOS_AJUSTES,
  ...ESCENARIOS_DIVISION,
  /* ---- Toma de tarea y Detalle de la ronda ---- */
  tareas: tareas(),
  // "dos pedidos, 101 y 102": la spec usa otros folios en este escenario.
  // Ronda multipedido V2 en la asignación: quién armó la ronda y la falla de la bandera de listado.
  // Falla al cargar la ronda.

  /* ---- Apertura del listado ---- */

  /* ---- Escaneo y lista ---- */
  'con-avance': surtido({ ronda: conAvance(), ultimoEscaneo: { codigo: '0486600', pedidoId: '1001' } }),

  /* ---- Negar ---- */
  // 0486600 en 1001 (3 de 11), 1002 y 1003; el registro de la negación de 1002 falla.

  /* ---- Corrección (escalera) ---- */

  /* ---- Promoción ---- */
  promocion: surtido({ ronda: promocionIncompleta() }),
  'promocion-sin-negados': surtido({ ronda: promocionSinNegados() }),
  'falla-eliminar-promocion': surtido({ ronda: promocionEnAyB(), simulacion: { fallaEliminarPromocion: '1002' } }),
  'solo-promocion': surtido({ ronda: soloPromocionEnA() }),
  'solo-ceros': surtido({ ronda: soloCeros() }),

  /* ---- Finalizar, sacar el corporativo, salir ---- */
  'cierra-ronda': surtido({ ronda: rondaAlFilo() }),
  'concluida-por-otro': surtido({ ronda: rondaAlFilo(), simulacion: { concluidaPorOtro: true } }),
  'concluida-a-mitad': surtido({ ronda: rondaAlFilo(), simulacion: { concluidaAntesDe: '1002' } }),
  'pedido-unico-al-filo': surtido({ ronda: pedidoUnico(todoMenos('1394010', 3)) }),
  'corporativo-incompleto': surtido({ ronda: corporativoIncompleto() }),
  'falla-retiro': surtido({ ronda: corporativoIncompleto(), simulacion: { fallaRetiro: 'retiro' } }),
  'falla-registro-retiro': surtido({ ronda: corporativoIncompleto(), simulacion: { fallaRetiro: 'registro' } }),
  'corporativo-al-filo': surtido({ ronda: corporativoAlFilo() }),
  'corporativo-sin-piezas': surtido({ ronda: conPedido(conAvance(), 1, { corporativoOC: true }) }),
  'pedido-unico-corporativo-incompleto': surtido({ ronda: conPedido(pedidoUnico(surtir('0486600', 5)), 0, { corporativoOC: true }) }),
  'ronda-dos-corporativo': surtido({
    ronda: conPedido(soloPedidos(retocar(base(), { 0: completar, 1: surtir('0486600', 2) }), [0, 1]), 1, { corporativoOC: true }),
  }),
  'tres-corporativos': surtido({ ronda: tresCorporativos() }),
  'dos-corporativos': surtido({ ronda: dosCorporativos() }),
  parciales: surtido({ ronda: parcialesEnVarios() }),
  'parcial-en-a': surtido({ ronda: parcialEnA() }),
  'promocion-y-parciales': surtido({ ronda: promocionYParciales() }),
  'cierre-en-orden': surtido({ ronda: cierreEnOrden() }),
  'cancelado-corporativo': surtido({ ronda: cierreEnOrden(), simulacion: { cancelados: ['1002'] } }),
  'cancelado-al-finalizar': surtido({ ronda: conAvance(), simulacion: { cancelados: ['1002'] } }),
  'cancelado-automatico': surtido({ ronda: rondaAlFilo(), simulacion: { cancelados: ['1002'] } }),
  'todos-cancelados': surtido({ ronda: conAvance(), simulacion: { cancelados: ['1001', '1002', '1003'] } }),
  'dos-cancelados': surtido({ ronda: conAvance(), simulacion: { cancelados: ['1002', '1003'] } }),
  'falla-cancelados': surtido({ ronda: rondaAlFilo(), simulacion: { fallaComprobacionCancelados: true } }),
  'todo-negado': surtido({ ronda: retocar(base(), { 0: negarTodo, 1: negarTodo, 2: y(negarTodo, (p) => (p.codigo === '2010000' ? { ...p, motivoNegacion: null } : p)) }) }),
  'falla-guardado': surtido({ ronda: rondaAlFilo(), simulacion: { fallaGuardado: '1002' } }),
  'falla-guardado-servidor': surtido({ ronda: rondaAlFilo(), simulacion: { fallaGuardado: '1002', tipoFallaGuardado: 'servidor' } }),
  'falla-guardado-dos-veces': surtido({ ronda: rondaAlFilo(), simulacion: { fallaGuardado: '1002', vecesFallaGuardado: 2 } }),
  'falla-cierre-ronda': surtido({ ronda: rondaAlFilo(), simulacion: { fallaCierreRonda: true } }),
  'falla-guardado-pedido-unico': surtido({ ronda: pedidoUnico(todoMenos('1394010', 3)), simulacion: { fallaGuardado: '1001' } }),
  'falla-desvincular-al-cancelar': surtido({ ronda: rondaAlFilo(), simulacion: { fallaGuardado: '1002', fallaDesvincular: '1002' } }),

  /* ---- Etiqueta única (EU) ---- */

  /* ---- Guía por voz ---- */
  // Los balanceos (actividad 58) nunca forman ronda multipedido V2 (armado-ronda, clarificación 35): la ronda V2 es
  // siempre de la actividad 31 y el balanceo, de un solo pedido.

  /* ---- Imagen y familia ---- */
};

export function idEscenario(search: string = window.location.search): string | null {
  return new URLSearchParams(search).get('escenario');
}

export function semillaDesdeUrl(): Semilla | undefined {
  const id = idEscenario();
  return id ? ESCENARIOS[id] : undefined;
}
