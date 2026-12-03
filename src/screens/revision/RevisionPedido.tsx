/**
 * "Revisión de pedido" de la ronda multipedido (SDD 2026-11-30-revision-multipedido-ronda · revision-surtido).
 *
 * Es la pantalla de la revisión independiente de hoy (Figma "🔎 Revisión - Independiente" › Interfaz principal
 * revisión; `AssortmentCheckScreen` de exodus-gtm-pwa) aplicada al pedido en curso de la ronda. Lo nuevo:
 * - Indicador de la ronda: "Ronda G-500 · Pedido n de N" (N recalculado) y la letra del contenedor junto al pedido.
 * - Paso al siguiente pedido de la ronda: el aviso "Continúa con…" (✓) abre el siguiente; si no se puede abrir, error
 *   con "Reintentar".
 * - Pedido de la ronda cancelado / negado por completo / corporativo retirado: sus avisos y se sigue con el siguiente.
 * - Pedido de la ronda finalizado en Exodus Sucursales: "Tarea finalizada" y regreso a Asignación de tareas.
 * - Resultado de la finalización: en el último, toast "Revisión finalizada" y regreso a la asignación.
 * - Retomar la revisión de la ronda: la flecha "Menú" sale y descarta el avance del pedido en curso, como hoy.
 *
 * Pedido dividido (SDD 2026-12-02-division-factura-hh · revision-surtido): la misma pantalla con una sola lista de todos
 * los productos de la división (un código en varios pedidos, una vez y con la cantidad sumada), la indicación
 * "División de factura · N pedidos", sin la opción de negar y con un solo envío que da por revisados todos sus pedidos.
 */
import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import avanceIcon from '@assets/icons/avance-pedido.svg';
import { AppHeader } from '@ds/components/organisms/AppHeader/AppHeader';
import { ContentPanel } from '@ds/components/organisms/ContentPanel/ContentPanel';
import { BottomBar } from '@ds/components/organisms/BottomBar/BottomBar';
import { Chip } from '@ds/components/atoms/Chip/Chip';
import { ScanInput, type ScanInputHandle } from '@ds/components/molecules/ScanInput/ScanInput';
import {
  AVISOS_REVISION,
  avance,
  estadoRevision,
  evaluarLectura,
  despuesDeCerrar,
  indicador,
  marcarFinalizadosEnSucursales,
  ordenarPartidas,
  pasoFinalizar,
  pedidoEnCurso,
  pedidoEnPantalla,
  pedidoRevisadoCompleto,
  pedidosDeDivision,
  textoDivision,
  revisionReducer,
  type AvisoRevision,
  type CodigoPromocion,
  type Negacion,
  type PedidoRevision,
  type RevisionState,
} from '../../domain/revision';
import { fallaUnaVez } from '../../domain/simulacion';
import { sonar } from '../../domain/sonidos';
import { useStore } from '../../store/AppStore';
import { AvisoModal, ConNegritas, TextoAviso, botonesConfirmar } from '../surtido/overlays/Avisos';
import { ContenedorLetra } from '../surtido/Contenedores';
import { AvisoRevisionModal, DiscrepanciaModal, MenuRevision, MotivoModal, SimplificadaModal } from './RevisionModals';
import { FOTO_POR_DEFECTO } from './useFoto';
import styles from './Revision.module.css';

type Cola = { cola: string[]; idx: number; negados: number };

type Modal =
  | { t: 'menu' }
  | { t: 'simplificada'; codigo: string }
  | { t: 'confirmar'; sinDiferencias: boolean }
  | { t: 'corporativo' }
  | { t: 'promocion'; codigos: CodigoPromocion[] }
  | ({ t: 'discrepancia' } & Cola)
  | ({ t: 'motivo'; tipo: Negacion['tipo'] } & Cola)
  | ({ t: 'regresar' } & Cola)
  | { t: 'red' }
  /** Avisos de la ronda en fila; mientras se ven, la pantalla sigue mostrando el pedido que se cerró (`anterior`). */
  | ({ t: 'paso'; avisos: AvisoRevision[]; idx: number } & Transicion)
  /** No se pudo abrir el siguiente pedido: error con "Reintentar"; el anterior sigue finalizado. */
  | ({ t: 'falla-abrir' } & Transicion);

type Transicion = { anterior: PedidoRevision; ind: { n: number; total: number }; siguiente: PedidoRevision | null; estado: RevisionState };

const TEXTO_CORPORATIVO =
  'Este es un **pedido corporativo** que requiere surtido y revisado en su totalidad. Actualmente hay **productos sin revisar,** por lo que no puede finalizarse.';

export function RevisionPedido() {
  const navigate = useNavigate();
  const { revision, dispatchRevision, cargarFacturacion, mostrarToast, simulacion } = useStore();
  const [modal, setModal] = useState<Modal | null>(null);
  const [ultimo, setUltimo] = useState<string | null>(null);
  const scanRef = useRef<ScanInputHandle>(null);
  // Cierre automático al 100 %: se ofrece cuando el pedido pasa a completo (no cada render).
  const completoAntes = useRef<{ id: string; completo: boolean } | null>(null);

  const enCurso = revision ? pedidoEnPantalla(revision) : null;
  const division = !!revision?.division;
  const transicion = modal?.t === 'paso' || modal?.t === 'falla-abrir' ? modal : null;
  const pedido = transicion ? transicion.anterior : enCurso;

  useEffect(() => {
    if (!pedido) return;
    const completo = pedidoRevisadoCompleto(pedido);
    const antes = completoAntes.current?.id === pedido.id ? completoAntes.current.completo : false;
    completoAntes.current = { id: pedido.id, completo };
    if (completo && !antes && !modal) {
      const paso = pasoFinalizar(pedido);
      // Finalización automática de hoy: al 100 % se ofrece finalizar sin pasar por el menú.
      if (paso.tipo === 'confirmar') setModal({ t: 'confirmar', sinDiferencias: paso.sinDiferencias });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido]);

  useEffect(() => {
    if (!ultimo) return;
    document.querySelector(`[data-revision="${ultimo}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [ultimo]);

  if (!revision || !pedido) return <Navigate to="/tareas" replace />;

  const { n, total } = transicion ? transicion.ind : indicador(revision, pedido.id);
  const pct = avance(pedido);
  const partidas = ordenarPartidas(pedido.partidas);
  const partidaDe = (codigo: string) => pedido.partidas.find((x) => x.codigo === codigo)!;

  const cerrar = () => {
    setModal(null);
    window.setTimeout(() => scanRef.current?.focus(), 0);
  };

  /** Escaneo en el pedido en curso (SDD revisión · Producto de otro pedido de la ronda). */
  const onScan = (valor: string) => {
    if (modal) return;
    const res = evaluarLectura(pedido, valor);
    if (res.tipo === 'ok') {
      dispatchRevision({ type: 'sumar', codigo: res.codigo, cantidad: res.cantidad });
      setUltimo(res.codigo);
      return sonar('ok');
    }
    if (res.tipo === 'simplificada') return setModal({ t: 'simplificada', codigo: res.codigo });
    sonar('error');
    mostrarToast({ kind: 'error', ...AVISOS_REVISION[res.tipo] });
  };

  /** Finalizar desde el menú, en el orden de la app (corporativo, promoción, discrepancias, confirmación). */
  const finalizarManual = () => {
    const paso = pasoFinalizar(pedido);
    if (paso.tipo === 'corporativo') return setModal({ t: 'corporativo' });
    if (paso.tipo === 'promocion') return setModal({ t: 'promocion', codigos: paso.codigos });
    if (paso.tipo === 'discrepancias') {
      sonar('error');
      return setModal({ t: 'discrepancia', cola: paso.codigos, idx: 0, negados: 0 });
    }
    setModal({ t: 'confirmar', sinDiferencias: paso.sinDiferencias });
  };

  /**
   * SDD revisión · Resultado de la finalización: al cerrar la ronda, "Revisión finalizada" y la asignación muestra la
   * siguiente tarea, que es la de empacar (35) de esta misma ronda (SDD empaque · Tarea de empacar después de la
   * revisión de la ronda). Las banderas de facturación solo deciden si se toma en la HH.
   */
  const terminarRonda = (estado: RevisionState) => {
    cargarFacturacion(estado);
    mostrarToast({ kind: 'success', title: 'Revisión finalizada', message: 'Se revisó toda la mercancía del pedido correctamente.' });
    navigate('/tareas');
  };

  /** Cierra el pedido en curso (finalizado o retirado) y encadena los avisos de la ronda. */
  const cerrarPedido = (despues: RevisionState) => {
    // SDD división · Finalizar la revisión de la división: todos sus pedidos quedan revisados en un solo paso,
    // "Revisión finalizada" y a la asignación con la tarea de empacar de la división.
    if (division) {
      dispatchRevision({ type: 'cargar', estado: despues });
      return terminarRonda(despues);
    }
    const ind = indicador(revision, pedido.id);
    const cerrado = despues.pedidos.find((p) => p.id === pedido.id)!;
    const paso = despuesDeCerrar(despues, cerrado, simulacion.canceladosRevision);
    dispatchRevision({ type: 'cargar', estado: paso.estado });
    setUltimo(null);
    if (paso.avisos.length === 0) return terminarRonda(paso.estado);
    setModal({ t: 'paso', avisos: paso.avisos, idx: 0, anterior: cerrado, ind, siguiente: paso.siguiente, estado: paso.estado });
  };

  /** SDD revisión · Paso al siguiente pedido de la ronda: con ✓ se abre el siguiente; si falla, "Reintentar". */
  const abrirSiguiente = (t: Transicion) => {
    if (!t.siguiente) return terminarRonda(t.estado);
    if (simulacion.fallaAbrirSiguienteRevision === t.siguiente.id && fallaUnaVez(`abrir-${t.siguiente.id}`)) {
      sonar('error');
      return setModal({ t: 'falla-abrir', anterior: t.anterior, ind: t.ind, siguiente: t.siguiente, estado: t.estado });
    }
    cerrar();
  };

  /**
   * Envío de la finalización del pedido en curso. SDD revisión · Envío de la revisión y manejo de fallas: sin red,
   * "Tarea incompleta" con "Reintentar"; con error del servidor, su mensaje y se queda en el pedido. En ninguno de los
   * dos se avanza al siguiente pedido.
   */
  const enviar = () => {
    if (simulacion.fallaFinalizarRevision === pedido.id && fallaUnaVez(`revision-${pedido.id}`)) {
      sonar('error');
      return setModal({ t: 'red' });
    }
    if (simulacion.errorServidorRevision === pedido.id && fallaUnaVez(`revision-servidor-${pedido.id}`)) {
      sonar('error');
      setModal(null);
      // Como hoy en la revisión de un pedido solo: alerta "Error" con el mensaje que responde el servidor (Producto,
      // 2026-12-03). En la demo, el mensaje es un ejemplo.
      return mostrarToast({
        kind: 'error',
        title: 'Error',
        message: `No fue posible finalizar la revisión del pedido ${pedido.id}.`,
      });
    }
    // SDD revisión · Pedido de la ronda finalizado en Exodus Sucursales: no se envía otra vez; "Tarea finalizada" y a
    // Asignación de tareas con la siguiente tarea: la revisión en su siguiente pendiente o, si ya no queda, la 35.
    if (!division && simulacion.revisionFinalizadaEnSucursales.includes(pedido.id)) {
      const estado = marcarFinalizadosEnSucursales(revision, simulacion.revisionFinalizadaEnSucursales);
      setModal(null);
      sonar('ok');
      if (pedidoEnCurso(estado)) dispatchRevision({ type: 'cargar', estado });
      else cargarFacturacion(estado);
      mostrarToast({ kind: 'success', title: 'Tarea finalizada', message: `La revisión del pedido ${pedido.id} ya se finalizó en Exodus Sucursales.` });
      return navigate('/tareas');
    }
    sonar('ok');
    cerrarPedido(revisionReducer(revision, { type: 'finalizarPedido' }));
  };

  /** SDD revisión · Pedido corporativo retirado: se saca de la ronda y se sigue con el siguiente pedido pendiente. */
  const retirar = () => cerrarPedido(revisionReducer(revision, { type: 'retirarPedido' }));

  /** SDD revisión · Retomar la revisión de la ronda: salir descarta el avance del pedido en curso; los finalizados se conservan. */
  const salir = () => {
    dispatchRevision({ type: 'descartarAvance' });
    navigate('/tareas');
  };

  return (
    <div className={styles.screen}>
      <AppHeader backLabel="Menú" onBack={salir} onMenu={() => setModal({ t: 'menu' })} />

      <ContentPanel title="Revisión de pedido" bottom={124} scroll>
        <div className={styles.cuerpo}>
          {division ? (
            <p className={styles.indicador} aria-live="polite">
              <b>{textoDivision(revision)}</b>
            </p>
          ) : (
            revision.pedidos.length > 1 && (
              <p className={styles.indicador} aria-live="polite">
                Ronda {revision.rondaId} · <b>Pedido {n} de {total}</b>
              </p>
            )
          )}

          <section className={styles.avance} aria-label="Avance de la revisión">
            <div className={styles.avanceHead}>
              <span className={styles.avanceTitulo}>
                <img src={avanceIcon} alt="" width={11.161} height={13.708} />
                Avance de la revisión
              </span>
              <span className={styles.avancePedido}>
                {!division && revision.pedidos.length > 1 && <ContenedorLetra letra={pedido.letra} variante="invertido" size={22} />}
                <b>{division ? pedidosDeDivision(revision) : `Pedido ${pedido.id}`}</b>
              </span>
            </div>
            <div className={styles.avanceBody}>
              <div className={styles.barra} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                <div className={styles.barraRelleno} style={{ width: `${Math.max(pct, 9)}%` }}>
                  <span>{pct}%</span>
                </div>
              </div>
            </div>
          </section>

          <section className={styles.tabla} aria-label={division ? 'Productos de la división' : 'Productos del pedido'}>
            <div className={styles.tablaHead}>
              <span>PRODUCTO</span>
              <span>SURTIDO</span>
              <span>REVISADO</span>
            </div>
            <ul className={styles.filas}>
              {partidas.map((x) => {
                const estado = estadoRevision(x);
                return (
                  <li key={x.codigo}>
                    <button
                      type="button"
                      data-revision={x.codigo}
                      className={`${styles.fila} ${ultimo === x.codigo ? styles.filaUltima : ''}`}
                      onClick={() => navigate(`/revision/detalle/${x.codigo}`)}
                    >
                      <span className={styles.producto}>
                        <img className={styles.thumb} src={x.imagen} alt="" onError={(e) => (e.currentTarget.src = FOTO_POR_DEFECTO)} />
                        <span className={styles.productoTexto}>
                          <b>{x.codigo}</b>
                          <span className={styles.descripcion}>{x.descripcion}</span>
                        </span>
                      </span>
                      <span className={styles.numero}>{x.surtido}</span>
                      <span className={styles.numero}>
                        <span className={`${styles.chip} ${styles[estado]}`}>{x.revisado}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </ContentPanel>

      <BottomBar>
        <ScanInput ref={scanRef} onScan={onScan} autoFocus={!modal} />
      </BottomBar>

      {modal?.t === 'menu' && (
        <MenuRevision
          onCerrar={cerrar}
          onFinalizar={() => {
            setModal(null);
            finalizarManual();
          }}
        />
      )}

      {modal?.t === 'simplificada' && (
        <SimplificadaModal
          partida={partidaDe(modal.codigo)}
          onCancelar={cerrar}
          onConfirmar={(cantidad) => {
            if (cantidad > partidaDe(modal.codigo).surtido) {
              sonar('error');
              return mostrarToast({ kind: 'error', ...AVISOS_REVISION.sobrante });
            }
            dispatchRevision({ type: 'fijar', codigo: modal.codigo, cantidad });
            setUltimo(modal.codigo);
            sonar('ok');
            cerrar();
          }}
        />
      )}

      {modal?.t === 'confirmar' && (
        <AvisoModal titulo="Finalizar revisión" botones={botonesConfirmar(cerrar, enviar)}>
          {modal.sinDiferencias && <p className={styles.sinDiferencias}>Revisión sin diferencias</p>}
          <TextoAviso>¿Deseas finalizar la revisión?</TextoAviso>
        </AvisoModal>
      )}

      {modal?.t === 'corporativo' && (
        <AvisoModal titulo="No es posible finalizar este pedido" tipo="error" botones={botonesConfirmar(cerrar, retirar)}>
          <TextoAviso>
            <ConNegritas texto={TEXTO_CORPORATIVO} />
          </TextoAviso>
          <TextoAviso>
            <b>Aparta la mercancía ya revisada y repórtalo para su validación.</b>
          </TextoAviso>
          <TextoAviso>¿Deseas sacar el pedido de la ronda?</TextoAviso>
        </AvisoModal>
      )}

      {modal?.t === 'promocion' && (
        <AvisoModal
          titulo="No es posible finalizar este pedido"
          tipo="error"
          botones={[{ label: 'Cerrar', variante: 'error', icono: 'cross', onClick: cerrar }]}
        >
          <TextoAviso>
            Existen diferencias respecto a las promociones surtidas, mientras que estas diferencias permanezcan no se podrá
            finalizar la revisión.
          </TextoAviso>
          <div className={styles.promo}>
            <b className={styles.promoTitulo}>Códigos de la promoción</b>
            {modal.codigos.map((c) => (
              <div key={c.codigo} className={styles.promoFila}>
                <b>{c.codigo}</b>
                <Chip
                  status={c.revisado >= c.surtido ? 'completado' : c.revisado > 0 ? 'parcial' : 'no-iniciado'}
                  value={c.revisado}
                  total={c.surtido}
                />
              </div>
            ))}
          </div>
        </AvisoModal>
      )}

      {modal?.t === 'discrepancia' && (
        <DiscrepanciaModal
          partida={partidaDe(modal.cola[modal.idx])}
          sinNegar={division}
          onRegresar={() => (modal.negados > 0 ? setModal({ ...modal, t: 'regresar' }) : cerrar())}
          onNegar={(tipo) => setModal({ t: 'motivo', tipo, cola: modal.cola, idx: modal.idx, negados: modal.negados })}
        />
      )}

      {modal?.t === 'motivo' && (
        <MotivoModal
          partida={partidaDe(modal.cola[modal.idx])}
          tipo={modal.tipo}
          onCancelar={() => setModal({ t: 'discrepancia', cola: modal.cola, idx: modal.idx, negados: modal.negados })}
          onConfirmar={(motivo) => {
            dispatchRevision({ type: 'negar', codigo: modal.cola[modal.idx], negacion: { tipo: modal.tipo, motivo } });
            sonar('ok');
            const idx = modal.idx + 1;
            if (idx < modal.cola.length) return setModal({ t: 'discrepancia', cola: modal.cola, idx, negados: modal.negados + 1 });
            setModal({ t: 'confirmar', sinDiferencias: false });
          }}
        />
      )}

      {modal?.t === 'regresar' && (
        <AvisoModal
          titulo="¿Regresar a revisión?"
          botones={botonesConfirmar(
            () => setModal({ t: 'discrepancia', cola: modal.cola, idx: modal.idx, negados: modal.negados }),
            () => {
              dispatchRevision({ type: 'quitarNegaciones' });
              cerrar();
            },
          )}
        >
          <TextoAviso>Al regresar a la pantalla de revisión, se restablecerán los productos que se negaron como faltantes.</TextoAviso>
          <TextoAviso>Tendrás que volver a negarlos al terminar.</TextoAviso>
        </AvisoModal>
      )}

      {modal?.t === 'red' && (
        <AvisoModal
          titulo="Tarea incompleta"
          tipo="reloj"
          botones={[
            { label: 'Cancelar', variante: 'error', onClick: cerrar },
            { label: 'Reintentar', variante: 'success', onClick: enviar },
          ]}
        >
          <TextoAviso>Hubo un error de red al finalizar la revisión. Por favor, acércate a un access point y vuelve a intentarlo.</TextoAviso>
        </AvisoModal>
      )}

      {modal?.t === 'paso' && (
        <AvisoRevisionModal
          aviso={modal.avisos[modal.idx]}
          siguiente={modal.siguiente}
          onContinuar={() => (modal.idx + 1 < modal.avisos.length ? setModal({ ...modal, idx: modal.idx + 1 }) : abrirSiguiente(modal))}
        />
      )}

      {modal?.t === 'falla-abrir' && modal.siguiente && (
        <AvisoModal titulo="No se pudo abrir el pedido" tipo="reloj" botones={[{ label: 'Reintentar', variante: 'success', onClick: () => abrirSiguiente(modal) }]}>
          <TextoAviso>
            Hubo un error de red al abrir el pedido {modal.siguiente.id}. Por favor, acércate a un access point y vuelve a intentarlo.
          </TextoAviso>
          <TextoAviso>El pedido {modal.anterior.id} ya quedó revisado.</TextoAviso>
        </AvisoModal>
      )}
    </div>
  );
}
