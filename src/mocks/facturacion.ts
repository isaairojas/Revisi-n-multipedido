/**
 * Datos de ejemplo del empaque de la ronda (tarea 35; SDD 2026-11-30-empaque-ronda-multipedido). Los folios (TENF-1250…),
 * los embarques (881…) y la petición de traspaso (147796, destino sucursal 12; traspaso 52310) son los de la spec; las
 * direcciones y precios son ficticios. Los textos de las pantallas son los de Figma "🧾 Facturación" y "🚚 Embarque".
 *
 * 1001 (A) y 1003 (C) son del cliente 48213 con la **misma dirección de entrega**: el embarque que se crea para A es
 * compatible con C. 1002 (B) es del 51077.
 */
import type { Cliente, SucursalDestino } from '../domain/ronda';
import { TRANSPORTE_INTERNO, type DatosFacturaPedido, type Direccion, type Embarque, type FacturacionState } from '../domain/facturacion';
import { EMPLEADO } from './ronda';

/** Precio unitario por código (ilustrativo). */
export const PRECIOS: Record<string, number> = {
  '0486600': 285.5,
  '2389475': 189,
  '1394010': 39.9,
  '1365800': 612,
  '2012000': 24.5,
  '1978000': 18,
  '2010000': 26,
  // Pedido dividido: 2001 = 2×250 + 1×1,500; 2002 = 3×250 + 2×625; 2003 = 2×425.
  '5501882': 250,
  '5502010': 1500,
  '5503115': 625,
  '5504220': 425,
};

export const DIRECCIONES: Record<string, Direccion> = {
  'D-48213-1': { id: 'D-48213-1', texto: 'Av. Industria 120 Int. 0, Parque Industrial, 45130 Zapopan, Jalisco.' },
  'D-48213-2': { id: 'D-48213-2', texto: 'Calle Laurel 48 Int. 3, Las Arboledas, 45070 Zapopan, Jalisco.' },
  'D-51077-1': { id: 'D-51077-1', texto: 'Av. Central 905 Int. 0, Centro, 44100 Guadalajara, Jalisco.' },
};

const FISCAL: Record<string, Direccion> = {
  '48213': DIRECCIONES['D-48213-1'],
  '51077': DIRECCIONES['D-51077-1'],
};

const ORIGEN: Record<string, string> = { '1001': 'Mostrador', '1002': 'Web', '1003': 'Mostrador', '1021': 'Web' };

/** Sucursal destino de las peticiones de traspaso de los ejemplos (G-510 y G-520). */
export const SUCURSAL_12: SucursalDestino = { id: '12', direccion: 'Av. Vallarta 3300, Vallarta Poniente, 44110 Guadalajara, Jalisco.' };

/** Empleado que revisó (tarea 34): el mismo surtidor de la demo. */
export const EMPLEADO_FACTURA = `${EMPLEADO.id} | ${EMPLEADO.nombre}`;

/** Datos de la factura de cada pedido. `entregas` cambia la dirección de entrega de un pedido (escenarios). */
export function datosFactura(entregas: Record<string, string> = {}) {
  return (pedidoId: string, cliente: Cliente): DatosFacturaPedido => ({
    origen: ORIGEN[pedidoId] ?? 'Mostrador',
    formaPago: 'Factura | Venta a crédito',
    metodoEntrega: 'Envío a domicilio',
    direccionFiscal: FISCAL[cliente.id] ?? DIRECCIONES['D-48213-1'],
    direccionEntrega: DIRECCIONES[entregas[pedidoId] ?? `D-${cliente.id}-1`] ?? DIRECCIONES['D-48213-1'],
  });
}

/** Folio, embarque y traspaso siguientes (los de la spec: TENF-1250, 881 y 52310), sin embarques activos previos. */
export const FACTURACION_BASE: Pick<FacturacionState, 'embarques' | 'siguienteFolio' | 'siguienteEmbarque' | 'siguienteTraspaso'> = {
  embarques: [],
  siguienteFolio: 1250,
  siguienteEmbarque: 881,
  siguienteTraspaso: 52310,
};

/** Embarque activo de ayer para 51077 en su dirección, de transporte interno (compatible con B). */
export const EMBARQUE_PREVIO_B: Embarque = {
  id: '870',
  clienteId: '51077',
  direccionId: 'D-51077-1',
  paqueteria: TRANSPORTE_INTERNO,
  comentario: 'Entregar en recepción, horario de 9 a 18 h',
  facturas: 1,
  fecha: '2026-11-24 17:40',
  conTraspasos: false,
};

/** Folios del pedido dividido de la spec: facturas TENF-1301… y embarque nuevo 890. */
export const FACTURACION_BASE_DIVISION: Pick<FacturacionState, 'embarques' | 'siguienteFolio' | 'siguienteEmbarque' | 'siguienteTraspaso'> = {
  ...FACTURACION_BASE,
  siguienteFolio: 1301,
  siguienteEmbarque: 890,
};

/**
 * Embarques compatibles de la spec de ajustes (2026-12-02-ajustes-impresion-embarque-hh): del cliente 48213 en su
 * dirección y de transporte interno. El 880 es el más viejo; el 885, el más nuevo. Se siembran con el 885 primero para
 * que se vea el orden por fecha de creación.
 */
export const EMBARQUE_880: Embarque = {
  id: '880',
  clienteId: '48213',
  direccionId: 'D-48213-1',
  paqueteria: TRANSPORTE_INTERNO,
  comentario: 'Entregar por andén 2',
  facturas: 1,
  fecha: '2026-12-01 16:20',
  conTraspasos: false,
};
export const EMBARQUE_885: Embarque = {
  id: '885',
  clienteId: '48213',
  direccionId: 'D-48213-1',
  paqueteria: TRANSPORTE_INTERNO,
  comentario: 'Recibe almacén general',
  facturas: 1,
  fecha: '2026-12-02 08:45',
  conTraspasos: false,
};
/**
 * SDD paquetería · Embarque compatible solo de transporte interno (clarificación 10): embarques abiertos de 48213 en la
 * misma dirección que la HH ya no ofrece. El 888 es de Paqueterías, creado en la HH en otra ronda (G-480); el 889 es de
 * Estafeta, creado en Exodus Sucursales.
 */
export const EMBARQUE_PAQUETERIAS_OTRA_RONDA: Embarque = {
  ...EMBARQUE_885,
  id: '888',
  paqueteria: 'PAQUETERÍAS',
  comentario: 'Entregar en recepción',
  fecha: '2026-12-02 11:00',
  rondaId: 'G-480',
};
export const EMBARQUE_ESTAFETA: Embarque = { ...EMBARQUE_885, id: '889', paqueteria: 'ESTAFETA', comentario: 'Recibe compras', fecha: '2026-12-02 11:30' };
/**
 * SDD paquetería · Embarque compatible solo de transporte interno (clarificación 18): el 891 es de Uber, creado en la HH
 * para otro pedido de 48213 en la misma dirección, abierto; Uber es transporte interno, así que se ofrece (en la spec es
 * el 887, que la demo ya usa para el comentario largo).
 */
export const EMBARQUE_UBER: Embarque = { ...EMBARQUE_885, id: '891', paqueteria: 'UBER', comentario: 'Recibe almacén general', fecha: '2026-12-02 10:15' };
/** Embarque compatible creado en Exodus Sucursales sin comentario (clarificación 4 de ajustes). */
export const EMBARQUE_SIN_COMENTARIO: Embarque = { ...EMBARQUE_880, id: '886', comentario: '', fecha: '2026-12-02 09:10' };
/** Embarque compatible con un comentario de más de 50 caracteres (clarificación 4 de ajustes). */
export const EMBARQUE_COMENTARIO_LARGO: Embarque = {
  ...EMBARQUE_880,
  id: '887',
  comentario: 'Entregar por andén 2 con cita previa y acuse de recibo firmado por almacén',
  fecha: '2026-12-02 09:30',
};

/** Embarque activo de 48213 en **otra** dirección: no es compatible con A ni con C. */
export const EMBARQUE_OTRA_DIRECCION: Embarque = {
  id: '875',
  clienteId: '48213',
  direccionId: 'D-48213-2',
  paqueteria: TRANSPORTE_INTERNO,
  comentario: 'Sucursal Arboledas',
  facturas: 2,
  fecha: '2026-11-24 12:05',
  conTraspasos: false,
};
