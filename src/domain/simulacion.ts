/**
 * Configuración simulada de la demo: banderas de la sucursal, datos de la tarea y fallas del servidor.
 * Cada escenario (`src/navigation/escenarios.ts`) siembra la suya; la HH real las obtiene de sus servicios.
 * Solo existe para que QA vea en la demo los escenarios que dependen del servidor (SDD
 * 2026-10-26-multipedido-surtido-listado, 2026-11-05-multipedido-surtido-listado-cierre y 2026-10-26-surtido-listado-imagen-familia).
 */
import type { CausaEmpaque, SituacionEmpaque } from './facturacion';

export type FallaBandera = 'conexion' | 'tiempo' | 'sesion';

/**
 * Cómo responde la consulta de una bandera de la ronda (revisión o facturación): responde, falla y queda el último valor
 * guardado en el equipo, o falla sin que el equipo la haya consultado nunca (se trata como apagada).
 */
export type ConsultaBandera = 'responde' | 'falla-con-guardado' | 'falla-sin-guardado';

/**
 * Quién armó la ronda (SDD 2026-10-26-multipedido-surtido-listado · Ronda multipedido V2 en la asignación,
 * clarificación 63): solo la que armó el multipedido V2 es ronda V2. La división de factura por montos
 * (`BndUnificarRondasMontos`), la paquetería de foráneos y la sugerencia a embarques siguen su flujo de hoy.
 */
export type OrigenRonda = 'multipedido-v2' | 'factura-dividida' | 'paqueteria' | 'sugerencia-embarque';

/**
 * Cuándo falla la consulta de los pedidos de la ronda (SDD 2026-10-26-multipedido-surtido-listado · Falla al cargar la
 * ronda, clarificaciones 51 y 65): al mostrar la tarea asignada (se ve como hoy, sin aviso; al aceptar vuelve a
 * consultar y vuelve a fallar) o al aceptar (alerta y la tarea no se toma; el reintento ya responde).
 */
export type FallaConsultaRonda = 'al-mostrar' | 'al-aceptar';

export type Simulacion = {
  /* ---- Sucursal ---- */
  /** `BanderaListadoDeProductosEnHH`: abre el surtido por listado. */
  banderaListado: boolean;
  /** La consulta de `BanderaListadoDeProductosEnHH` falla: se trata como inactiva (alerta global si es de conexión). */
  fallaBanderaListado: FallaBandera | null;
  /** `Bandera_MultipedidoEnHH`: las rondas de varios pedidos se surten como multipedido V2. */
  multipedidoEnHH: boolean;
  /** Cómo falla la consulta de `Bandera_MultipedidoEnHH` (null = responde bien). */
  fallaBanderaMultipedido: FallaBandera | null;
  /** `Bandera_MultipedidoMismoCliente`: "Mismo cliente" en el Detalle de la ronda. */
  mismoCliente: boolean;
  /** `Bandera_AgrupacionFamiliaEnHH`: agrupa el listado por familia. */
  agruparPorFamilia: boolean;
  /** La consulta de `Bandera_AgrupacionFamiliaEnHH` falla: se trata como inactiva. */
  fallaBanderaFamilia: boolean;
  /**
   * El servicio entrega la tarea sin el dato de familia: el listado se ordena como con la agrupación inactiva, sin
   * aviso (imagen-familia · Agrupación por familia · "La tarea llega sin familias", clarificación 20).
   */
  sinDatoFamilia: boolean;
  /** `Bandera_UbicacionesUDN`: sin agrupación por familia, ordena cada sección por ubicación (si no, por código). */
  ubicacionesUDN: boolean;

  /** "Lectura de elementos" de "Tareas de surtido" (preferencia del equipo): solo cuenta en la tarea 31. */
  lecturaElementos: boolean;

  /* ---- Tarea ---- */
  /** Quién armó la ronda (ver `OrigenRonda`). */
  origenRonda: OrigenRonda;
  /** Tipo de tarea: 31 (surtido) o 58. La 58 lee en voz alta aunque la lectura esté apagada. */
  tipoTarea: 31 | 58;
  /** `surtidoEtiquetaUnicaEnabled` de la tarea: los productos con `requiereEU` validan su QR. */
  etiquetaUnica: boolean;
  /** El servicio de etiqueta única encuentra etiquetas con caducidad más próxima que la escaneada (perecederos). */
  etiquetasMasAntiguas: boolean;
  /** La tarea llega sin productos. */
  sinProductos: boolean;
  /**
   * Pedidos cancelados mientras se surte. El listado no se entera hasta finalizar ("Pedido cancelado").
   * SDD 2026-11-05-multipedido-surtido-listado-cierre · Pedido cancelado durante el surtido.
   */
  cancelados: string[];

  /* ---- Servidor ---- */
  /** Milisegundos que tarda en cargar la ronda al abrir el listado (indicador de carga). */
  demoraCarga: number;
  /** Milisegundos que tardan en cargar las imágenes del listado. */
  demoraImagen: number;
  /** El servicio no devuelve los pedidos de la ronda al abrir el listado. */
  fallaCargaRonda: boolean;
  /** Pedido sin contenedor virtual al abrir el listado. */
  sinContenedor: string | null;
  /** Falla la consulta de los pedidos de la ronda (ver `FallaConsultaRonda`). */
  fallaConsultaRonda: FallaConsultaRonda | null;
  /** Pedido que llega sin número de pedido, número de cliente o nombre de cliente al aceptar la ronda. */
  pedidoSinDatos: string | null;
  /** Pedido cuya desvinculación no responde al salir ('*' = el servicio entero no responde). */
  fallaDesvincular: string | null;
  /** Pedido cuyo registro (`FillOrderFull`) falla al finalizar. */
  fallaGuardado: string | null;
  /** Si la falla del guardado es de red o del servidor. */
  tipoFallaGuardado: 'red' | 'servidor';
  /** Cuántas veces falla ese guardado antes de pasar (1 = el primer reintento ya pasa). */
  vecesFallaGuardado: number;
  /** Falla el cierre de la ronda (todos los pedidos ya registrados) la primera vez, por la red. */
  fallaCierreRonda: boolean;
  /** Falla la comprobación de cancelados al intentar finalizar (alerta de error de la app). */
  fallaComprobacionCancelados: boolean;
  /** Otro usuario ya concluyó la ronda en otra HH. */
  concluidaPorOtro: boolean;
  /** Otro usuario concluye la ronda justo antes de registrar este pedido (los anteriores ya se registraron). */
  concluidaAntesDe: string | null;
  /** El registro de la negación falla en este pedido ('*' = el servicio entero): no se niega ninguno. */
  fallaNegar: string | null;
  /** El registro de "Eliminar productos" de la promoción falla en este pedido: la promoción no se niega en ninguno. */
  fallaEliminarPromocion: string | null;
  /** Al sacar un corporativo falla el retiro (`RemoveFromRound`) o el registro del retiro. */
  fallaRetiro: 'retiro' | 'registro' | null;

  /* ---- Revisión de la ronda, tarea 34 (SDD 2026-11-30-revision-multipedido-ronda) ---- */
  /** `Bandera_RevisionIndependienteEnHH`: la revisión independiente de hoy. La ronda la necesita junto con la de abajo. */
  revisionIndependienteEnHH: boolean;
  /**
   * Bandera de revisión multipedido en HH (nombre por definir en el diseño). Solo tiene efecto junto con la de revisión
   * independiente: sin cualquiera de las dos, la tarea de revisión de varios pedidos muestra "Tarea incompleta" como hoy.
   * Con las dos, al finalizar el surtido de la ronda queda cargada su revisión. Encendida por omisión: la demo sigue del
   * surtido a la revisión sin cortes.
   */
  revisionMultipedidoEnHH: boolean;
  /**
   * Consulta de la bandera de revisión multipedido (catalogo-bandera-sucursal · Bandera de revisión multipedido sin
   * consultar): si falla, vale el último valor guardado (`revisionMultipedidoEnHH`) o, si nunca se consultó, apagada.
   */
  consultaBanderaRevisionRonda: ConsultaBandera;
  /** El servicio responde que la orden de la ronda no está surtida ("No es posible iniciar esta tarea"). */
  revisionNoSurtida: boolean;
  /** Pedido cuyo envío de la finalización falla por la red la primera vez ("Tarea incompleta" con "Reintentar"). */
  fallaFinalizarRevision: string | null;
  /** Pedido cuyo envío de la finalización responde con error del servidor la primera vez (se queda en el pedido). */
  errorServidorRevision: string | null;
  /** Pedidos cancelados después del surtido y antes de revisarse: se avisan al llegar a ellos y no se revisan. */
  canceladosRevision: string[];
  /** Pedidos cuya revisión ya se finalizó en Exodus Sucursales: la HH lo avisa al finalizarlos ("Tarea finalizada"). */
  revisionFinalizadaEnSucursales: string[];
  /** Pedido cuya apertura falla la primera vez al pulsar ✓ en el aviso "Continúa con…" (error con "Reintentar"). */
  fallaAbrirSiguienteRevision: string | null;

  /* ---- Empaque de la ronda, tarea 35 (SDD 2026-11-30-empaque-ronda-multipedido) ---- */
  /**
   * `Bandera_FacturacionEnHH`: factura un pedido en la HH. Al cerrar la revisión de la ronda siempre queda cargada su
   * tarea 35; con esta bandera y la de la ronda (abajo) se toma en la HH. Activa por omisión.
   */
  facturacionEnHH: boolean;
  /** Bandera de facturación de la ronda multipedido en HH (nombre por definir): solo vale junto con la de arriba. */
  facturacionRondaEnHH: boolean;
  /** Consulta de la bandera de facturación de la ronda: si falla, último valor guardado o, si nunca se consultó, apagada. */
  consultaBanderaFacturacionRonda: ConsultaBandera;
  /** La tarea 35 ya se terminó en otro sistema ("Tarea finalizada"). */
  facturacionConcluidaEnOtro: boolean;
  /** Pedido cuya generación de factura falla por la red la primera vez. */
  fallaGenerarFactura: string | null;
  /** Pedidos cuya factura se crea pero no se timbra: queda pendiente de timbrar en Exodus Sucursales. */
  facturaSinTimbrar: string[];
  /** Estado de la impresora del proceso "Factura pedidos cliente". */
  impresora: 'conectada' | 'no-configurada' | 'sin-conexion';
  /** Pedido cuya liga al embarque falla la primera vez. */
  fallaLigarEmbarque: string | null;
  /** El usuario no tiene el permiso de facturar de Exodus Sucursales. */
  sinPermisoFacturar: boolean;
  /** Pedido en el que, con la pantalla abierta, le retiran el permiso de facturar (se ve al pulsar "Generar factura"). */
  permisoRetiradoEn: string | null;
  /** Pedidos de cliente cancelados después de la revisión y antes de facturarse. */
  canceladosEmpaque: string[];
  /** Pedidos de cliente retenidos (p. ej. su cliente quedó bloqueado). */
  retenidosEmpaque: string[];
  /** Pedidos (o peticiones) ligados a un embarque desde Exodus Sucursales: id → número de embarque. */
  embarcadosEnSucursales: Record<string, string>;
  /** Pedidos facturados en Exodus Sucursales y todavía sin embarque: id → folio. */
  facturadosEnSucursales: Record<string, string>;
  /** Causa del pedido que ya existe al confirmar la tarea 35 (evaluación de toda la ronda). */
  causaAlConfirmar: Record<string, CausaEmpaque>;
  /** Causa del pedido que aparece al pulsar "Generar factura", a mitad del recorrido. */
  causaAlGenerar: Record<string, CausaEmpaque>;
  /** Peticiones de traspaso que no se pueden empacar en la HH ("La petición no existe o ya fue atendida"). */
  peticionesNoEmpacables: string[];

  /* ---- Pedido dividido, tareas 34 y 35 (SDD 2026-12-02-division-factura-hh) ---- */
  /**
   * Bandera de división de factura en HH (nombre por definir en el diseño). Solo tiene efecto junto con la de cada
   * etapa: `revisionIndependienteEnHH` para revisar y `facturacionEnHH` para facturar y embarcar. Las banderas de la
   * ronda multipedido no aplican al pedido dividido (clarificación 8).
   */
  divisionFacturaEnHH: boolean;
  /** Consulta de la bandera de división: si falla, último valor guardado o, si nunca se consultó, apagada (clarificación 5). */
  consultaBanderaDivision: ConsultaBandera;

  /* ---- Impresión de la factura (SDD 2026-12-02-ajustes-impresion-embarque-hh) ---- */
  /**
   * Configuración de impresión de factura en HH de la sucursal (nombre por definir en el diseño). Solo `apagada` quita
   * la impresión; sin alta o si falla la consulta, la HH imprime como hoy (clarificación 2).
   */
  impresionFactura: ConfigImpresion;

  /* ---- Paquetería del embarque (SDD 2026-12-10-paqueteria-tres-opciones-embarque-hh) ---- */
  /** La sucursal opera Uber (catalogo-bandera-sucursal · Uber y BlueGo por sucursal; nombre por definir en el diseño). */
  operaUber: boolean;
  /** La sucursal opera BlueGo. */
  operaBlueGo: boolean;
  /** Si no se puede consultar qué opera la sucursal, se toma como que no opera ninguno ("Bandera inactiva ante falla"). */
  consultaServiciosEmbarque: 'responde' | 'falla';
};

/** Configuración de impresión de la sucursal: encendida, apagada, sin dar de alta o sin poderse consultar. */
export type ConfigImpresion = 'encendida' | 'apagada' | 'sin-alta' | 'falla-consulta';

/**
 * Sucursal con multipedido V2, listado y agrupación por familia; tarea 31 con "Lectura de elementos" encendida y
 * sin etiqueta única. Lo que la HH manda al servidor no se ve en la demo.
 */
export const SIMULACION_INICIAL: Simulacion = {
  banderaListado: true,
  fallaBanderaListado: null,
  multipedidoEnHH: true,
  fallaBanderaMultipedido: null,
  mismoCliente: true,
  agruparPorFamilia: true,
  fallaBanderaFamilia: false,
  sinDatoFamilia: false,
  ubicacionesUDN: false,
  lecturaElementos: true,
  origenRonda: 'multipedido-v2',
  tipoTarea: 31,
  etiquetaUnica: false,
  etiquetasMasAntiguas: false,
  sinProductos: false,
  cancelados: [],
  demoraCarga: 0,
  demoraImagen: 0,
  fallaCargaRonda: false,
  sinContenedor: null,
  fallaConsultaRonda: null,
  pedidoSinDatos: null,
  fallaDesvincular: null,
  fallaGuardado: null,
  tipoFallaGuardado: 'red',
  vecesFallaGuardado: 1,
  fallaCierreRonda: false,
  fallaComprobacionCancelados: false,
  concluidaPorOtro: false,
  concluidaAntesDe: null,
  fallaNegar: null,
  fallaEliminarPromocion: null,
  fallaRetiro: null,
  revisionIndependienteEnHH: true,
  revisionMultipedidoEnHH: true,
  consultaBanderaRevisionRonda: 'responde',
  revisionNoSurtida: false,
  fallaFinalizarRevision: null,
  errorServidorRevision: null,
  canceladosRevision: [],
  revisionFinalizadaEnSucursales: [],
  fallaAbrirSiguienteRevision: null,
  facturacionEnHH: true,
  facturacionRondaEnHH: true,
  consultaBanderaFacturacionRonda: 'responde',
  facturacionConcluidaEnOtro: false,
  fallaGenerarFactura: null,
  facturaSinTimbrar: [],
  impresora: 'conectada',
  fallaLigarEmbarque: null,
  sinPermisoFacturar: false,
  permisoRetiradoEn: null,
  canceladosEmpaque: [],
  retenidosEmpaque: [],
  embarcadosEnSucursales: {},
  facturadosEnSucursales: {},
  causaAlConfirmar: {},
  causaAlGenerar: {},
  peticionesNoEmpacables: [],
  divisionFacturaEnHH: true,
  consultaBanderaDivision: 'responde',
  impresionFactura: 'encendida',
  operaUber: true,
  operaBlueGo: true,
  consultaServiciosEmbarque: 'responde',
};

/**
 * Fallas de una sola vez del servidor simulado (negar, retirar…): la primera vez fallan y el reintento ya responde,
 * para que QA vea el "puede reintentar" de la spec. Vive fuera de React porque el detalle se desmonta al regresar;
 * recargar la página (o "Reiniciar" el caso) lo vacía.
 */
const fallasConsumidas = new Set<string>();
export function fallaUnaVez(clave: string): boolean {
  if (fallasConsumidas.has(clave)) return false;
  fallasConsumidas.add(clave);
  return true;
}

/** La agrupación por familia aplica si la bandera está activa y su consulta no falló. */
export const agrupaPorFamilia = (s: Simulacion) => s.agruparPorFamilia && !s.fallaBanderaFamilia && !s.sinDatoFamilia;

/**
 * La tarea es una ronda multipedido V2 (SDD 2026-10-26-multipedido-surtido-listado · Ronda multipedido V2 en la
 * asignación): dos o más pedidos, las dos banderas activas y consultadas sin falla, y armada por el multipedido V2.
 * Los balanceos (actividad 58) nunca forman ronda V2 (armado-ronda, clarificación 35).
 */
export const esRondaV2 = (s: Simulacion, pedidos: number) =>
  pedidos > 1 &&
  s.banderaListado &&
  !s.fallaBanderaListado &&
  s.multipedidoEnHH &&
  !s.fallaBanderaMultipedido &&
  s.origenRonda === 'multipedido-v2' &&
  s.tipoTarea === 31;

/** Criterio de orden del listado con las banderas de la sucursal (ver `ordenarListado`). */
export const ordenDelListado = (s: Simulacion) => ({ familia: agrupaPorFamilia(s), ubicaciones: s.ubicacionesUDN });

/**
 * Valor con que la HH decide con una bandera de la ronda (SDD 2026-11-30-revision-multipedido-ronda ·
 * catalogo-bandera-sucursal · Bandera de revisión multipedido sin consultar; 2026-11-30-empaque-ronda-multipedido ·
 * Bandera de facturación de la ronda multipedido): si la consulta falla, el último valor guardado; si nunca se
 * consultó, apagada.
 */
export const banderaEfectiva = (valor: boolean, consulta: ConsultaBandera) => (consulta === 'falla-sin-guardado' ? false : valor);

/**
 * SDD 2026-11-30-revision-multipedido-ronda · asignacion-tarea · Revisión de la ronda multipedido al confirmar / Ronda
 * multipedido sin las dos banderas: la ronda se revisa en la HH solo con la revisión independiente y la de revisión
 * multipedido.
 */
export const revisionDeRondaEnHH = (s: Simulacion) =>
  s.revisionIndependienteEnHH && banderaEfectiva(s.revisionMultipedidoEnHH, s.consultaBanderaRevisionRonda);

/**
 * SDD 2026-11-30-empaque-ronda-multipedido · asignacion-tarea · Empaque de la ronda multipedido al confirmar / Ronda
 * multipedido de empaque sin las dos banderas: con un solo pedido basta `Bandera_FacturacionEnHH`, como hoy.
 */
export const empaqueEnHH = (s: Simulacion, pedidos: number) =>
  s.facturacionEnHH && (pedidos <= 1 || banderaEfectiva(s.facturacionRondaEnHH, s.consultaBanderaFacturacionRonda));

/**
 * Pedido dividido no es ronda multipedido (asignacion-tarea de los dos cambios): solo la ronda que armó el multipedido V2
 * llega a la revisión y al empaque de la ronda. La división de factura por montos la gobierna
 * `2026-12-02-division-factura-hh` (abajo) y nunca se abre como ronda.
 */
export const esRondaMultipedido = (s: Simulacion, pedidos: number) => pedidos > 1 && s.origenRonda === 'multipedido-v2';

/**
 * SDD 2026-12-02-division-factura-hh · catalogo-bandera-sucursal · Bandera de división de factura en HH y
 * asignacion-tarea · Revisión de la división al confirmar / División sin las banderas / Pedido dividido con las banderas
 * de la ronda multipedido: la división se revisa en la HH con la bandera de división (último valor guardado si no se
 * puede consultar) y la revisión independiente; las banderas de la ronda no cuentan.
 */
export const revisionDeDivisionEnHH = (s: Simulacion) =>
  s.revisionIndependienteEnHH && banderaEfectiva(s.divisionFacturaEnHH, s.consultaBanderaDivision);

/** Lo mismo para el empaque (35): la bandera de división y `Bandera_FacturacionEnHH` (por etapas, intent). */
export const empaqueDeDivisionEnHH = (s: Simulacion) => s.facturacionEnHH && banderaEfectiva(s.divisionFacturaEnHH, s.consultaBanderaDivision);

/**
 * SDD 2026-12-02-ajustes-impresion-embarque-hh · catalogo-bandera-sucursal · Configuración de impresión de factura en
 * HH: solo la configuración apagada quita la impresión (selector de copias, impresión al generar y "Reimprimir"); sin
 * alta o sin poderse consultar, la HH imprime como hoy.
 */
export const imprimeFactura = (s: Simulacion) => s.impresionFactura !== 'apagada';

/**
 * SDD paquetería · catalogo-bandera-sucursal · Uber y BlueGo por sucursal: qué servicios ofrece la HH en el embarque.
 */
export const serviciosEmbarque = (s: Simulacion) => ({ uber: s.operaUber, bluego: s.operaBlueGo });

/**
 * SDD paquetería · Uber y BlueGo por sucursal (clarificación 13): si no se puede consultar qué opciones tiene la sucursal,
 * la HH no las toma como apagadas: muestra el aviso con "Reintentar" y no crea el embarque. En la demo la consulta falla
 * la primera vez que se abre la captura del embarque nuevo; al reintentar responde.
 */
export const fallaConsultaServicios = (s: Simulacion) => s.consultaServiciosEmbarque === 'falla' && fallaUnaVez('servicios-embarque');

/** Lo que el servidor simulado sabe de cada pedido del empaque de la ronda. */
export const situacionEmpaque = (s: Simulacion): SituacionEmpaque => ({
  cancelados: s.canceladosEmpaque,
  retenidos: s.retenidosEmpaque,
  embarcadosEnSucursales: s.embarcadosEnSucursales,
  facturadosEnSucursales: s.facturadosEnSucursales,
  causaAlConfirmar: s.causaAlConfirmar,
  causaAlGenerar: s.causaAlGenerar,
  peticionesNoEmpacables: s.peticionesNoEmpacables,
  sinPermiso: s.sinPermisoFacturar,
});
