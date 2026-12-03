/**
 * Asignación de la tarea de revisión de la ronda (SDD 2026-11-30-revision-multipedido-ronda · asignacion-tarea).
 *
 * - Tarea de revisión después del surtido de la ronda: al finalizar el surtido queda cargada "REVISAR PEDIDO CLIENTE"
 *   de la misma ronda.
 * - Revisión de la ronda multipedido al confirmar: con la revisión independiente y la de revisión multipedido, se abre
 *   en su primer pedido pendiente; "No es posible iniciar esta tarea" si la orden no está surtida. No se pregunta
 *   "Tarea iniciada previamente" (clarificación 3).
 * - Ronda multipedido sin las dos banderas: "Tarea incompleta" como hoy. Si la bandera de revisión multipedido no se
 *   puede consultar, vale el último valor guardado o, si nunca se consultó, apagada (catalogo-bandera-sucursal).
 * - revision-surtido · Pedido de la ronda cancelado: si el primer pendiente se canceló, su aviso antes de abrir el
 *   siguiente; si ya no queda ninguno, "Revisión finalizada".
 * - revision-surtido · Retomar la revisión de la ronda: los finalizados se marcan y se retoma en el primero que falta.
 *
 * Pedido dividido (SDD 2026-12-02-division-factura-hh · asignacion-tarea): con la bandera de división y la revisión
 * independiente se abre la revisión de toda la división; sin alguna de las dos, "Tarea incompleta" como hoy, aunque la
 * sucursal tenga las banderas de la ronda multipedido. "Orden no surtida al iniciar revisión" sigue aplicando.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import userIcon from '@assets/icons/user.svg';
import tareaIcon from '@assets/icons/user-tarea.svg';
import activityIcon from '@assets/icons/activity.svg';
import calendarIcon from '@assets/icons/calendar.svg';
import receiptIcon from '@assets/icons/receipt.svg';
import botonCancelar from '@assets/icons/boton-cancelar.svg';
import { AppHeader } from '@ds/components/organisms/AppHeader/AppHeader';
import { ContentPanel } from '@ds/components/organisms/ContentPanel/ContentPanel';
import { BottomBar } from '@ds/components/organisms/BottomBar/BottomBar';
import { Button } from '@ds/components/atoms/Button/Button';
import { LabeledField } from '@ds/components/molecules/LabeledField/LabeledField';
import { InfoBlock } from '@ds/components/molecules/InfoBlock/InfoBlock';
import { EMPLEADO, TAREA } from '../../mocks/ronda';
import { alAbrirRevision, pedidosPendientes, type PasoRevision, type PedidoRevision } from '../../domain/revision';
import { revisionDeDivisionEnHH, revisionDeRondaEnHH } from '../../domain/simulacion';
import { sonar } from '../../domain/sonidos';
import { useStore } from '../../store/AppStore';
import { AvisoModal, TextoAviso } from '../surtido/overlays/Avisos';
import { AvisoRevisionModal } from './RevisionModals';
import tareas from '../tareas/AsignacionTareas.module.css';

type Aviso = 'sin-bandera' | 'no-surtida';

const ESTADO: Record<PedidoRevision['estado'], string> = {
  pendiente: 'Por revisar',
  revisado: 'Revisado',
  retirado: 'Retirado de la ronda',
  cancelado: 'Cancelado',
  negado: 'Cancelado',
  externo: 'Revisado en Exodus Sucursales',
};

export function AsignacionRevision() {
  const navigate = useNavigate();
  const { revision, simulacion, setEtapa, dispatchRevision, cargarFacturacion, mostrarToast } = useStore();
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [paso, setPaso] = useState<(PasoRevision & { idx: number }) | null>(null);
  if (!revision) return null;

  const total = revision.pedidos.length;
  const pendientes = pedidosPendientes(revision).length;

  const abrir = () => {
    setAviso(null);
    setPaso(null);
    setEtapa('revision');
    navigate('/revision');
  };

  const aceptar = () => {
    if (revision.division) {
      if (!revisionDeDivisionEnHH(simulacion)) return setAviso('sin-bandera');
      if (simulacion.revisionNoSurtida) return setAviso('no-surtida');
      return abrir();
    }
    if (total > 1 && !revisionDeRondaEnHH(simulacion)) return setAviso('sin-bandera');
    if (simulacion.revisionNoSurtida) return setAviso('no-surtida');
    const r = alAbrirRevision(revision, simulacion.canceladosRevision);
    if (r.avisos.length === 0) return abrir();
    dispatchRevision({ type: 'cargar', estado: r.estado });
    sonar('error');
    setPaso({ ...r, idx: 0 });
  };

  /** Después del último aviso: se abre el siguiente o, si no queda ninguno, "Revisión finalizada" y la tarea 35. */
  const continuar = () => {
    if (!paso) return;
    if (paso.idx + 1 < paso.avisos.length) return setPaso({ ...paso, idx: paso.idx + 1 });
    if (paso.siguiente) return abrir();
    setPaso(null);
    cargarFacturacion(paso.estado);
    mostrarToast({ kind: 'success', title: 'Revisión finalizada', message: 'Se revisó toda la mercancía del pedido correctamente.' });
  };

  return (
    <div className={tareas.screen}>
      <AppHeader backLabel="Menú" />
      <ContentPanel title="Asignación de tareas" paddingBottom={22} align="start" bottom={124} scroll>
        <div className={tareas.section}>
          <div className={tareas.sectionTitle}>
            <img src={userIcon} alt="" width={11.458} height={11.458} />
            <p>Empleado</p>
          </div>
          <div className={tareas.fieldWidth}>
            <LabeledField labelWidth="hug" label={EMPLEADO.id} value={EMPLEADO.nombre} />
          </div>
        </div>
        <div className={tareas.section}>
          <div className={tareas.sectionTitle}>
            <img src={tareaIcon} alt="" width={11.161} height={13.708} />
            <p>Tarea asignada</p>
          </div>
          <div className={tareas.fieldWidth}>
            <LabeledField
              labelWidth="hug"
              label={revision.rondaId}
              value={pendientes === total ? `${total} ${total === 1 ? 'pedido' : 'pedidos'}` : `${pendientes} de ${total} pedidos por revisar`}
            />
          </div>
        </div>
        <InfoBlock title="Actividad" icon={activityIcon} iconSize={{ w: 13.482, h: 19.872 }} rows={[{ value: 'REVISAR PEDIDO CLIENTE' }]} />
        <InfoBlock
          title="Fecha"
          icon={calendarIcon}
          iconSize={{ w: 14.589, h: 16.21 }}
          rows={[
            { label: 'Fecha inicio:', value: TAREA.fecha },
            { label: 'Hora inicio:', value: TAREA.hora },
          ]}
        />
        <InfoBlock
          title={TAREA.documentoLabel}
          icon={receiptIcon}
          iconSize={{ w: 13.482, h: 17.159 }}
          rows={revision.pedidos.map((p) => ({
            // El pedido dividido no lleva contenedores por pedido: se lista cada pedido de la división.
            label: total > 1 && !revision.division ? `Contenedor ${p.letra}` : 'Pedido',
            value: total > 1 ? `${p.traspaso ? 'Petición ' : ''}${p.id} · ${ESTADO[p.estado]}` : p.id,
          }))}
        />
      </ContentPanel>
      <BottomBar>
        <div className="row">
          <Button asset={botonCancelar} label="Cancelar" className={tareas.half} />
          <Button variant="success" icon="check" label="Aceptar" className={tareas.half} onClick={aceptar} />
        </div>
      </BottomBar>

      {aviso === 'sin-bandera' && (
        <AvisoModal titulo="Tarea incompleta" tipo="reloj" botones={[{ label: 'Cerrar', variante: 'error', onClick: () => setAviso(null) }]}>
          <TextoAviso>
            Esta tarea aún no ha sido finalizada en Exodus Sucursales. Por favor, conclúyela desde ese sistema para poder continuar.
          </TextoAviso>
        </AvisoModal>
      )}
      {aviso === 'no-surtida' && (
        <AvisoModal titulo="No es posible iniciar esta tarea" tipo="reloj" botones={[{ label: 'Cerrar', variante: 'error', onClick: () => setAviso(null) }]}>
          <TextoAviso>La orden no se encuentra surtida, es necesario que se surta para poder revisarla.</TextoAviso>
        </AvisoModal>
      )}
      {paso && <AvisoRevisionModal aviso={paso.avisos[paso.idx]} siguiente={paso.siguiente} onContinuar={continuar} />}
    </div>
  );
}
