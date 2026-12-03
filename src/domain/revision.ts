/**
 * Revisión de la ronda multipedido en la HH (tarea 34). Fuente: SDD `2026-11-30-revision-multipedido-ronda` de
 * exodus-gtm-pwa (`revision-surtido`, `asignacion-tarea`, `catalogo-bandera-sucursal`). Las leyendas
 * `SDD revisión · <Requirement>` marcan cada punto.
 *
 * Principio (preámbulo de `revision-surtido`): cada pedido de la ronda se revisa **de forma individual** con las reglas
 * de la revisión independiente de hoy (tarea 34, `AssortmentCheck` de exodus-gtm-pwa y Figma "🔎 Revisión -
 * Independiente"), uno por uno y en el orden de sus letras (A, B, C). Lo que se escanea en un pedido cuenta solo para él.
 *
 * Pura: decide y calcula; las pantallas despachan y avisan.
 */
import { leerCodigo } from './codigos';
import { letraDe, type Cliente, type Promocion, type Ronda, type SucursalDestino } from './ronda';

/** Negación del gestor de discrepancias: "Negar" (no se revisó nada) o "Marcar parcialidad" (se revisó una parte). */
export type Negacion = { tipo: 'negado' | 'parcialidad'; motivo: string };

export type PartidaRevision = {
  codigo: string;
  descripcion: string;
  imagen: string;
  /** Lo que se surtió en la ronda para este pedido: es lo que se revisa. */
  surtido: number;
  revisado: number;
  /**
   * Revisión simplificada (contador en vez de escaneo). La decide el servidor; en la demo, los misceláneos del
   * surtido (`revisionSimplificada` en `IAssortmentCheckProduct`).
   */
  simplificada: boolean;
  promocion: Promocion | null;
  negacion: Negacion | null;
};

/**
 * - `pendiente`: por revisar en la HH.
 * - `revisado`: se finalizó en la HH.
 * - `retirado`: corporativo incompleto sacado de la ronda.
 * - `cancelado`: se canceló después del surtido y antes de revisarse.
 * - `negado`: se negaron todas sus piezas en la revisión; el pedido y su tarea se cancelaron.
 * - `externo`: su revisión se finalizó en Exodus Sucursales.
 */
export type EstadoPedidoRevision = 'pendiente' | 'revisado' | 'retirado' | 'cancelado' | 'negado' | 'externo';

export type PedidoRevision = {
  id: string;
  /** Letra del contenedor que fijó el surtido: no cambia aunque otro pedido no entre a la revisión. */
  letra: string;
  cliente: Cliente;
  corporativoOC: boolean;
  /** Petición de traspaso: se revisa como un pedido más (SDD revisión · Petición de traspaso en la revisión de la ronda). */
  traspaso: boolean;
  /** Sucursal destino de la petición de traspaso. */
  destino: SucursalDestino | null;
  partidas: PartidaRevision[];
  estado: EstadoPedidoRevision;
};

export type RevisionState = {
  rondaId: string;
  pedidos: PedidoRevision[];
  /**
   * Pedido dividido (división de factura, SDD 2026-12-02-division-factura-hh): sus pedidos se revisan juntos en una sola
   * ventana y nunca como ronda (ver `vistaDivision`). Sin el campo, es una ronda o un pedido solo.
   */
  division?: boolean;
};

/**
 * SDD revisión · Recorrido de la ronda multipedido: la revisión sale de lo que se surtió. Entran los pedidos de la ronda
 * en su orden (los retirados durante el surtido ya no están en ella) con las partidas que tienen piezas surtidas; un
 * pedido negado por completo en el surtido no entra.
 */
export function revisionDesdeRonda(r: Ronda): RevisionState {
  const pedidos: PedidoRevision[] = [];
  r.pedidos.forEach((p, i) => {
    const partidas = p.partidas
      .filter((x) => !x.motivoNegacion && x.surtido > 0)
      .map<PartidaRevision>((x) => ({
        codigo: x.codigo,
        descripcion: x.descripcion,
        imagen: x.imagen,
        surtido: x.surtido,
        revisado: 0,
        simplificada: x.miscelaneo,
        promocion: x.promocion,
        negacion: null,
      }));
    if (partidas.length === 0) return;
    pedidos.push({
      id: p.id,
      letra: letraDe(r, i),
      cliente: p.cliente,
      corporativoOC: !!p.corporativoOC,
      traspaso: !!p.traspaso,
      destino: p.destino ?? null,
      partidas,
      estado: 'pendiente',
    });
  });
  return { rondaId: r.id, pedidos };
}

/**
 * SDD división · Revisión de la división al confirmar: la tarea de revisión de un pedido dividido trae todos sus pedidos
 * (mismo cliente y misma dirección de entrega). Se arma como la de una ronda y se marca como división.
 */
export function revisionDeDivision(r: Ronda): RevisionState {
  return { ...revisionDesdeRonda(r), division: true };
}

/* ------------------------------------------------------------------ *
 * Vistas
 * ------------------------------------------------------------------ */

/**
 * SDD división · Revisión de la división en una sola ventana: una sola lista con los productos de todos los pedidos, como
 * si fuera un solo pedido. Un código que está en varios pedidos aparece una vez con la cantidad total (surtida y
 * revisada). El "pedido" que se ve lleva el folio de la tarea; sin corporativo ni negaciones (Sin negar mercancía en la
 * división).
 */
export function vistaDivision(s: RevisionState): PedidoRevision {
  const porCodigo = new Map<string, PartidaRevision>();
  for (const p of s.pedidos) {
    for (const x of p.partidas) {
      const previa = porCodigo.get(x.codigo);
      porCodigo.set(
        x.codigo,
        previa ? { ...previa, surtido: previa.surtido + x.surtido, revisado: previa.revisado + x.revisado } : { ...x, negacion: null },
      );
    }
  }
  const primero = s.pedidos[0];
  return {
    id: s.rondaId,
    letra: '',
    cliente: primero?.cliente ?? { id: '', nombre: '' },
    corporativoOC: false,
    traspaso: false,
    destino: null,
    partidas: [...porCodigo.values()],
    estado: s.pedidos.every((p) => p.estado === 'revisado') ? 'revisado' : 'pendiente',
  };
}

/** Lo que se revisa en pantalla: la división completa o, en una ronda o un pedido solo, el pedido en curso. */
export function pedidoEnPantalla(s: RevisionState): PedidoRevision | null {
  if (s.division) return s.pedidos.some((p) => p.estado === 'pendiente') ? vistaDivision(s) : null;
  return pedidoEnCurso(s);
}

/** Indicación provisional de la spec: "División de factura · 3 pedidos". */
export const textoDivision = (s: RevisionState) => `División de factura · ${s.pedidos.length} pedidos`;

/** Folios de la división para "Avance de la revisión": "Pedidos 2001, 2002 y 2003". */
export function pedidosDeDivision(s: RevisionState): string {
  const ids = s.pedidos.map((p) => p.id);
  return ids.length > 1 ? `Pedidos ${ids.slice(0, -1).join(', ')} y ${ids[ids.length - 1]}` : `Pedido ${ids[0] ?? ''}`;
}

/** SDD revisión · Retomar la revisión de la ronda: el pedido en curso es el primer pendiente. */
export function pedidoEnCursoIdx(s: RevisionState): number {
  return s.pedidos.findIndex((p) => p.estado === 'pendiente');
}

export function pedidoEnCurso(s: RevisionState): PedidoRevision | null {
  const i = pedidoEnCursoIdx(s);
  return i >= 0 ? s.pedidos[i] : null;
}

/**
 * SDD revisión · Indicador de la ronda: *N* cuenta solo los pedidos que se revisan en la HH (pendientes y finalizados
 * en la HH); no cuenta los cancelados, los negados por completo, los sacados como corporativos ni los finalizados en
 * Exodus Sucursales. *n* es la posición del pedido entre los que cuentan.
 */
export const cuentaEnIndicador = (p: PedidoRevision) => p.estado === 'pendiente' || p.estado === 'revisado';

/** "Pedido n de N" del pedido indicado (por omisión, el que está en curso). */
export function indicador(s: RevisionState, pedidoId?: string): { n: number; total: number } {
  const cuentan = s.pedidos.filter(cuentaEnIndicador);
  const id = pedidoId ?? pedidoEnCurso(s)?.id;
  const i = cuentan.findIndex((p) => p.id === id);
  return { n: i >= 0 ? i + 1 : cuentan.length, total: cuentan.length };
}

export const pedidosPendientes = (s: RevisionState) => s.pedidos.filter((p) => p.estado === 'pendiente');

export type EstadoRevisionPartida = 'sin-revisar' | 'parcial' | 'completo';

/** Chip de "Revisado": amarillo sin revisar, azul parcial, verde completo (`QuantityProgress` de la app). */
export function estadoRevision(p: PartidaRevision): EstadoRevisionPartida {
  if (p.revisado <= 0) return 'sin-revisar';
  return p.revisado >= p.surtido ? 'completo' : 'parcial';
}

const ORDEN: Record<EstadoRevisionPartida, number> = { parcial: 0, 'sin-revisar': 1, completo: 2 };

/** Orden de la lista de hoy: parciales, luego sin revisar, luego completos; dentro de cada grupo, por código. */
export function ordenarPartidas(ps: PartidaRevision[]): PartidaRevision[] {
  return [...ps].sort((a, b) => ORDEN[estadoRevision(a)] - ORDEN[estadoRevision(b)] || Number(a.codigo) - Number(b.codigo));
}

/** % de piezas revisadas sobre surtidas (solo llega a 100 cuando todo está revisado). */
export function avance(p: PedidoRevision): number {
  const surtido = p.partidas.reduce((n, x) => n + x.surtido, 0);
  const revisado = p.partidas.reduce((n, x) => n + Math.min(x.revisado, x.surtido), 0);
  return surtido === 0 ? 0 : Math.floor((revisado / surtido) * 100);
}

export const pedidoRevisadoCompleto = (p: PedidoRevision) => p.partidas.every((x) => x.revisado >= x.surtido);

/**
 * SDD revisión · Pedido de la ronda negado por completo en la revisión: todas sus piezas negadas (ninguna revisada y
 * todas con negación). Al finalizarlo, el pedido y su tarea se cancelan y la ronda sigue con los demás.
 */
export const pedidoNegadoCompleto = (p: PedidoRevision) => p.partidas.every((x) => x.revisado === 0 && x.negacion !== null);

/* ------------------------------------------------------------------ *
 * Llegar al siguiente pedido
 * ------------------------------------------------------------------ */

export type Llegada = {
  estado: RevisionState;
  /** Pedidos cancelados después del surtido que se encontraron antes del siguiente, en su orden (cada uno con su aviso). */
  cancelados: PedidoRevision[];
  /** El siguiente pedido que sí se revisa, o null si ya no queda ninguno. */
  siguiente: PedidoRevision | null;
};

/**
 * SDD revisión · Pedido de la ronda cancelado: al llegar a un pedido pendiente que se canceló después del surtido (al
 * abrir o retomar la ronda, o después del aviso del pedido anterior), la HH lo avisa, no abre su revisión y el
 * indicador se recalcula sin él. "Continúa con" nombra siempre el siguiente que sí se revisa.
 */
export function llegarAlSiguiente(s: RevisionState, canceladosEnServidor: string[]): Llegada {
  const cancelados: PedidoRevision[] = [];
  let estado = s;
  for (;;) {
    const p = pedidoEnCurso(estado);
    if (!p || !canceladosEnServidor.includes(p.id)) return { estado, cancelados, siguiente: p };
    const marcado: PedidoRevision = { ...p, estado: 'cancelado' };
    cancelados.push(marcado);
    estado = { ...estado, pedidos: estado.pedidos.map((x) => (x.id === p.id ? marcado : x)) };
  }
}

/** Aviso de la ronda que se confirma con ✓ antes de abrir el siguiente pedido (o de terminar la ronda). */
export type AvisoRevision = { tipo: 'revisado' | 'negado' | 'retirado' | 'cancelado'; pedido: PedidoRevision };

export type PasoRevision = { estado: RevisionState; avisos: AvisoRevision[]; siguiente: PedidoRevision | null };

/**
 * Lo que ve el usuario después de cerrar un pedido de la ronda (el estado ya trae el pedido finalizado o retirado):
 * - SDD revisión · Paso al siguiente pedido de la ronda: "Pedido <letra> revisado" con "Continúa con…", solo si queda
 *   otro pedido; en el último aplica "Resultado de la finalización" ("Revisión finalizada").
 * - SDD revisión · Pedido de la ronda negado por completo en la revisión: "Pedido <letra> cancelado" con "Continúa con…".
 * - SDD revisión · Pedido corporativo retirado: "Pedido retirado de la ronda" y, al cerrarlo, el siguiente pendiente.
 * - SDD revisión · Pedido de la ronda cancelado: después, un aviso por cada pedido cancelado que se encuentre.
 */
export function despuesDeCerrar(s: RevisionState, cerrado: PedidoRevision, canceladosEnServidor: string[]): PasoRevision {
  const ll = llegarAlSiguiente(s, canceladosEnServidor);
  const avisos: AvisoRevision[] = [];
  if (cerrado.estado === 'retirado') avisos.push({ tipo: 'retirado', pedido: cerrado });
  else if (cerrado.estado === 'negado') avisos.push({ tipo: 'negado', pedido: cerrado });
  // Si después solo quedan cancelados, igual sale "Pedido <letra> revisado", sin "Continúa con" (Producto, 2026-12-03).
  else if (ll.siguiente || ll.cancelados.length > 0) avisos.push({ tipo: 'revisado', pedido: cerrado });
  avisos.push(...ll.cancelados.map<AvisoRevision>((p) => ({ tipo: 'cancelado', pedido: p })));
  return { estado: ll.estado, avisos, siguiente: ll.siguiente };
}

/** SDD revisión · Pedido de la ronda cancelado: al abrir o retomar la ronda, el primer pendiente cancelado se avisa. */
export function alAbrirRevision(s: RevisionState, canceladosEnServidor: string[]): PasoRevision {
  const ll = llegarAlSiguiente(s, canceladosEnServidor);
  return { estado: ll.estado, avisos: ll.cancelados.map((p) => ({ tipo: 'cancelado', pedido: p })), siguiente: ll.siguiente };
}

/** Lo que dice "Continúa con…" de un pedido de la revisión (la petición de traspaso lleva su sucursal destino). */
export const detalleRevision = (p: PedidoRevision) => (p.traspaso ? `Sucursal ${p.destino?.id ?? ''}` : p.cliente.nombre);

/**
 * SDD revisión · Pedido de la ronda finalizado en Exodus Sucursales: al regresar a Asignación de tareas, la HH sabe qué
 * pedidos pendientes ya se finalizaron allá y deja de contarlos.
 */
export function marcarFinalizadosEnSucursales(s: RevisionState, ids: string[]): RevisionState {
  return { ...s, pedidos: s.pedidos.map((p) => (p.estado === 'pendiente' && ids.includes(p.id) ? { ...p, estado: 'externo' } : p)) };
}

/* ------------------------------------------------------------------ *
 * Lector
 * ------------------------------------------------------------------ */

export type ResultadoLecturaRevision =
  | { tipo: 'invalido' }
  | { tipo: 'incorrecto'; codigo: string }
  | { tipo: 'simplificada'; codigo: string }
  | { tipo: 'manual'; codigo: string }
  | { tipo: 'cantidad-invalida'; codigo: string }
  | { tipo: 'sobrante'; codigo: string }
  | { tipo: 'ok'; codigo: string; cantidad: number };

/**
 * Validaciones del escaneo en el orden de la app (`AssortmentCheckController`). SDD revisión · Producto de otro pedido
 * de la ronda: el producto se busca **solo en el pedido en curso**; un código de otro pedido de la ronda es "Producto
 * incorrecto" y no cambia lo revisado de ninguno. Un código de 7 dígitos es tecleado (sin cantidad): "Ingreso manual no
 * permitido", salvo en la simplificada.
 */
export function evaluarLectura(p: PedidoRevision, valor: string): ResultadoLecturaRevision {
  const l = leerCodigo(valor);
  if (l.tipo === 'invalido') return { tipo: 'invalido' };
  const partida = p.partidas.find((x) => x.codigo === l.codigo);
  if (!partida) return { tipo: 'incorrecto', codigo: l.codigo };
  if (partida.simplificada) return { tipo: 'simplificada', codigo: l.codigo };
  if (l.tipo === 'codigo') return { tipo: 'manual', codigo: l.codigo };
  if (l.cantidad <= 0) return { tipo: 'cantidad-invalida', codigo: l.codigo };
  if (partida.revisado + l.cantidad > partida.surtido) return { tipo: 'sobrante', codigo: l.codigo };
  return { tipo: 'ok', codigo: l.codigo, cantidad: l.cantidad };
}

/** Avisos de la lectura con los textos de `es.ts` de la app (sin las negritas `**`, que el toast no pinta). */
export const AVISOS_REVISION: Record<Exclude<ResultadoLecturaRevision['tipo'], 'ok' | 'simplificada'>, { title: string; message: string }> = {
  invalido: { title: 'Código inválido', message: 'El código de barras capturado no es válido.' },
  incorrecto: { title: 'Producto incorrecto', message: 'El producto escaneado no pertenece a este pedido.' },
  manual: { title: 'Ingreso manual no permitido', message: 'Ingreso manual no permitido para este producto. Escanea la etiqueta.' },
  'cantidad-invalida': {
    title: 'Cantidad inválida',
    message: 'No es posible revisar un producto con cantidad cero. Por favor, ingresa una cantidad mayor.',
  },
  sobrante: {
    title: 'Escaneo sobrante',
    message: 'La cantidad ingresada es mayor a la cantidad surtida. Por favor, ingresa una cantidad menor.',
  },
};

/* ------------------------------------------------------------------ *
 * Finalizar
 * ------------------------------------------------------------------ */

export type CodigoPromocion = { codigo: string; revisado: number; surtido: number };

export type PasoFinalizar =
  | { tipo: 'corporativo' }
  | { tipo: 'promocion'; codigos: CodigoPromocion[] }
  | { tipo: 'discrepancias'; codigos: string[] }
  | { tipo: 'confirmar'; sinDiferencias: boolean };

/** Partidas con diferencia que todavía no se negaron, por código ascendente (gestor de discrepancias). */
export function codigosConDiferencia(p: PedidoRevision): string[] {
  return p.partidas
    .filter((x) => x.revisado < x.surtido && !x.negacion)
    .map((x) => x.codigo)
    .sort((a, b) => Number(a) - Number(b));
}

/**
 * Lo que sale al pedir finalizar, en el orden de la app: corporativo incompleto → promoción incompleta (solo con los
 * productos del pedido) → discrepancias → confirmación.
 */
export function pasoFinalizar(p: PedidoRevision): PasoFinalizar {
  const incompleto = p.partidas.some((x) => x.revisado < x.surtido);
  if (p.corporativoOC && incompleto) return { tipo: 'corporativo' };
  const promosIncompletas = new Set(p.partidas.filter((x) => x.promocion && x.revisado < x.surtido).map((x) => x.promocion!.id));
  if (promosIncompletas.size > 0) {
    const codigos = p.partidas
      .filter((x) => x.promocion && promosIncompletas.has(x.promocion.id))
      .map((x) => ({ codigo: x.codigo, revisado: x.revisado, surtido: x.surtido }));
    return { tipo: 'promocion', codigos };
  }
  const diferencias = codigosConDiferencia(p);
  if (diferencias.length > 0) return { tipo: 'discrepancias', codigos: diferencias };
  return { tipo: 'confirmar', sinDiferencias: p.partidas.every((x) => !x.negacion) };
}

/* ------------------------------------------------------------------ *
 * Reducer (todas las acciones son sobre el pedido en curso)
 * ------------------------------------------------------------------ */

export type RevisionAction =
  | { type: 'cargar'; estado: RevisionState }
  /** Escaneo válido: suma la cantidad de la etiqueta. */
  | { type: 'sumar'; codigo: string; cantidad: number }
  /** Simplificada o detalle: fija la cantidad revisada (0 = cancelar la revisión del producto). */
  | { type: 'fijar'; codigo: string; cantidad: number }
  | { type: 'negar'; codigo: string; negacion: Negacion }
  /** "¿Regresar a revisión?": se restablecen los productos negados. */
  | { type: 'quitarNegaciones' }
  /** Envío exitoso: el pedido queda revisado o, si todas sus piezas se negaron, cancelado (`negado`). */
  | { type: 'finalizarPedido' }
  /** Corporativo incompleto que se saca de la ronda. */
  | { type: 'retirarPedido' }
  /** SDD revisión · Retomar la revisión de la ronda: salir a mitad del pedido descarta su avance, como hoy. */
  | { type: 'descartarAvance' };

function enCurso(s: RevisionState, fn: (p: PedidoRevision) => PedidoRevision): RevisionState {
  const i = pedidoEnCursoIdx(s);
  if (i < 0) return s;
  return { ...s, pedidos: s.pedidos.map((p, j) => (j === i ? fn(p) : p)) };
}

const conPartida = (codigo: string, fn: (x: PartidaRevision) => PartidaRevision) => (p: PedidoRevision): PedidoRevision => ({
  ...p,
  partidas: p.partidas.map((x) => (x.codigo === codigo ? fn(x) : x)),
});

/**
 * Reparte lo revisado de un código entre los pedidos de la división, en su orden y hasta lo surtido de cada uno. Solo se
 * ve la suma (clarificación 4); como no se puede negar mercancía, la división se finaliza completa y el reparto no
 * cambia el monto de ninguna factura.
 */
function repartir(s: RevisionState, codigo: string, total: number): RevisionState {
  let resto = Math.max(0, total);
  return {
    ...s,
    pedidos: s.pedidos.map((p) => ({
      ...p,
      partidas: p.partidas.map((x) => {
        if (x.codigo !== codigo) return x;
        const revisado = Math.min(x.surtido, resto);
        resto -= revisado;
        return { ...x, revisado, negacion: null };
      }),
    })),
  };
}

/**
 * Acciones sobre la división (SDD 2026-12-02-division-factura-hh · revision-surtido):
 * - Revisión de la división en una sola ventana: escanear o fijar actúa sobre la cantidad sumada del código.
 * - Sin negar mercancía en la división: negar, regresar negaciones y sacar un corporativo no aplican.
 * - Finalizar la revisión de la división: todos sus pedidos quedan revisados en un solo paso.
 * - Salir y retomar la revisión de la división: salir pierde el avance de toda la división, como hoy.
 */
function divisionReducer(s: RevisionState, a: RevisionAction): RevisionState {
  const revisadoDe = (codigo: string) => vistaDivision(s).partidas.find((x) => x.codigo === codigo)?.revisado ?? 0;
  switch (a.type) {
    case 'cargar':
      return a.estado;
    case 'sumar':
      return repartir(s, a.codigo, revisadoDe(a.codigo) + a.cantidad);
    case 'fijar':
      return repartir(s, a.codigo, a.cantidad);
    case 'finalizarPedido':
      return { ...s, pedidos: s.pedidos.map((p) => (p.estado === 'pendiente' ? { ...p, estado: 'revisado' } : p)) };
    case 'descartarAvance':
      return { ...s, pedidos: s.pedidos.map((p) => ({ ...p, partidas: p.partidas.map((x) => ({ ...x, revisado: 0, negacion: null })) })) };
    case 'negar':
    case 'quitarNegaciones':
    case 'retirarPedido':
      return s;
  }
}

export function revisionReducer(s: RevisionState, a: RevisionAction): RevisionState {
  if (s.division) return divisionReducer(s, a);
  switch (a.type) {
    case 'cargar':
      return a.estado;
    case 'sumar':
      return enCurso(s, conPartida(a.codigo, (x) => ({ ...x, revisado: Math.min(x.surtido, x.revisado + a.cantidad) })));
    case 'fijar':
      return enCurso(s, conPartida(a.codigo, (x) => ({ ...x, revisado: Math.max(0, Math.min(x.surtido, a.cantidad)), negacion: null })));
    case 'negar':
      return enCurso(s, conPartida(a.codigo, (x) => ({ ...x, negacion: a.negacion })));
    case 'quitarNegaciones':
      return enCurso(s, (p) => ({ ...p, partidas: p.partidas.map((x) => ({ ...x, negacion: null })) }));
    case 'finalizarPedido':
      return enCurso(s, (p) => ({ ...p, estado: pedidoNegadoCompleto(p) ? 'negado' : 'revisado' }));
    case 'retirarPedido':
      return enCurso(s, (p) => ({ ...p, estado: 'retirado' }));
    case 'descartarAvance':
      return enCurso(s, (p) => ({ ...p, partidas: p.partidas.map((x) => ({ ...x, revisado: 0, negacion: null })) }));
  }
}
