/**
 * Empaque de un pedido o de la petición de traspaso de la ronda (tarea 35). Fuente: SDD 2026-11-30-empaque-ronda-multipedido
 * (empacar-pedido y embarque-pedido), que aplica tal cual a cada pedido las reglas de `2026-10-27-empacar-pedido` y a la
 * petición las de `2026-10-27-empacar-traspaso`.
 *
 * - Pedido de cliente: "Datos de la factura" (Figma "🧾 Facturación" 3841:818 · 6004:6726 · 6004:6594 · 6004:7618) y
 *   embarque ("🚚 Embarque" 6157:11770 / 6157:1645). Base: `DatosFactura` del prototipo "Solicitud anticipada Uber" y
 *   `BillingTaskScreen` de exodus-gtm-pwa (release/2.14.0). La factura sin timbrar no se reintenta en la HH.
 * - Petición de traspaso: "Datos del traspaso" con "Generar traspaso", sin factura; embarque de transporte interno.
 *
 * Lo nuevo de la ronda: el indicador "Ronda · Pedido n de N" con la letra (N recalculado), el aviso "Continúa con…" entre
 * pedidos, los pedidos que se saltan (cancelado, retenido, embarcado en Exodus Sucursales), la causa que aparece a mitad
 * del recorrido (el pedido queda para Exodus Sucursales y se sigue con el siguiente), el permiso retirado y el cierre
 * con o sin "Factura y embarque finalizados".
 *
 * SDD 2026-12-02-ajustes-impresion-embarque-hh (pedido solo y ronda): con la impresión de factura apagada en la sucursal
 * no hay selector de copias ni "Reimprimir" y la factura no se imprime, pero los avisos de impresora siguen como hoy; en
 * "Agregar existente" los compatibles van del más viejo al más nuevo y la paquetería y el comentario se pueden cambiar y
 * se guardan al confirmar.
 */
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import idCard from '@assets/icons/id-card.svg';
import listAlt from '@assets/icons/list-alt.svg';
import receiptLong from '@assets/icons/receipt-long.svg';
import personIcon from '@assets/icons/person.svg';
import ordersIcon from '@assets/icons/orders.svg';
import locationOn from '@assets/icons/location-on.svg';
import handPackage from '@assets/icons/hand-package.svg';
import printIcon24 from '@assets/icons/print-24.svg';
import loading from '@assets/icons/loading-indicator.svg';
import stepperMenos from '@assets/icons/stepper-menos.svg';
import stepperMas from '@assets/icons/stepper-mas.svg';
import { AppHeader } from '@ds/components/organisms/AppHeader/AppHeader';
import { ContentPanel } from '@ds/components/organisms/ContentPanel/ContentPanel';
import { BottomBar } from '@ds/components/organisms/BottomBar/BottomBar';
import { Button } from '@ds/components/atoms/Button/Button';
import { Stepper } from '@ds/components/atoms/Stepper/Stepper';
import { FloatingLabelInput } from '@ds/components/molecules/FloatingLabelInput/FloatingLabelInput';
import {
  TEXTO_CAUSA,
  alGenerar,
  embarqueDe,
  embarquesCompatibles,
  facturacionReducer,
  indicador,
  llegar,
  pedidoEnCurso,
  siguientePaso,
  tareaTerminada,
  type CausaEmpaque,
  type Embarque,
  type FacturacionState,
  type PedidoFacturacion,
  opcionesPaqueteria,
} from '../../domain/facturacion';
import { fallaConsultaServicios, fallaUnaVez, imprimeFactura, serviciosEmbarque, situacionEmpaque, type Simulacion } from '../../domain/simulacion';
import { sonar } from '../../domain/sonidos';
import { EMPLEADO_FACTURA } from '../../mocks/facturacion';
import { useStore, type ToastData } from '../../store/AppStore';
import { ContenedorLetra } from '../surtido/Contenedores';
import { AvisoModal, TextoAviso } from '../surtido/overlays/Avisos';
import {
  AgregarEmbarqueEleccionModal,
  AgregarEmbarqueSelectorModal,
  AvisoEmpaqueModal,
  EmbarqueCreadoModal,
  FacturaAgregadaModal,
  FacturaSinTimbrarModal,
  NuevoEmbarqueModal,
  NuevoEmbarqueTraspasoModal,
  OpcionesNoConsultadasModal,
  TraspasoCreadoModal,
  type AvisoPaso,
  type CambiosEmbarque,
} from './FacturacionModals';
import revision from '../revision/Revision.module.css';
import styles from './DatosFactura.module.css';

type Proceso = 'generando' | 'generando-traspaso' | null;

type Overlay =
  | { k: 'sinTimbrar'; folio: string }
  | { k: 'traspasoCreado'; numero: string }
  | { k: 'eleccion' }
  | { k: 'nuevo'; hayActivos: boolean }
  | { k: 'nuevoTraspaso' }
  /** No se pudo consultar qué opciones de paquetería tiene la sucursal: "Reintentar" vuelve a abrir la captura. */
  | { k: 'opcionesFalla'; hayActivos: boolean }
  | { k: 'selector' }
  | { k: 'creado'; embarqueId: string }
  | { k: 'agregada'; embarqueId: string }
  /** Avisos en fila; al terminar se llega a `siguiente` o, sin siguiente, se queda en la pantalla o regresa a la asignación. */
  | { k: 'avisos'; lista: AvisoPaso[]; idx: number; siguiente: PedidoFacturacion | null; sinSiguiente: 'quedarse' | 'asignacion' }
  /** Causa que apareció al pulsar "Generar factura": el pedido queda para Exodus Sucursales y se sigue con el siguiente. */
  | { k: 'causa'; causa: CausaEmpaque; estado: FacturacionState }
  | { k: 'sin-permiso' };

const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

export const TOAST_ERROR_FACTURA: Omit<ToastData, 'id'> = {
  kind: 'error',
  title: 'Error al generar la factura',
  message: 'Podría ser la conexión a internet, acercate al Wi-Fi de tu sucursal e inténtalo nuevamente.',
};

/**
 * Toast de impresión según la impresora del proceso "Factura pedidos cliente". SDD ajustes · Avisos de impresora con la
 * impresión apagada: los avisos de impresora no configurada o sin conexión salen como hoy; con la impresión apagada no
 * se manda nada a imprimir y solo se confirma que la factura se generó.
 */
export function toastImpresion(sim: Simulacion, mensajeOk: string, varias = false): Omit<ToastData, 'id'> {
  if (sim.impresora === 'no-configurada') {
    return { kind: 'warning', title: 'Impresora no configurada', message: 'No podrás imprimir hasta que asignes una impresora a este proceso.' };
  }
  if (sim.impresora === 'sin-conexion') {
    return {
      kind: 'error',
      title: 'Impresora sin conexión',
      message: 'No se pudo conectar con la impresora. Verifica que esté encendida y conectada a la red, e intenta de nuevo.',
    };
  }
  if (!imprimeFactura(sim)) return { kind: 'success', title: varias ? 'Facturas generadas' : 'Factura generada', message: mensajeOk };
  // Pedido dividido: varias facturas, el aviso va en plural (Producto, 2026-12-03).
  return { kind: 'success', title: varias ? 'Imprimiendo facturas' : 'Imprimiendo factura', message: mensajeOk };
}

export function FacturacionPedido() {
  const navigate = useNavigate();
  const { facturacion, dispatchFacturacion, terminarFacturacion, mostrarToast, simulacion } = useStore();
  const sit = situacionEmpaque(simulacion);
  // El pedido que se muestra no cambia al ligarlo al embarque: avanza hasta confirmar el aviso de paso.
  const [pedidoId, setPedidoId] = useState<string | null>(() => {
    if (!facturacion) return null;
    return (pedidoEnCurso(facturacion) ?? facturacion.pedidos[facturacion.pedidos.length - 1])?.id ?? null;
  });
  const [proceso, setProceso] = useState<Proceso>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [copias, setCopias] = useState(1);

  const pedido = facturacion?.pedidos.find((p) => p.id === pedidoId) ?? null;
  if (!facturacion || !pedido) return <Navigate to="/tareas" replace />;

  const enRonda = facturacion.pedidos.length > 1;
  const { n, total } = indicador(facturacion, pedido.id);
  const traspaso = pedido.tipo === 'traspaso';
  const factura = pedido.factura;
  const conDocumento = traspaso ? !!pedido.traspaso : !!factura;
  const embarque = embarqueDe(facturacion, pedido.embarqueId);
  const compatibles = embarquesCompatibles(facturacion, pedido);
  const terminado = pedido.estado === 'embarcado';
  // SDD ajustes · Impresión apagada por sucursal: sin selector de copias ni "Reimprimir".
  const imprime = imprimeFactura(simulacion);
  // SDD paquetería · Opciones de paquetería del embarque nuevo (Uber y BlueGo donde la sucursal los opera).
  const opciones = opcionesPaqueteria(serviciosEmbarque(simulacion));
  // En un pedido intermedio no hay "Regresar a tareas": el aviso de paso abre el siguiente.
  const esElUltimo = terminado && !pedidoEnCurso(facturacion);

  const imprimir = (mensajeOk: string) => {
    const t = toastImpresion(simulacion, mensajeOk);
    sonar(t.kind === 'success' ? 'ok' : 'error');
    mostrarToast(t);
  };

  /** empacar-pedido base · Pedido empacado a la vez en Exodus Sucursales: "Tarea finalizada" y al menú; la tarea sigue. */
  const tareaFinalizada = () => {
    sonar('ok');
    mostrarToast({
      kind: 'success',
      title: 'Tarea finalizada',
      message: traspaso ? 'Ya se empacó y embarcó la petición desde otro sistema.' : 'Ya se facturó y embarcó el pedido correctamente desde otro sistema.',
    });
    navigate('/tareas');
  };

  /** Llega a lo siguiente después de los avisos (SDD empaque · Petición que no se puede empacar / sin permiso). */
  const irA = (p: PedidoFacturacion, estado: FacturacionState): void => {
    const ll = llegar(p, sit);
    if (ll.tipo === 'sin-permiso') {
      sonar('error');
      return setOverlay({ k: 'sin-permiso' });
    }
    if (ll.tipo === 'causa') {
      const despues = facturacionReducer(estado, { type: 'mandarASucursales' });
      dispatchFacturacion({ type: 'cargar', estado: despues });
      sonar('error');
      return seguirDespuesDe(despues, [{ tipo: 'causa', pedido: p, causa: ll.causa }]);
    }
    setOverlay(null);
    setCopias(1);
    setPedidoId(p.id);
  };

  /** Después de dejar un pedido para Exodus Sucursales: su aviso, el siguiente o, si no queda nada, a la asignación. */
  const seguirDespuesDe = (estado: FacturacionState, previos: AvisoPaso[]): void => {
    const r = siguientePaso(estado, sit);
    dispatchFacturacion({ type: 'cargar', estado: r.estado });
    const lista = [...previos, ...r.avisos];
    if (lista.length > 0) return setOverlay({ k: 'avisos', lista, idx: 0, siguiente: r.abrir, sinSiguiente: 'asignacion' });
    if (r.abrir) return irA(r.abrir, r.estado);
    setOverlay(null);
    navigate('/tareas');
  };

  const continuarAvisos = () => {
    if (overlay?.k !== 'avisos') return;
    if (overlay.idx + 1 < overlay.lista.length) return setOverlay({ ...overlay, idx: overlay.idx + 1 });
    if (overlay.siguiente) return irA(overlay.siguiente, facturacion);
    setOverlay(null);
    // SDD empaque · Pedido de la ronda que deja de poderse facturar a mitad del recorrido: si no queda ninguno, regresa a
    // "Asignación de tareas" con la tarea de la ronda pendiente.
    if (overlay.sinSiguiente === 'asignacion') navigate('/tareas');
  };

  /** "Generar factura" → "Generando factura…" → facturada, sin timbrar o error. */
  const generar = () => {
    const g = alGenerar(pedido, sit);
    if (g.tipo === 'tarea-finalizada') return tareaFinalizada();
    // SDD empaque · Permiso retirado con el empaque de la ronda abierto: al menú con la tarea pendiente, sin saltar.
    if (simulacion.permisoRetiradoEn === pedido.id && fallaUnaVez(`permiso-${pedido.id}`)) {
      sonar('error');
      return setOverlay({ k: 'sin-permiso' });
    }
    if (g.tipo === 'causa') {
      const estado = facturacionReducer(facturacion, { type: 'mandarASucursales' });
      dispatchFacturacion({ type: 'cargar', estado });
      sonar('error');
      return setOverlay({ k: 'causa', causa: g.causa, estado });
    }
    setProceso('generando');
    window.setTimeout(() => {
      setProceso(null);
      if (simulacion.fallaGenerarFactura === pedido.id && fallaUnaVez(`factura-${pedido.id}`)) {
        sonar('error');
        return mostrarToast(TOAST_ERROR_FACTURA);
      }
      const timbrada = !simulacion.facturaSinTimbrar.includes(pedido.id);
      dispatchFacturacion({ type: 'facturar', timbrada });
      if (!timbrada) return setOverlay({ k: 'sinTimbrar', folio: `TENF-${facturacion.siguienteFolio}` });
      imprimir('La factura ha sido generada correctamente.');
    }, 1800);
  };

  /** empacar-traspaso · Generar el traspaso (sin factura). Si la petición ya no se puede, la causa y se queda aquí. */
  const generarTraspaso = () => {
    if (sit.embarcadosEnSucursales[pedido.id]) return tareaFinalizada();
    if (sit.peticionesNoEmpacables.includes(pedido.id)) {
      sonar('error');
      return mostrarToast({ kind: 'error', title: TEXTO_CAUSA.peticion.titulo, message: TEXTO_CAUSA.peticion.mensaje });
    }
    setProceso('generando-traspaso');
    window.setTimeout(() => {
      setProceso(null);
      dispatchFacturacion({ type: 'generarTraspaso' });
      sonar('ok');
      setOverlay({ k: 'traspasoCreado', numero: String(facturacion.siguienteTraspaso) });
    }, 1500);
  };

  /** Con embarques compatibles se elige; sin ellos, se crea uno nuevo. Ya ligado en Exodus Sucursales: "Tarea finalizada". */
  /** Abre la captura del embarque nuevo; si no se pueden consultar las opciones de la sucursal, aviso con "Reintentar". */
  const abrirNuevo = (hayActivos: boolean) => {
    if (fallaConsultaServicios(simulacion)) {
      sonar('error');
      return setOverlay({ k: 'opcionesFalla', hayActivos });
    }
    setOverlay(traspaso ? { k: 'nuevoTraspaso' } : { k: 'nuevo', hayActivos });
  };

  const continuarEmbarque = () => {
    if (alGenerar(pedido, sit, true).tipo === 'tarea-finalizada') return tareaFinalizada();
    if (compatibles.length > 0) return setOverlay({ k: 'eleccion' });
    abrirNuevo(false);
  };

  /** La liga puede fallar la primera vez; se queda en el pedido para reintentar y no sale el aviso de paso. */
  const fallaLiga = () => {
    if (simulacion.fallaLigarEmbarque === pedido.id && fallaUnaVez(`embarque-${pedido.id}`)) {
      setOverlay(null);
      sonar('error');
      mostrarToast({ kind: 'error', title: 'Se produjo un error', message: 'No fue posible ligar el documento a un embarque.' });
      return true;
    }
    return false;
  };

  const ligado = () => {
    sonar('ok');
    mostrarToast({
      kind: 'success',
      title: traspaso ? 'Traspaso ligado al embarque' : 'Factura ligada al embarque',
      message: `${traspaso ? 'El traspaso' : 'La factura'} se ligó al embarque correctamente.`,
    });
  };

  const crearEmbarque = (paqueteria: string, comentario: string) => {
    if (fallaLiga()) return;
    const despues = facturacionReducer(facturacion, { type: 'crearEmbarque', paqueteria, comentario });
    dispatchFacturacion({ type: 'cargar', estado: despues });
    ligado();
    setOverlay({ k: 'creado', embarqueId: despues.embarques[despues.embarques.length - 1].id });
  };

  /** SDD ajustes · Guardar los cambios del embarque al confirmar: si la liga falla, el embarque queda como estaba. */
  const agregarAEmbarque = (embarqueId: string, cambios: CambiosEmbarque) => {
    if (fallaLiga()) return;
    dispatchFacturacion({ type: 'ligarEmbarque', embarqueId, ...cambios });
    ligado();
    setOverlay({ k: 'agregada', embarqueId });
  };

  /**
   * SDD empaque · embarque-pedido · Paso al siguiente pedido del empaque de la ronda: tras el resultado, "Pedido <letra>
   * embarcado" con "Continúa con…" y los avisos de lo que se salta; en el último, la pantalla con "Regresar a tareas".
   */
  const despuesDelEmbarque = (embarqueId: string) => {
    const r = siguientePaso(facturacion, sit);
    dispatchFacturacion({ type: 'cargar', estado: r.estado });
    if (r.abrir) {
      return setOverlay({ k: 'avisos', lista: [{ tipo: 'embarcado', pedido, embarqueId }, ...r.avisos], idx: 0, siguiente: r.abrir, sinSiguiente: 'quedarse' });
    }
    if (r.avisos.length > 0) return setOverlay({ k: 'avisos', lista: r.avisos, idx: 0, siguiente: null, sinSiguiente: 'quedarse' });
    setOverlay(null);
  };

  /**
   * embarque-pedido · Cierre de la tarea de empacar de la ronda: con el último, "Regresar a tareas" y la alerta
   * "Factura y embarque finalizados" ("Traspaso y embarque finalizados" si lo último es la petición). SDD empaque · Cierre
   * de la ronda con un pedido mandado a Exodus Sucursales: si algo quedó para allá (o retenido), sin la alerta y la tarea
   * sigue pendiente.
   */
  const regresarATareas = () => {
    if (tareaTerminada(facturacion)) {
      terminarFacturacion();
      mostrarToast({
        kind: 'success',
        title: traspaso ? 'Traspaso y embarque finalizados' : 'Factura y embarque finalizados',
        message: traspaso ? 'La petición fue traspasada y ligada a un embarque correctamente.' : 'El pedido fue facturado y ligado a un embarque correctamente.',
      });
    }
    navigate('/tareas');
  };

  const embarqueResultado = (id: string): Embarque | null => embarqueDe(facturacion, id);

  return (
    <div className={styles.screen}>
      {/* Figma: sin flecha de regreso hasta terminar el embarque (6157:11771 → 6178:15585). */}
      <AppHeader showBack={esElUltimo} onBack={regresarATareas} />
      <ContentPanel title={traspaso ? 'Datos del traspaso' : 'Datos de la factura'} paddingBottom={45} align="center" bottom={0}>
        {proceso ? (
          <div className={styles.centered}>
            <img className={styles.spin} src={loading} alt="" width={66} height={66} />
            <p className={styles.title24}>{proceso === 'generando' ? 'Generando factura…' : 'Generando traspaso…'}</p>
            <div className={styles.barContainer}>
              <div className={styles.barTrack}>
                <div className={styles.barFill} />
              </div>
            </div>
          </div>
        ) : (
          <div className={styles.content}>
            <div className={styles.form}>
              {enRonda && (
                <p className={`${revision.indicador} ${styles.indicadorRonda}`}>
                  <ContenedorLetra letra={pedido.letra} size={20} /> Ronda {facturacion.rondaId} ·{' '}
                  <b>
                    Pedido {n} de {total}
                  </b>
                </p>
              )}
              {traspaso ? (
                <div className={styles.inputs}>
                  {/* empacar-traspaso · Datos del traspaso en solo lectura. */}
                  <FloatingLabelInput label="Petición" icon={listAlt} value={pedido.id} />
                  {pedido.traspaso && <FloatingLabelInput label="Traspaso" icon={receiptLong} value={pedido.traspaso} />}
                  {embarque && <FloatingLabelInput label="No. de embarque" icon={handPackage} value={embarque.id} />}
                  <FloatingLabelInput label="Empleado que revisó" icon={idCard} value={EMPLEADO_FACTURA} />
                  <FloatingLabelInput label="Sucursal destino" icon={ordersIcon} value={`Sucursal ${pedido.destino?.id ?? ''}`} />
                  <FloatingLabelInput label="Dirección de la sucursal destino" icon={locationOn} value={pedido.destino?.direccion ?? ''} tall />
                  <FloatingLabelInput label="Códigos" icon={listAlt} value={String(pedido.codigos)} />
                  <FloatingLabelInput label="Piezas" icon={listAlt} value={String(pedido.piezas)} />
                </div>
              ) : (
                <>
                  <div className={styles.totalBlock}>
                    <p className={styles.totalLabel}>Total</p>
                    <p className={styles.totalValue}>{moneda.format(pedido.total)}</p>
                    {factura && (
                      <div className={styles.folioBox}>
                        <div className={styles.folioRow}>
                          <span>Folio factura</span>
                          <b>{factura.folio}</b>
                        </div>
                        {factura.estado === 'sin-timbrar' && (
                          <div className={styles.folioRow}>
                            <span>Timbrado</span>
                            <b className={styles.pendiente}>Sin timbrar</b>
                          </div>
                        )}
                        {embarque && (
                          <div className={styles.folioRow}>
                            <span>No. de embarque</span>
                            <b>{embarque.id}</b>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div className={styles.inputs}>
                    <FloatingLabelInput label="Empleado" icon={idCard} value={EMPLEADO_FACTURA} />
                    <FloatingLabelInput label="Pedido" icon={listAlt} value={`#${pedido.id} | ${pedido.datos.origen}`} />
                    <FloatingLabelInput label="Forma de pago" icon={receiptLong} value={pedido.datos.formaPago} />
                    <FloatingLabelInput label="Cliente" icon={personIcon} value={`${pedido.cliente.id} | ${pedido.cliente.nombre}`} />
                    <FloatingLabelInput label="Método de entrega" icon={ordersIcon} value={pedido.datos.metodoEntrega} />
                    <FloatingLabelInput label="Dirección fiscal" icon={locationOn} value={pedido.datos.direccionFiscal.texto} tall />
                    {/* De solo lectura: el cambio de dirección de entrega queda fuera. */}
                    <FloatingLabelInput label="Dirección de entrega" icon={handPackage} value={pedido.datos.direccionEntrega.texto} tall />
                  </div>
                </>
              )}
            </div>
            {!traspaso && imprime && (
              <div className={styles.printSection}>
                <div className={styles.printTitle}>
                  <img src={printIcon24} alt="" width={24} height={24} />
                  <p>Impresión</p>
                </div>
                <div className={styles.copiesRow}>
                  <p className={styles.copiesLabel}>Copias</p>
                  <div className={styles.stepper}>
                    <Stepper
                      value={copias}
                      min={1}
                      max={3}
                      onChange={setCopias}
                      minusAsset={copias <= 1 ? stepperMenos : undefined}
                      plusAsset={stepperMas}
                    />
                  </div>
                </div>
              </div>
            )}
            <div className={styles.gap90} />
          </div>
        )}
      </ContentPanel>

      {!proceso && !conDocumento && (
        <BottomBar>
          <div className="row">
            <Button variant="error" label="Cancelar" className={styles.flex1} onClick={() => navigate('/tareas')} />
            <Button variant="success" label={traspaso ? 'Generar traspaso' : 'Generar factura'} className={styles.flex1} onClick={traspaso ? generarTraspaso : generar} />
          </div>
        </BottomBar>
      )}
      {!proceso && conDocumento && !terminado && (
        <BottomBar>
          <div className="row">
            {traspaso ? (
              <Button variant="error" label="Cancelar" className={styles.flex1} onClick={() => navigate('/tareas')} />
            ) : (
              imprime && (
                <Button
                  variant="default"
                  label="Reimprimir factura"
                  className={styles.flex1}
                  onClick={() => imprimir(`Se ${copias === 1 ? 'envió 1 copia' : `enviaron ${copias} copias`} de la factura ${factura?.folio} a la impresora.`)}
                />
              )
            )}
            <Button variant="success" label="Continuar a embarque" className={styles.flex1} onClick={continuarEmbarque} />
          </div>
        </BottomBar>
      )}
      {!proceso && esElUltimo && (
        <BottomBar>
          <div className="row">
            {!traspaso && imprime && (
              <Button
                variant="default"
                label="Reimprimir factura"
                className={styles.flex1}
                onClick={() => imprimir(`Se ${copias === 1 ? 'envió 1 copia' : `enviaron ${copias} copias`} de la factura ${factura?.folio} a la impresora.`)}
              />
            )}
            <Button variant="success" label="Regresar a tareas" className={styles.flex1} onClick={regresarATareas} />
          </div>
        </BottomBar>
      )}

      {overlay?.k === 'sinTimbrar' && (
        <FacturaSinTimbrarModal
          folio={overlay.folio}
          onContinuar={() => {
            setOverlay(null);
            imprimir('La factura ha sido generada correctamente.');
          }}
        />
      )}
      {overlay?.k === 'traspasoCreado' && <TraspasoCreadoModal numero={overlay.numero} onConfirm={() => setOverlay(null)} />}
      {overlay?.k === 'eleccion' && (
        <AgregarEmbarqueEleccionModal
          cantidad={compatibles.length}
          traspaso={traspaso}
          onNuevo={() => abrirNuevo(true)}
          onAgregar={() => setOverlay({ k: 'selector' })}
          onCancel={() => setOverlay(null)}
        />
      )}
      {overlay?.k === 'nuevo' && (
        <NuevoEmbarqueModal
          hayActivos={overlay.hayActivos}
          opciones={opciones}
          onCancel={() => setOverlay(overlay.hayActivos ? { k: 'eleccion' } : null)}
          onConfirm={crearEmbarque}
        />
      )}
      {overlay?.k === 'nuevoTraspaso' && (
        <NuevoEmbarqueTraspasoModal
          hayActivos={compatibles.length > 0}
          opciones={opciones}
          onCancel={() => setOverlay(compatibles.length > 0 ? { k: 'eleccion' } : null)}
          onConfirm={crearEmbarque}
        />
      )}
      {overlay?.k === 'opcionesFalla' && (
        <OpcionesNoConsultadasModal
          onCerrar={() => setOverlay(overlay.hayActivos ? { k: 'eleccion' } : null)}
          onReintentar={() => abrirNuevo(overlay.hayActivos)}
        />
      )}
      {overlay?.k === 'selector' && (
        <AgregarEmbarqueSelectorModal embarques={compatibles} opciones={opciones} onCancel={() => setOverlay({ k: 'eleccion' })} onConfirm={agregarAEmbarque} />
      )}
      {overlay?.k === 'creado' && (
        <EmbarqueCreadoModal numero={overlay.embarqueId} traspaso={traspaso} onConfirm={() => despuesDelEmbarque(overlay.embarqueId)} />
      )}
      {overlay?.k === 'agregada' && embarqueResultado(overlay.embarqueId) && (
        <FacturaAgregadaModal
          embarque={embarqueResultado(overlay.embarqueId)!}
          traspaso={traspaso}
          onConfirm={() => despuesDelEmbarque(overlay.embarqueId)}
        />
      )}
      {overlay?.k === 'avisos' && (
        <AvisoEmpaqueModal aviso={overlay.lista[overlay.idx]} siguiente={overlay.siguiente} onContinuar={continuarAvisos} />
      )}
      {overlay?.k === 'causa' && (
        <AvisoModal
          titulo={TEXTO_CAUSA[overlay.causa].titulo}
          tipo="error"
          botones={[{ label: 'Cerrar', variante: 'error', onClick: () => seguirDespuesDe(overlay.estado, []) }]}
        >
          <TextoAviso>{TEXTO_CAUSA[overlay.causa].mensaje}</TextoAviso>
          <TextoAviso>No se generó ningún documento del pedido {pedido.id}.</TextoAviso>
        </AvisoModal>
      )}
      {overlay?.k === 'sin-permiso' && <SinPermisoModal onCerrar={() => navigate('/tareas')} />}
    </div>
  );
}

/** empacar-pedido base · Tarea o pedido que no se puede empacar: sin el permiso de facturar, al menú y la tarea sigue. */
export function SinPermisoModal({ onCerrar }: { onCerrar: () => void }) {
  return (
    <AvisoModal titulo="No tienes permiso para facturar" tipo="error" botones={[{ label: 'Cerrar', variante: 'error', onClick: onCerrar }]}>
      <TextoAviso>Tu usuario no tiene el permiso de facturar de Exodus Sucursales. La tarea sigue pendiente.</TextoAviso>
    </AvisoModal>
  );
}
