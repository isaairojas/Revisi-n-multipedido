/**
 * Facturación y embarque del pedido dividido (tarea 35). Fuente: SDD 2026-12-02-division-factura-hh de exodus-gtm-pwa
 * (`empacar-pedido` y `embarque-pedido`), sobre las reglas de un pedido de `2026-10-27-empacar-pedido`, más los ajustes
 * de `2026-12-02-ajustes-impresion-embarque-hh` (impresión por sucursal y embarque existente). Parte de "Datos de la
 * factura" (`FacturacionPedido`), con lo propio de la división:
 *
 * - Desglose de facturas de la división: cuántas facturas, el pedido y el monto de cada una y el total, en solo lectura.
 * - Generar las facturas de la división: un solo botón "Generar facturas" (texto provisional) genera una por pedido y
 *   muestra sus folios. Si una falla, sale el error, las generadas se conservan y el mismo botón genera solo la que
 *   falta. Cada factura sin timbrar se avisa como en un pedido solo, sin reintentar el timbrado.
 * - Retomar la facturación de la división: las facturas ya generadas se muestran sin volver a generarlas.
 * - Embarque de la división: todas las facturas al mismo embarque, nuevo o existente, en un solo paso.
 * - Cierre de la tarea de empacar de la división: con todas ligadas, "Regresar a tareas" y "Factura y embarque
 *   finalizados"; si falla la liga, error y la tarea sigue pendiente.
 */
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import idCard from '@assets/icons/id-card.svg';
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
  desgloseDivision,
  embarqueDe,
  embarquesCompatiblesDivision,
  facturacionReducer,
  faltanFacturas,
  tareaTerminada,
  type FacturacionState,
  opcionesPaqueteria,
} from '../../domain/facturacion';
import { fallaConsultaServicios, fallaUnaVez, imprimeFactura, serviciosEmbarque, situacionEmpaque } from '../../domain/simulacion';
import { sonar } from '../../domain/sonidos';
import { EMPLEADO_FACTURA } from '../../mocks/facturacion';
import { useStore } from '../../store/AppStore';
import {
  AgregarEmbarqueEleccionModal,
  AgregarEmbarqueSelectorModal,
  EmbarqueCreadoModal,
  FacturaAgregadaModal,
  FacturaSinTimbrarModal,
  NuevoEmbarqueModal,
  OpcionesNoConsultadasModal,
  type CambiosEmbarque,
} from './FacturacionModals';
import { TOAST_ERROR_FACTURA, toastImpresion } from './FacturacionPedido';
import revision from '../revision/Revision.module.css';
import styles from './DatosFactura.module.css';

type Overlay =
  | { k: 'sinTimbrar'; folios: string[]; idx: number; generadas: number }
  | { k: 'eleccion' }
  | { k: 'nuevo'; hayActivos: boolean }
  /** No se pudo consultar qué opciones de paquetería tiene la sucursal: "Reintentar" vuelve a abrir la captura. */
  | { k: 'opcionesFalla'; hayActivos: boolean }
  | { k: 'selector' }
  | { k: 'creado'; embarqueId: string }
  | { k: 'agregada'; embarqueId: string };

const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

/** "TENF-1301, TENF-1302 y TENF-1303". */
const enLista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}` : xs[0] ?? '');

export function FacturacionDivision() {
  const navigate = useNavigate();
  const { facturacion, dispatchFacturacion, terminarFacturacion, mostrarToast, simulacion } = useStore();
  const [generando, setGenerando] = useState(false);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [copias, setCopias] = useState(1);

  if (!facturacion || !facturacion.division || facturacion.pedidos.length === 0) return <Navigate to="/tareas" replace />;

  const sit = situacionEmpaque(simulacion);
  const primero = facturacion.pedidos[0];
  const { facturas, total } = desgloseDivision(facturacion);
  const faltan = faltanFacturas(facturacion);
  const todasGeneradas = faltan.length === 0;
  const terminado = tareaTerminada(facturacion);
  const embarque = embarqueDe(facturacion, primero.embarqueId);
  const compatibles = embarquesCompatiblesDivision(facturacion);
  // SDD ajustes · Impresión apagada por sucursal: sin selector de copias ni "Reimprimir".
  const imprime = imprimeFactura(simulacion);
  // SDD paquetería · Opciones de paquetería del embarque nuevo (Uber y BlueGo donde la sucursal los opera).
  const opciones = opcionesPaqueteria(serviciosEmbarque(simulacion));
  const folios = facturacion.pedidos.map((p) => p.factura?.folio).filter((f): f is string => !!f);

  const imprimir = (mensajeOk: string) => {
    const t = toastImpresion(simulacion, mensajeOk, true);
    sonar(t.kind === 'success' ? 'ok' : 'error');
    mostrarToast(t);
  };
  const generadasOk = (n: number) => imprimir(n === 1 ? 'La factura ha sido generada correctamente.' : 'Las facturas han sido generadas correctamente.');

  /**
   * SDD división · Generar las facturas de la división: recorre en orden los pedidos sin factura. Si una falla (por la
   * causa que sea), se detiene con el error y las ya generadas se quedan; el mismo botón genera después solo las que
   * faltan.
   */
  const generarFacturas = () => {
    setGenerando(true);
    window.setTimeout(() => {
      let estado: FacturacionState = facturacion;
      const sinTimbrar: string[] = [];
      let generadas = 0;
      for (const p of faltanFacturas(estado)) {
        const causa = sit.causaAlGenerar[p.id];
        const fallaRed = simulacion.fallaGenerarFactura === p.id && fallaUnaVez(`factura-${p.id}`);
        if (causa || fallaRed) {
          dispatchFacturacion({ type: 'cargar', estado });
          setGenerando(false);
          sonar('error');
          return mostrarToast(
            causa
              ? { kind: 'error', title: TEXTO_CAUSA[causa].titulo, message: `Pedido ${p.id}: ${TEXTO_CAUSA[causa].mensaje}` }
              : { ...TOAST_ERROR_FACTURA, message: `No se generó la factura del pedido ${p.id}. ${TOAST_ERROR_FACTURA.message}` },
          );
        }
        const timbrada = !simulacion.facturaSinTimbrar.includes(p.id);
        if (!timbrada) sinTimbrar.push(`TENF-${estado.siguienteFolio}`);
        estado = facturacionReducer(estado, { type: 'facturarPedido', pedidoId: p.id, timbrada });
        generadas += 1;
      }
      dispatchFacturacion({ type: 'cargar', estado });
      setGenerando(false);
      // empacar-pedido base · Factura creada sin timbrar: cada una se avisa ("Entendido"), sin reintentar el timbrado.
      if (sinTimbrar.length > 0) return setOverlay({ k: 'sinTimbrar', folios: sinTimbrar, idx: 0, generadas });
      generadasOk(generadas);
    }, 1800);
  };

  /** Con embarques compatibles se elige; sin ellos, se crea uno nuevo. */
  /** Abre la captura del embarque nuevo; si no se pueden consultar las opciones de la sucursal, aviso con "Reintentar". */
  const abrirNuevo = (hayActivos: boolean) => {
    if (fallaConsultaServicios(simulacion)) {
      sonar('error');
      return setOverlay({ k: 'opcionesFalla', hayActivos });
    }
    setOverlay({ k: 'nuevo', hayActivos });
  };
  const continuarEmbarque = () => (compatibles.length > 0 ? setOverlay({ k: 'eleccion' }) : abrirNuevo(false));

  /** SDD división · Cierre de la tarea… · "Falla al ligar las facturas": error y la tarea sigue pendiente. */
  const fallaLiga = () => {
    const falla = facturacion.pedidos.some((p) => p.id === simulacion.fallaLigarEmbarque) && fallaUnaVez('embarque-division');
    if (!falla) return false;
    setOverlay(null);
    sonar('error');
    mostrarToast({ kind: 'error', title: 'Se produjo un error', message: 'No fue posible ligar el documento a un embarque.' });
    return true;
  };

  const ligadas = () => {
    sonar('ok');
    mostrarToast({ kind: 'success', title: 'Facturas ligadas al embarque', message: 'Las facturas se ligaron al embarque correctamente.' });
  };

  const crearEmbarque = (paqueteria: string, comentario: string) => {
    if (fallaLiga()) return;
    const despues = facturacionReducer(facturacion, { type: 'crearEmbarqueDivision', paqueteria, comentario });
    dispatchFacturacion({ type: 'cargar', estado: despues });
    ligadas();
    setOverlay({ k: 'creado', embarqueId: despues.embarques[despues.embarques.length - 1].id });
  };

  const agregarAEmbarque = (embarqueId: string, cambios: CambiosEmbarque) => {
    if (fallaLiga()) return;
    dispatchFacturacion({ type: 'ligarEmbarqueDivision', embarqueId, ...cambios });
    ligadas();
    setOverlay({ k: 'agregada', embarqueId });
  };

  /** SDD división · Cierre de la tarea de empacar de la división: "Factura y embarque finalizados" y la siguiente tarea. */
  const regresarATareas = () => {
    if (terminado) {
      terminarFacturacion();
      mostrarToast({ kind: 'success', title: 'Factura y embarque finalizados', message: 'El pedido fue facturado y ligado a un embarque correctamente.' });
    }
    navigate('/tareas');
  };

  const reimprimir = () =>
    imprimir(`Se ${copias === 1 ? 'envió 1 copia' : `enviaron ${copias} copias`} de las facturas ${enLista(folios)} a la impresora.`);

  const agregada = overlay?.k === 'agregada' ? embarqueDe(facturacion, overlay.embarqueId) : null;

  return (
    <div className={styles.screen}>
      <AppHeader showBack={terminado} onBack={regresarATareas} />
      <ContentPanel title="Datos de la factura" paddingBottom={45} align="center" bottom={0}>
        {generando ? (
          <div className={styles.centered}>
            <img className={styles.spin} src={loading} alt="" width={66} height={66} />
            <p className={styles.title24}>Generando facturas…</p>
            <div className={styles.barContainer}>
              <div className={styles.barTrack}>
                <div className={styles.barFill} />
              </div>
            </div>
          </div>
        ) : (
          <div className={styles.content}>
            <div className={styles.form}>
              <p className={`${revision.indicador} ${styles.indicadorRonda}`}>
                <b>División de factura · {facturas.length} pedidos</b>
              </p>
              <div className={styles.totalBlock}>
                <p className={styles.totalLabel}>Total</p>
                <p className={styles.totalValue}>{moneda.format(total)}</p>
                {/* SDD división · Desglose de facturas de la división (solo lectura). */}
                <div className={styles.folioBox} aria-label="Desglose de facturas">
                  <div className={styles.folioRow}>
                    <span>Facturas</span>
                    <b>{facturas.length}</b>
                  </div>
                  {facturacion.pedidos.map((p) => (
                    <div key={p.id} className={styles.desglose}>
                      <div className={styles.folioRow}>
                        <span>Pedido {p.id}</span>
                        <b>{moneda.format(p.total)}</b>
                      </div>
                      <div className={`${styles.folioRow} ${styles.desgloseFolio}`}>
                        <span>Folio factura</span>
                        {p.factura ? (
                          <b>
                            {p.factura.folio}
                            {p.factura.estado === 'sin-timbrar' && <span className={styles.pendiente}> · Sin timbrar</span>}
                          </b>
                        ) : (
                          <b className={styles.pendiente}>Sin generar</b>
                        )}
                      </div>
                    </div>
                  ))}
                  {embarque && (
                    <div className={styles.folioRow}>
                      <span>No. de embarque</span>
                      <b>{embarque.id}</b>
                    </div>
                  )}
                </div>
              </div>
              <div className={styles.inputs}>
                <FloatingLabelInput label="Empleado" icon={idCard} value={EMPLEADO_FACTURA} />
                <FloatingLabelInput label="Forma de pago" icon={receiptLong} value={primero.datos.formaPago} />
                <FloatingLabelInput label="Cliente" icon={personIcon} value={`${primero.cliente.id} | ${primero.cliente.nombre}`} />
                <FloatingLabelInput label="Método de entrega" icon={ordersIcon} value={primero.datos.metodoEntrega} />
                <FloatingLabelInput label="Dirección fiscal" icon={locationOn} value={primero.datos.direccionFiscal.texto} tall />
                {/* Misma dirección de entrega en todos los pedidos de la división; de solo lectura. */}
                <FloatingLabelInput label="Dirección de entrega" icon={handPackage} value={primero.datos.direccionEntrega.texto} tall />
              </div>
            </div>
            {imprime && (
              <div className={styles.printSection}>
                <div className={styles.printTitle}>
                  <img src={printIcon24} alt="" width={24} height={24} />
                  <p>Impresión</p>
                </div>
                <div className={styles.copiesRow}>
                  <p className={styles.copiesLabel}>Copias</p>
                  <div className={styles.stepper}>
                    <Stepper value={copias} min={1} max={3} onChange={setCopias} minusAsset={copias <= 1 ? stepperMenos : undefined} plusAsset={stepperMas} />
                  </div>
                </div>
              </div>
            )}
            <div className={styles.gap90} />
          </div>
        )}
      </ContentPanel>

      {!generando && !todasGeneradas && (
        <BottomBar>
          <div className="row">
            <Button variant="error" label="Cancelar" className={styles.flex1} onClick={() => navigate('/tareas')} />
            <Button variant="success" label="Generar facturas" className={styles.flex1} onClick={generarFacturas} />
          </div>
        </BottomBar>
      )}
      {!generando && todasGeneradas && !terminado && (
        <BottomBar>
          <div className="row">
            {imprime && <Button variant="default" label="Reimprimir facturas" className={styles.flex1} onClick={reimprimir} />}
            <Button variant="success" label="Continuar a embarque" className={styles.flex1} onClick={continuarEmbarque} />
          </div>
        </BottomBar>
      )}
      {!generando && terminado && (
        <BottomBar>
          <div className="row">
            {imprime && <Button variant="default" label="Reimprimir facturas" className={styles.flex1} onClick={reimprimir} />}
            <Button variant="success" label="Regresar a tareas" className={styles.flex1} onClick={regresarATareas} />
          </div>
        </BottomBar>
      )}

      {overlay?.k === 'sinTimbrar' && (
        <FacturaSinTimbrarModal
          folio={overlay.folios[overlay.idx]}
          onContinuar={() => {
            if (overlay.idx + 1 < overlay.folios.length) return setOverlay({ ...overlay, idx: overlay.idx + 1 });
            setOverlay(null);
            generadasOk(overlay.generadas);
          }}
        />
      )}
      {overlay?.k === 'eleccion' && (
        <AgregarEmbarqueEleccionModal
          cantidad={compatibles.length}
          plural
          onNuevo={() => abrirNuevo(true)}
          onAgregar={() => setOverlay({ k: 'selector' })}
          onCancel={() => setOverlay(null)}
        />
      )}
      {overlay?.k === 'nuevo' && (
        <NuevoEmbarqueModal hayActivos={overlay.hayActivos} opciones={opciones} onCancel={() => setOverlay(overlay.hayActivos ? { k: 'eleccion' } : null)} onConfirm={crearEmbarque} />
      )}
      {overlay?.k === 'opcionesFalla' && (
        <OpcionesNoConsultadasModal
          onCerrar={() => setOverlay(overlay.hayActivos ? { k: 'eleccion' } : null)}
          onReintentar={() => abrirNuevo(overlay.hayActivos)}
        />
      )}
      {overlay?.k === 'selector' && (
        <AgregarEmbarqueSelectorModal embarques={compatibles} opciones={opciones} plural onCancel={() => setOverlay({ k: 'eleccion' })} onConfirm={agregarAEmbarque} />
      )}
      {overlay?.k === 'creado' && <EmbarqueCreadoModal numero={overlay.embarqueId} plural onConfirm={() => setOverlay(null)} />}
      {agregada && <FacturaAgregadaModal embarque={agregada} plural onConfirm={() => setOverlay(null)} />}
    </div>
  );
}
