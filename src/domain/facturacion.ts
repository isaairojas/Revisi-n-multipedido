/**
 * Empaque de la ronda multipedido (tarea 35 "FACTURAR Y EMBARCAR PEDIDO"). Fuente: SDD `2026-11-30-empaque-ronda-multipedido`
 * de exodus-gtm-pwa (`empacar-pedido`, `embarque-pedido`, `asignacion-tarea`, `catalogo-bandera-sucursal`), que se
 * construye sobre `2026-10-27-empacar-pedido` y `2026-10-27-empacar-traspaso` (un pedido o un traspaso por tarea). Las
 * leyendas `SDD empaque · <Requirement>` marcan cada punto. En lo visual manda Figma "🧾 Facturación" (3287:5564) y
 * "🚚 Embarque" (6157:1119).
 *
 * Al cerrar la revisión de la ronda se empacan, **uno a la vez y en el orden de sus letras**, sus pedidos de cliente
 * (factura y embarque, con las reglas de un pedido solo) y su petición de traspaso, si la trae (genera traspaso, sin
 * factura). "Mandar a Exodus Sucursales" significa que la HH no factura ese pedido y que el **usuario decide**
 * terminarlo allá: la HH no envía nada; al tomar o retomar la tarea vuelve a evaluar cómo quedó cada pedido.
 *
 * Pura: decide y calcula; las pantallas despachan y avisan.
 */
import type { Cliente, SucursalDestino } from './ronda';
import type { RevisionState } from './revision';

export type Direccion = { id: string; texto: string };

/** Datos del pedido para la factura (en la HH los entrega `GET TareaEmbarque/{tareaId}`). */
export type DatosFacturaPedido = {
  origen: string;
  formaPago: string;
  metodoEntrega: string;
  direccionFiscal: Direccion;
  direccionEntrega: Direccion;
};

/** `timbrada`: CFDI con UUID. `sin-timbrar`: la factura existe pero no se timbró; se timbra en Exodus Sucursales. */
export type EstadoFactura = 'timbrada' | 'sin-timbrar';
export type Factura = { folio: string; estado: EstadoFactura };

export type Embarque = {
  id: string;
  clienteId: string;
  direccionId: string;
  paqueteria: string;
  comentario: string;
  /** Documentos (facturas o traspasos) que lleva. */
  facturas: number;
  fecha: string;
  /** Lleva traspasos: solo un embarque así es compatible con un traspaso local. */
  conTraspasos: boolean;
  /**
   * SDD paquetería · Embarque de la misma ronda: ronda multipedido en la que la HH creó este embarque. Solo los
   * embarques creados en la misma ronda se ofrecen a sus demás pedidos aunque no sean de transporte interno.
   */
  rondaId?: string;
  /**
   * SDD paquetería · Embarque de transporte interno con la paquetería cambiada (clarificaciones 14 y 16): era de
   * transporte interno y en la HH se le cambió la paquetería a una de las tres opciones. Se sigue ofreciendo como
   * compatible, en la ronda y fuera de ella.
   */
  cambiadoEnHH?: boolean;
};

export type TipoEmpaque = 'cliente' | 'traspaso';

/**
 * - `pendiente`: por empacar en la HH.
 * - `embarcado`: ligado a un embarque desde la HH (terminado).
 * - `externo`: ligado a un embarque desde Exodus Sucursales (terminado, sin empacarlo en la HH).
 * - `cancelado`: pedido de cliente cancelado después de la revisión y antes de facturarse (se saltó).
 * - `retenido`: se saltó por retenido; se termina cuando lo liberen.
 * - `en-sucursales`: se dejó para terminarse en Exodus Sucursales a mitad del recorrido.
 */
export type EstadoEmpaque = 'pendiente' | 'embarcado' | 'externo' | 'cancelado' | 'retenido' | 'en-sucursales';

export type PedidoFacturacion = {
  id: string;
  letra: string;
  /** Pedido de cliente (se factura) o petición de traspaso (genera traspaso, sin factura). */
  tipo: TipoEmpaque;
  cliente: Cliente;
  /** Sucursal destino de la petición de traspaso. */
  destino: SucursalDestino | null;
  total: number;
  /** Totales de lo revisado ("Datos del traspaso": códigos y piezas, sin el detalle por código). */
  codigos: number;
  piezas: number;
  datos: DatosFacturaPedido;
  factura: Factura | null;
  /** Número de traspaso generado (solo petición de traspaso). */
  traspaso: string | null;
  /** Embarque al que quedó ligado. */
  embarqueId: string | null;
  estado: EstadoEmpaque;
};

export type FacturacionState = {
  rondaId: string;
  pedidos: PedidoFacturacion[];
  /** Embarques activos (no entregados) de la sucursal, incluidos los que se crean en la ronda. */
  embarques: Embarque[];
  siguienteFolio: number;
  siguienteEmbarque: number;
  siguienteTraspaso: number;
  /**
   * Pedido dividido (SDD 2026-12-02-division-factura-hh): una factura por pedido, generadas con un solo botón y ligadas
   * todas al mismo embarque en un solo paso. Nunca es ronda.
   */
  division?: boolean;
};

/** Transporte interno ("PAQUETERIA INTERNA" en Figma): el único con que un embarque admite más facturas. */
export const TRANSPORTE_INTERNO = 'PAQUETERIA INTERNA';
/**
 * SDD 2026-12-10-paqueteria-tres-opciones-embarque-hh · Opciones de paquetería del embarque nuevo: la HH ya no ofrece
 * transporte interno ni paqueterías concretas, solo estas tres. Uber y BlueGo solo donde la sucursal los opera;
 * Paqueterías siempre (el embarque queda sin paquetería concreta, sin guía). Textos provisionales: manda Figma.
 */
export const UBER = 'UBER';
export const BLUEGO = 'BLUEGO';
export const PAQUETERIAS_OPCION = 'PAQUETERÍAS';
/** Las tres opciones, en el orden en que se muestran. */
export const OPCIONES_PAQUETERIA = [UBER, BLUEGO, PAQUETERIAS_OPCION];

/**
 * SDD paquetería · Embarque compatible solo de transporte interno (clarificaciones 10 y 18): Uber y BlueGo son, en Exodus
 * Sucursales, modos de entrega de transporte interno; un embarque de Uber o de BlueGo se ofrece como uno de transporte
 * interno. También el de transporte interno al que la HH le cambió la paquetería. Los de Paqueterías o de una paquetería
 * concreta no.
 */
export const comoTransporteInterno = (e: Embarque) =>
  e.paqueteria === TRANSPORTE_INTERNO || e.paqueteria === UBER || e.paqueteria === BLUEGO || !!e.cambiadoEnHH;

/** Qué servicios opera la sucursal (catalogo-bandera-sucursal · Uber y BlueGo por sucursal). */
export type ServiciosSucursal = { uber: boolean; bluego: boolean };

/** SDD paquetería · Opciones de paquetería del embarque nuevo: Uber y BlueGo donde operan y Paqueterías siempre. */
export function opcionesPaqueteria(srv: ServiciosSucursal): string[] {
  return OPCIONES_PAQUETERIA.filter((o) => (o === UBER ? srv.uber : o === BLUEGO ? srv.bluego : true));
}

/**
 * SDD paquetería · Paqueterías como única opción: si solo aparece Paqueterías, ya viene elegida. Con más de una opción
 * no se preselecciona nada, sea cual sea la paquetería del pedido (Sin preselección por la paquetería del pedido).
 */
export const paqueteriaInicial = (opciones: string[]): string | null => (opciones.length === 1 ? opciones[0] : null);
/** Comentario del embarque: obligatorio, hasta 50 caracteres. */
export const MAX_COMENTARIO = 50;
/** Serie de las facturas de los ejemplos de la spec (TENF-1250…). */
export const SERIE_FACTURA = 'TENF-';

/** Fecha y hora fija de la demo para los embarques que se crean. */
export const FECHA_DEMO = '2026-11-25 10:15';

/* ------------------------------------------------------------------ *
 * Causas
 * ------------------------------------------------------------------ */

/**
 * Causas de un pedido de cliente que no se factura en la HH: las de "Tarea o pedido que no se puede empacar" y
 * "Remisión que no se puede validar al iniciar", los casos que se facturan en Exodus Sucursales y, al generar, la
 * dirección fiscal no válida y PUE con forma de pago "Por definir" (empacar-pedido de `2026-10-27-empacar-pedido`).
 */
export type CausaEmpaque =
  | 'existencia'
  | 'no-activo'
  | 'sin-revisar'
  | 'sin-productos'
  | 'remision'
  | 'caso-sucursales'
  | 'direccion-fiscal'
  | 'pue-por-definir';

/** Causa de la petición de traspaso que no se puede empacar (empacar-traspaso · Petición que no se puede empacar). */
export type CausaPeticion = 'peticion';

/** Textos de las causas, como en un pedido solo (provisionales en la spec base). */
export const TEXTO_CAUSA: Record<CausaEmpaque | CausaPeticion, { titulo: string; mensaje: string }> = {
  existencia: {
    titulo: 'No es posible facturar el pedido',
    mensaje: 'El pedido tiene partidas con existencia menor a la requerida y debe editarse.',
  },
  'no-activo': { titulo: 'No es posible facturar el pedido', mensaje: 'El pedido no está activo.' },
  'sin-revisar': { titulo: 'No es posible facturar el pedido', mensaje: 'El pedido no se encuentra revisado.' },
  'sin-productos': { titulo: 'No es posible facturar el pedido', mensaje: 'El pedido no tiene productos.' },
  remision: { titulo: 'No es posible facturar el pedido', mensaje: 'No fue posible validar el pedido; facturarlo en Exodus Sucursales.' },
  'caso-sucursales': { titulo: 'No es posible facturar el pedido', mensaje: 'Este pedido se factura en Exodus Sucursales.' },
  'direccion-fiscal': { titulo: 'No es posible facturar el pedido', mensaje: 'El cliente no tiene una dirección fiscal válida.' },
  'pue-por-definir': { titulo: 'No es posible facturar el pedido', mensaje: 'El pedido es PUE y su forma de pago es "Por definir".' },
  peticion: { titulo: 'No es posible empacar la petición', mensaje: 'La petición no existe o ya fue atendida.' },
};

/** Lo que el servidor sabe de cada pedido de la ronda al momento de consultarlo (lo siembra la demo). */
export type SituacionEmpaque = {
  cancelados: string[];
  retenidos: string[];
  embarcadosEnSucursales: Record<string, string>;
  facturadosEnSucursales: Record<string, string>;
  causaAlConfirmar: Record<string, CausaEmpaque>;
  causaAlGenerar: Record<string, CausaEmpaque>;
  peticionesNoEmpacables: string[];
  sinPermiso: boolean;
};

/* ------------------------------------------------------------------ *
 * La tarea 35 de la ronda
 * ------------------------------------------------------------------ */

/**
 * SDD empaque · asignacion-tarea · Tarea de empacar después de la revisión de la ronda y empacar-pedido · Recorrido del
 * empaque de la ronda: entran, en el orden de sus letras, los pedidos de cliente y la petición de traspaso que
 * terminaron la revisión de la ronda (en la HH o en Exodus Sucursales); los que salieron de la ronda en el surtido o en
 * la revisión (corporativo sacado, cancelado, negado por completo) no entran. El total sale de lo revisado por el precio.
 */
export function facturacionDesdeRevision(
  rev: RevisionState,
  precios: Record<string, number>,
  datos: (pedidoId: string, cliente: Cliente) => DatosFacturaPedido,
  base: Pick<FacturacionState, 'embarques' | 'siguienteFolio' | 'siguienteEmbarque' | 'siguienteTraspaso'>,
): FacturacionState {
  const pedidos = rev.pedidos
    .filter((p) => p.estado === 'revisado' || p.estado === 'externo')
    .map<PedidoFacturacion>((p) => {
      // Lo revisado en Exodus Sucursales no se ve en la HH: la demo toma lo surtido.
      const lineas = p.partidas.map((x) => ({ codigo: x.codigo, piezas: p.estado === 'externo' ? x.surtido : x.revisado })).filter((x) => x.piezas > 0);
      return {
        id: p.id,
        letra: p.letra,
        tipo: p.traspaso ? 'traspaso' : 'cliente',
        cliente: p.cliente,
        destino: p.destino,
        total: Math.round(lineas.reduce((n, x) => n + x.piezas * (precios[x.codigo] ?? 0), 0) * 100) / 100,
        codigos: lineas.length,
        piezas: lineas.reduce((n, x) => n + x.piezas, 0),
        datos: datos(p.id, p.cliente),
        factura: null,
        traspaso: null,
        embarqueId: null,
        estado: 'pendiente',
      };
    });
  return { rondaId: rev.rondaId, pedidos, ...base, ...(rev.division ? { division: true } : {}) };
}

/* ------------------------------------------------------------------ *
 * Vistas
 * ------------------------------------------------------------------ */

const TERMINADO: EstadoEmpaque[] = ['embarcado', 'externo', 'cancelado'];
export const pedidoTerminado = (p: PedidoFacturacion) => TERMINADO.includes(p.estado);

/** El pedido en curso es el primero pendiente (al retomar, el primero que falta). */
export function pedidoEnCursoIdx(s: FacturacionState): number {
  return s.pedidos.findIndex((p) => p.estado === 'pendiente');
}

export function pedidoEnCurso(s: FacturacionState): PedidoFacturacion | null {
  const i = pedidoEnCursoIdx(s);
  return i >= 0 ? s.pedidos[i] : null;
}

/**
 * SDD empaque · Indicador de la ronda en el empaque: *N* cuenta solo los pedidos y la petición que se empacan en la HH
 * (pendientes y embarcados desde la HH); no cuenta los cancelados, los retenidos, los mandados ni los terminados en
 * Exodus Sucursales. *n* es la posición entre los que cuentan. Es la misma regla que el indicador de la revisión.
 */
export const cuentaEnIndicador = (p: PedidoFacturacion) => p.estado === 'pendiente' || p.estado === 'embarcado';

export function indicador(s: FacturacionState, pedidoId?: string): { n: number; total: number } {
  const cuentan = s.pedidos.filter(cuentaEnIndicador);
  const id = pedidoId ?? pedidoEnCurso(s)?.id;
  const i = cuentan.findIndex((p) => p.id === id);
  return { n: i >= 0 ? i + 1 : cuentan.length, total: cuentan.length };
}

export const pedidosPendientes = (s: FacturacionState) => s.pedidos.filter((p) => !pedidoTerminado(p));

/**
 * SDD empaque · embarque-pedido · Cierre de la tarea de empacar de la ronda / Cierre de la ronda con un pedido mandado a
 * Exodus Sucursales: la tarea termina cuando ya no queda nada por empacar; un pedido retenido o dejado para Exodus
 * Sucursales la deja pendiente.
 */
export const tareaTerminada = (s: FacturacionState) => s.pedidos.every(pedidoTerminado);

/** "Pedido" o "Petición" (aviso de paso y "Continúa con"). */
export const rotuloDe = (p: PedidoFacturacion) => (p.tipo === 'traspaso' ? 'Petición' : 'Pedido');
/** Lo que va después del número en "Continúa con": el cliente o la sucursal destino de la petición. */
export const detalleDe = (p: PedidoFacturacion) => (p.tipo === 'traspaso' ? `Sucursal ${p.destino?.id ?? ''}` : p.cliente.nombre);

/**
 * Embarques compatibles (embarque-pedido de `2026-10-27-empacar-pedido`, vocabulario; SDD empaque · Embarque de otro
 * pedido de la ronda): activos, del mismo cliente y la misma dirección de entrega, y de transporte interno.
 * SDD paquetería · Embarque compatible solo de transporte interno (clarificaciones 10 y 18): se ofrecen los de transporte
 * interno, incluidos Uber y BlueGo, y el de transporte interno con la paquetería cambiada en la HH (clarificación 14);
 * los de Paqueterías o de una paquetería concreta no, salvo "Embarque de la misma ronda" (clarificación 11): el que la HH
 * creó para otro pedido de esta misma ronda. Para un traspaso local (`embarque-traspaso`): con la misma regla y con
 * traspasos, sin importar el destino (Embarque compatible del traspaso solo de transporte interno, clarificación 16).
 */
export function embarquesCompatibles(s: FacturacionState, p: PedidoFacturacion): Embarque[] {
  if (p.tipo === 'traspaso') return s.embarques.filter((e) => comoTransporteInterno(e) && e.conTraspasos).sort(porCreacion);
  const deLaRonda = (e: Embarque) => !s.division && !!e.rondaId && e.rondaId === s.rondaId;
  return s.embarques
    .filter(
      (e) =>
        e.clienteId === p.cliente.id &&
        e.direccionId === p.datos.direccionEntrega.id &&
        (comoTransporteInterno(e) || deLaRonda(e)),
    )
    .sort(porCreacion);
}

/**
 * SDD 2026-12-02-ajustes-impresion-embarque-hh · embarque-pedido · Orden de los embarques compatibles: todos, por fecha
 * de creación, del más viejo al más nuevo (sin búsqueda, filtro ni paginación). `fecha` es "AAAA-MM-DD hh:mm".
 */
function porCreacion(a: Embarque, b: Embarque): number {
  return a.fecha.localeCompare(b.fecha) || Number(a.id) - Number(b.id);
}

/**
 * SDD ajustes · Cambiar paquetería y comentario del embarque existente: mismo catálogo y mismas reglas de comentario que
 * al crear uno (obligatorio, hasta 50 caracteres), pero la regla solo aplica si el usuario editó el comentario
 * (clarificación 4): sin tocarlo se puede confirmar aunque esté vacío o pase de 50.
 */
export function cambiosEmbarqueValidos(
  paqueteria: string,
  comentario: string,
  comentarioEditado: boolean,
  /** SDD paquetería · Opciones al cambiar la paquetería del embarque existente: la que ya tiene o una de las opciones. */
  permitidas: string[] = [TRANSPORTE_INTERNO, ...OPCIONES_PAQUETERIA],
): boolean {
  if (!permitidas.includes(paqueteria)) return false;
  if (!comentarioEditado) return true;
  const t = comentario.trim();
  return t.length > 0 && t.length <= MAX_COMENTARIO;
}

export const embarqueDe = (s: FacturacionState, id: string | null) => (id ? s.embarques.find((e) => e.id === id) ?? null : null);

/** Texto de un embarque en el selector, como Figma: "147707 · 1 factura(s) · 2026-09-17 15:48". */
export const textoEmbarque = (e: Embarque) => `${e.id} · ${e.facturas} factura(s) · ${e.fecha}`;

/* ------------------------------------------------------------------ *
 * Recorrido: al aceptar la tarea, entre pedidos y al llegar a uno
 * ------------------------------------------------------------------ */

/** Aviso que sale antes de abrir el siguiente: los saltados llevan "Continúa con…"; la causa solo se cierra. */
export type AvisoEmpaque =
  | { tipo: 'externo' | 'cancelado' | 'retenido'; pedido: PedidoFacturacion }
  | { tipo: 'causa'; pedido: PedidoFacturacion; causa: CausaEmpaque | CausaPeticion };

export type Recorrido = {
  estado: FacturacionState;
  avisos: AvisoEmpaque[];
  /** Lo siguiente que se abre (después de los avisos), o null si ya no queda nada por empacar en la HH. */
  abrir: PedidoFacturacion | null;
};

const conPedido = (s: FacturacionState, id: string, cambios: Partial<PedidoFacturacion>): FacturacionState => ({
  ...s,
  pedidos: s.pedidos.map((p) => (p.id === id ? { ...p, ...cambios } : p)),
});

/**
 * Recorre los pendientes en el orden de sus letras hasta el primero que se abre:
 * - SDD empaque · Pedido de la ronda terminado en Exodus Sucursales: ligado a un embarque allá → terminado, sin
 *   empacarlo (al aceptar la tarea, con el aviso "Pedido <letra> ya embarcado en Exodus Sucursales").
 * - SDD empaque · Pedido de la ronda cancelado después de la revisión: sin factura → aviso y se salta.
 * - SDD empaque · Pedido retenido en la ronda: sin factura → aviso y se salta; se termina cuando lo liberen.
 */
function cadena(s: FacturacionState, sit: SituacionEmpaque, alAceptar: boolean): Recorrido {
  let estado = s;
  const avisos: AvisoEmpaque[] = [];
  for (const { id } of s.pedidos) {
    const p = estado.pedidos.find((x) => x.id === id)!;
    if (p.estado !== 'pendiente') continue;
    const embarque = sit.embarcadosEnSucursales[p.id];
    if (embarque) {
      estado = conPedido(estado, p.id, { estado: 'externo', embarqueId: embarque });
      if (alAceptar) avisos.push({ tipo: 'externo', pedido: p });
      continue;
    }
    if (p.tipo === 'cliente' && !p.factura && sit.cancelados.includes(p.id)) {
      estado = conPedido(estado, p.id, { estado: 'cancelado' });
      avisos.push({ tipo: 'cancelado', pedido: p });
      continue;
    }
    if (p.tipo === 'cliente' && !p.factura && sit.retenidos.includes(p.id)) {
      estado = conPedido(estado, p.id, { estado: 'retenido' });
      avisos.push({ tipo: 'retenido', pedido: p });
      continue;
    }
    return { estado, avisos, abrir: p };
  }
  return { estado, avisos, abrir: null };
}

/**
 * Al aceptar (o retomar) la tarea 35 de la ronda, la HH vuelve a evaluar cómo quedó cada pedido:
 * - SDD empaque · Petición de traspaso de la ronda que no se puede empacar en la HH: su causa sale al confirmar y la
 *   petición queda para Exodus Sucursales; se sigue con lo demás.
 * - SDD empaque · Retomar con un pedido mandado a Exodus Sucursales: si ya tiene factura → "Continuar a embarque"; si ya
 *   se puede facturar → "Generar factura"; si sigue sin poder → su causa y se sigue con el siguiente.
 * - SDD empaque · Pedido retenido en la ronda: al retomar, si ya lo liberaron, se abre con "Generar factura".
 * - empacar-pedido base · Pedido con documento generado: un pedido facturado en Exodus Sucursales se muestra con su
 *   factura.
 * Después recorre los pendientes (ver `cadena`).
 */
export function alAceptar(s: FacturacionState, sit: SituacionEmpaque): Recorrido {
  let estado = s;
  const avisos: AvisoEmpaque[] = [];
  for (const p of s.pedidos) {
    if (pedidoTerminado(p)) continue;
    if (sit.embarcadosEnSucursales[p.id]) {
      estado = conPedido(estado, p.id, { estado: 'pendiente' });
      continue;
    }
    if (p.tipo === 'traspaso') {
      if (!p.traspaso && sit.peticionesNoEmpacables.includes(p.id)) {
        estado = conPedido(estado, p.id, { estado: 'en-sucursales' });
        avisos.push({ tipo: 'causa', pedido: p, causa: 'peticion' });
      } else if (p.estado === 'en-sucursales') {
        estado = conPedido(estado, p.id, { estado: 'pendiente' });
      }
      continue;
    }
    const folio = sit.facturadosEnSucursales[p.id];
    if (!p.factura && folio) {
      estado = conPedido(estado, p.id, { estado: 'pendiente', factura: { folio, estado: 'timbrada' } });
      continue;
    }
    if (p.estado === 'en-sucursales') {
      const causa = sit.causaAlGenerar[p.id] ?? sit.causaAlConfirmar[p.id];
      if (causa) avisos.push({ tipo: 'causa', pedido: p, causa });
      else estado = conPedido(estado, p.id, { estado: 'pendiente' });
      continue;
    }
    if (p.estado === 'retenido') estado = conPedido(estado, p.id, { estado: 'pendiente' });
  }
  const r = cadena(estado, sit, true);
  return { estado: r.estado, avisos: [...avisos, ...r.avisos], abrir: r.abrir };
}

/**
 * SDD empaque · embarque-pedido · Paso al siguiente pedido del empaque de la ronda: después de ligar un pedido, lo que
 * sigue. Lo ya embarcado en Exodus Sucursales se salta sin aviso ("Pedido embarcado en Exodus Sucursales antes de llegar
 * a él"); los cancelados y retenidos llevan su aviso con "Continúa con…".
 */
export const siguientePaso = (s: FacturacionState, sit: SituacionEmpaque): Recorrido => cadena(s, sit, false);

/**
 * SDD empaque · Pedido de la ronda que no se puede empacar en la HH: al confirmar la tarea se evalúan los pedidos de
 * cliente pendientes sin documento; si alguno cae por causa del pedido, la ronda sale con el "Tarea incompleta" genérico
 * y no se abre nada. SDD empaque · Pedidos que no cuentan en la evaluación de la ronda: no cuentan el retenido, el
 * cancelado, el ya embarcado en Exodus Sucursales ni el que se dejó para Exodus Sucursales a mitad del recorrido; la
 * petición de traspaso tampoco.
 */
export function rondaNoEmpacable(s: FacturacionState, sit: SituacionEmpaque): boolean {
  return s.pedidos.some(
    (p) =>
      p.tipo === 'cliente' &&
      p.estado === 'pendiente' &&
      !p.factura &&
      !sit.facturadosEnSucursales[p.id] &&
      !sit.embarcadosEnSucursales[p.id] &&
      !sit.cancelados.includes(p.id) &&
      !sit.retenidos.includes(p.id) &&
      !!sit.causaAlConfirmar[p.id],
  );
}

export type Llegada = { tipo: 'abrir' } | { tipo: 'causa'; causa: CausaPeticion } | { tipo: 'sin-permiso' };

/**
 * Al llegar a lo siguiente (después del aviso de paso):
 * - SDD empaque · Petición de traspaso de la ronda que no se puede empacar en la HH: su causa, y se sigue con lo demás.
 * - SDD empaque · Usuario sin permiso o tarea terminada al confirmar la ronda: un pedido de cliente sin factura y sin
 *   permiso de facturar → "no tiene permiso para facturar" y regresa al menú con la tarea pendiente.
 */
export function llegar(p: PedidoFacturacion, sit: SituacionEmpaque): Llegada {
  if (p.tipo === 'traspaso' && !p.traspaso && sit.peticionesNoEmpacables.includes(p.id)) return { tipo: 'causa', causa: 'peticion' };
  if (p.tipo === 'cliente' && !p.factura && sit.sinPermiso) return { tipo: 'sin-permiso' };
  return { tipo: 'abrir' };
}

export type AlGenerar = { tipo: 'tarea-finalizada' } | { tipo: 'causa'; causa: CausaEmpaque } | { tipo: 'generar' };

/**
 * Al pulsar "Generar factura" (o "Continuar a embarque"):
 * - SDD empaque · Pedido de la ronda terminado en Exodus Sucursales: ya ligado allá → "Tarea finalizada" y al menú.
 * - SDD empaque · Pedido de la ronda que deja de poderse facturar a mitad del recorrido: la causa, sin facturar; el pedido
 *   queda para Exodus Sucursales y se sigue con el siguiente.
 */
export function alGenerar(p: PedidoFacturacion, sit: SituacionEmpaque, soloEmbarque = false): AlGenerar {
  if (sit.embarcadosEnSucursales[p.id]) return { tipo: 'tarea-finalizada' };
  const causa = sit.causaAlGenerar[p.id];
  if (!soloEmbarque && p.tipo === 'cliente' && causa) return { tipo: 'causa', causa };
  return { tipo: 'generar' };
}

/* ------------------------------------------------------------------ *
 * Pedido dividido (SDD 2026-12-02-division-factura-hh · empacar-pedido y embarque-pedido)
 * ------------------------------------------------------------------ */

/** Pedidos de la división que todavía no tienen factura, en su orden. */
export const faltanFacturas = (s: FacturacionState) => s.pedidos.filter((p) => p.tipo === 'cliente' && !p.factura);

/**
 * SDD división · Desglose de facturas de la división: cuántas facturas, el pedido y el monto de cada una (con su folio si
 * ya se generó) y el total, en solo lectura.
 */
export function desgloseDivision(s: FacturacionState): { facturas: { pedido: string; monto: number; folio: string | null }[]; total: number } {
  const facturas = s.pedidos.map((p) => ({ pedido: p.id, monto: p.total, folio: p.factura?.folio ?? null }));
  return { facturas, total: Math.round(facturas.reduce((n, f) => n + f.monto, 0) * 100) / 100 };
}

/**
 * SDD división · Pedido de la división que no se puede facturar en la HH: al confirmar la tarea se evalúan todos sus
 * pedidos (los que ya tienen factura no cuentan). Si alguno cae en un caso que se manda a Exodus Sucursales, se devuelve
 * el primero con su causa: "Tarea incompleta" y ninguna factura de la división se genera en la HH.
 */
export function divisionNoFacturable(s: FacturacionState, sit: SituacionEmpaque): { pedido: PedidoFacturacion; causa: CausaEmpaque } | null {
  for (const p of faltanFacturas(s)) {
    const causa = sit.causaAlConfirmar[p.id];
    if (causa) return { pedido: p, causa };
  }
  return null;
}

/**
 * SDD división · Embarque de la división: todas las facturas van al mismo embarque, así que los compatibles son los del
 * cliente y la dirección de entrega de la división (las mismas en todos sus pedidos), en el orden de creación.
 */
export function embarquesCompatiblesDivision(s: FacturacionState): Embarque[] {
  return s.pedidos[0] ? embarquesCompatibles(s, s.pedidos[0]) : [];
}

/* ------------------------------------------------------------------ *
 * Reducer (las acciones son sobre el pedido en curso)
 * ------------------------------------------------------------------ */

export type FacturacionAction =
  | { type: 'cargar'; estado: FacturacionState }
  /** La factura se crea (timbrada o sin timbrar; sin timbrar no se reintenta en la HH). */
  | { type: 'facturar'; timbrada: boolean }
  /** Petición de traspaso: "Generar traspaso" (sin factura). */
  | { type: 'generarTraspaso' }
  /** Embarque nuevo con su paquetería y comentario (también el del traspaso local, desde el cambio de paquetería). */
  | { type: 'crearEmbarque'; paqueteria: string; comentario: string }
  /**
   * Se agrega a un embarque compatible. SDD ajustes · Guardar los cambios del embarque al confirmar: la paquetería y el
   * comentario que quedaron en pantalla se guardan junto con ligar (si no vienen, el embarque no cambia).
   */
  | { type: 'ligarEmbarque'; embarqueId: string; paqueteria?: string; comentario?: string }
  /** Pedido dividido: genera la factura de uno de sus pedidos (el botón "Generar facturas" los recorre en orden). */
  | { type: 'facturarPedido'; pedidoId: string; timbrada: boolean }
  /** Pedido dividido: todas sus facturas en un embarque nuevo, en un solo paso. */
  | { type: 'crearEmbarqueDivision'; paqueteria: string; comentario: string }
  /** Pedido dividido: todas sus facturas en un embarque existente, en un solo paso (con los cambios del embarque). */
  | { type: 'ligarEmbarqueDivision'; embarqueId: string; paqueteria?: string; comentario?: string }
  /** La causa apareció a mitad del recorrido: el pedido queda para terminarse en Exodus Sucursales. */
  | { type: 'mandarASucursales' };

function enCurso(s: FacturacionState, fn: (p: PedidoFacturacion) => PedidoFacturacion): FacturacionState {
  const i = pedidoEnCursoIdx(s);
  if (i < 0) return s;
  return { ...s, pedidos: s.pedidos.map((p, j) => (j === i ? fn(p) : p)) };
}

const tieneDocumento = (p: PedidoFacturacion) => (p.tipo === 'traspaso' ? !!p.traspaso : !!p.factura);

/**
 * Paquetería y comentario que se guardan en el embarque al confirmar (si vienen). Si era de transporte interno y se le
 * cambió la paquetería, queda marcado (SDD paquetería · Embarque de transporte interno con la paquetería cambiada).
 */
const conCambios = (e: Embarque, a: { paqueteria?: string; comentario?: string }): Embarque => ({
  ...e,
  paqueteria: a.paqueteria ?? e.paqueteria,
  comentario: a.comentario ?? e.comentario,
  ...(e.paqueteria === TRANSPORTE_INTERNO && a.paqueteria && a.paqueteria !== TRANSPORTE_INTERNO ? { cambiadoEnHH: true } : {}),
});

export function facturacionReducer(s: FacturacionState, a: FacturacionAction): FacturacionState {
  const p = pedidoEnCurso(s);
  switch (a.type) {
    case 'cargar':
      return a.estado;
    case 'facturar': {
      if (!p || p.tipo !== 'cliente' || p.factura) return s;
      const factura: Factura = { folio: `${SERIE_FACTURA}${s.siguienteFolio}`, estado: a.timbrada ? 'timbrada' : 'sin-timbrar' };
      return { ...enCurso(s, (x) => ({ ...x, factura })), siguienteFolio: s.siguienteFolio + 1 };
    }
    case 'generarTraspaso': {
      if (!p || p.tipo !== 'traspaso' || p.traspaso) return s;
      return { ...enCurso(s, (x) => ({ ...x, traspaso: String(s.siguienteTraspaso) })), siguienteTraspaso: s.siguienteTraspaso + 1 };
    }
    case 'crearEmbarque': {
      if (!p || !tieneDocumento(p)) return s;
      const traspaso = p.tipo === 'traspaso';
      const nuevo: Embarque = {
        id: String(s.siguienteEmbarque),
        clienteId: traspaso ? '' : p.cliente.id,
        direccionId: traspaso ? `S-${p.destino?.id ?? ''}` : p.datos.direccionEntrega.id,
        // SDD paquetería · Captura del embarque nuevo del traspaso local: también elige opción y escribe comentario.
        paqueteria: a.paqueteria,
        comentario: a.comentario,
        facturas: 1,
        fecha: FECHA_DEMO,
        conTraspasos: traspaso,
        ...(s.division ? {} : { rondaId: s.rondaId }),
      };
      return {
        ...enCurso(s, (x) => ({ ...x, embarqueId: nuevo.id, estado: 'embarcado' })),
        embarques: [...s.embarques, nuevo],
        siguienteEmbarque: s.siguienteEmbarque + 1,
      };
    }
    case 'ligarEmbarque': {
      if (!p || !tieneDocumento(p) || !embarquesCompatibles(s, p).some((e) => e.id === a.embarqueId)) return s;
      return {
        ...enCurso(s, (x) => ({ ...x, embarqueId: a.embarqueId, estado: 'embarcado' })),
        embarques: s.embarques.map((e) =>
          e.id === a.embarqueId
            ? { ...conCambios(e, a), facturas: e.facturas + 1, conTraspasos: e.conTraspasos || p.tipo === 'traspaso' }
            : e,
        ),
      };
    }
    case 'facturarPedido': {
      const objetivo = s.pedidos.find((x) => x.id === a.pedidoId);
      if (!objetivo || objetivo.tipo !== 'cliente' || objetivo.factura) return s;
      const factura: Factura = { folio: `${SERIE_FACTURA}${s.siguienteFolio}`, estado: a.timbrada ? 'timbrada' : 'sin-timbrar' };
      return { ...conPedido(s, a.pedidoId, { factura }), siguienteFolio: s.siguienteFolio + 1 };
    }
    case 'crearEmbarqueDivision': {
      if (!s.division || faltanFacturas(s).length > 0 || tareaTerminada(s)) return s;
      const primero = s.pedidos[0];
      const nuevo: Embarque = {
        id: String(s.siguienteEmbarque),
        clienteId: primero.cliente.id,
        direccionId: primero.datos.direccionEntrega.id,
        paqueteria: a.paqueteria,
        comentario: a.comentario,
        facturas: s.pedidos.length,
        fecha: FECHA_DEMO,
        conTraspasos: false,
      };
      return {
        ...s,
        pedidos: s.pedidos.map((x) => ({ ...x, embarqueId: nuevo.id, estado: 'embarcado' })),
        embarques: [...s.embarques, nuevo],
        siguienteEmbarque: s.siguienteEmbarque + 1,
      };
    }
    case 'ligarEmbarqueDivision': {
      if (!s.division || faltanFacturas(s).length > 0 || tareaTerminada(s)) return s;
      if (!embarquesCompatiblesDivision(s).some((e) => e.id === a.embarqueId)) return s;
      return {
        ...s,
        pedidos: s.pedidos.map((x) => ({ ...x, embarqueId: a.embarqueId, estado: 'embarcado' })),
        embarques: s.embarques.map((e) => (e.id === a.embarqueId ? { ...conCambios(e, a), facturas: e.facturas + s.pedidos.length } : e)),
      };
    }
    case 'mandarASucursales':
      return enCurso(s, (x) => ({ ...x, estado: 'en-sucursales' }));
  }
}
