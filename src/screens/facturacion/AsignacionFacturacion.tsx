/**
 * Asignación de la tarea 35 "FACTURAR Y EMBARCAR PEDIDO" de la ronda (SDD 2026-11-30-empaque-ronda-multipedido ·
 * asignacion-tarea y empacar-pedido). Figma "🧾 Facturación" (6004:1813, 6588:9874).
 *
 * - Tarea de empacar después de la revisión de la ronda: aparece al cerrar la revisión, con los mismos contenedores.
 * - Empaque de la ronda multipedido al confirmar / sin las dos banderas: con `Bandera_FacturacionEnHH` y la de la ronda
 *   (último valor guardado si no se puede consultar) se abre el primer pendiente; sin alguna, "Tarea incompleta". Un
 *   pedido solo solo necesita la primera, como hoy.
 * - Usuario sin permiso o tarea terminada al confirmar la ronda: su mensaje propio, no el genérico.
 * - Pedido de la ronda que no se puede empacar en la HH: "Tarea incompleta" genérico y no se abre nada (sin contar al
 *   retenido, al cancelado, al ya embarcado en Exodus Sucursales ni al que se dejó para allá a mitad del recorrido).
 * - Pedido ya empacado en Exodus Sucursales al aceptar la tarea, retenido, cancelado, petición que no se puede empacar,
 *   retomar con un pedido mandado a Exodus Sucursales: sus avisos antes de abrir el siguiente.
 *
 * Pedido dividido (SDD 2026-12-02-division-factura-hh · asignacion-tarea y empacar-pedido):
 * - Empaque de la división al confirmar / División sin las banderas: con la bandera de división y
 *   `Bandera_FacturacionEnHH` se abre su facturación; sin alguna, "Tarea incompleta" (por etapas: puede revisarse en la
 *   HH y facturarse en Exodus Sucursales). Las banderas de la ronda no cuentan.
 * - Pedido de la división que no se puede facturar en la HH: se evalúan todos sus pedidos; si uno no se puede, su causa
 *   con "Tarea incompleta" y no se factura nada en la HH.
 * - Retomar la facturación de la división: se abre con las facturas ya generadas.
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
import {
  TEXTO_CAUSA,
  alAceptar,
  divisionNoFacturable,
  faltanFacturas,
  llegar,
  pedidosPendientes,
  rondaNoEmpacable,
  tareaTerminada,
  type CausaEmpaque,
  type FacturacionState,
  type PedidoFacturacion,
} from '../../domain/facturacion';
import { empaqueDeDivisionEnHH, empaqueEnHH, situacionEmpaque } from '../../domain/simulacion';
import { sonar } from '../../domain/sonidos';
import { useStore } from '../../store/AppStore';
import { AvisoModal, TextoAviso } from '../surtido/overlays/Avisos';
import { AvisoEmpaqueModal, type AvisoPaso } from './FacturacionModals';
import { SinPermisoModal } from './FacturacionPedido';
import tareas from '../tareas/AsignacionTareas.module.css';

function estado(p: PedidoFacturacion): string {
  switch (p.estado) {
    case 'embarcado':
      return 'Embarcado';
    case 'externo':
      return 'Embarcado en Exodus Sucursales';
    case 'cancelado':
      return 'Cancelado';
    case 'retenido':
      return 'Retenido';
    case 'en-sucursales':
      return 'Por terminar en Exodus Sucursales';
    default:
      if (p.tipo === 'traspaso') return p.traspaso ? 'Traspaso generado, sin embarque' : 'Por generar traspaso';
      return p.factura ? 'Facturado, sin embarque' : 'Por facturar';
  }
}

type Avisos = { lista: AvisoPaso[]; idx: number; siguiente: PedidoFacturacion | null; estado: FacturacionState };

export function AsignacionFacturacion() {
  const navigate = useNavigate();
  const { facturacion, simulacion, setEtapa, terminarFacturacion, mostrarToast, dispatchFacturacion } = useStore();
  const [modal, setModal] = useState<'tarea-incompleta' | 'sin-permiso' | null>(null);
  /** Pedido de la división que no se puede facturar en la HH y su causa. */
  const [causaDivision, setCausaDivision] = useState<{ pedido: string; causa: CausaEmpaque } | null>(null);
  const [avisos, setAvisos] = useState<Avisos | null>(null);
  if (!facturacion) return null;

  const sit = situacionEmpaque(simulacion);
  const total = facturacion.pedidos.length;
  const pendientes = pedidosPendientes(facturacion).length;

  /** Lo que sigue después de los avisos: abrir el siguiente o, si ya no queda nada en la HH, quedarse en la asignación. */
  const abrir = (p: PedidoFacturacion | null, estadoActual: FacturacionState) => {
    setAvisos(null);
    if (!p) {
      // SDD empaque · Pedido ya empacado en Exodus Sucursales al aceptar la tarea: si era el último, regresa a
      // "Asignación de tareas"; si ya no queda nada por empacar, la tarea quedó terminada y se ve la siguiente.
      if (tareaTerminada(estadoActual)) terminarFacturacion();
      return;
    }
    if (llegar(p, sit).tipo === 'sin-permiso') {
      sonar('error');
      return setModal('sin-permiso');
    }
    setEtapa('facturacion');
    navigate('/facturacion');
  };

  const aceptar = () => {
    if (simulacion.facturacionConcluidaEnOtro) {
      terminarFacturacion();
      sonar('ok');
      return mostrarToast({
        kind: 'success',
        title: 'Tarea finalizada',
        message: 'Ya se facturó y embarcó el pedido correctamente desde otro sistema.',
      });
    }
    if (facturacion.division) return aceptarDivision();
    if (!empaqueEnHH(simulacion, total)) return setModal('tarea-incompleta');
    const r = alAceptar(facturacion, sit);
    // El permiso se revisa antes que la evaluación de la ronda: sin permiso no sale el "Tarea incompleta" genérico.
    if (sit.sinPermiso && r.abrir?.tipo === 'cliente' && !r.abrir.factura) {
      sonar('error');
      return setModal('sin-permiso');
    }
    if (!sit.sinPermiso && rondaNoEmpacable(facturacion, sit)) {
      sonar('error');
      return setModal('tarea-incompleta');
    }
    dispatchFacturacion({ type: 'cargar', estado: r.estado });
    if (r.avisos.length > 0) {
      sonar('error');
      return setAvisos({ lista: r.avisos, idx: 0, siguiente: r.abrir, estado: r.estado });
    }
    abrir(r.abrir, r.estado);
  };

  /** SDD división · asignacion-tarea · Empaque de la división al confirmar y empacar-pedido de la división. */
  function aceptarDivision() {
    if (!facturacion) return;
    if (!empaqueDeDivisionEnHH(simulacion)) return setModal('tarea-incompleta');
    // empacar-pedido base · sin el permiso de facturar, su mensaje propio (como en un pedido solo).
    if (sit.sinPermiso && faltanFacturas(facturacion).length > 0) {
      sonar('error');
      return setModal('sin-permiso');
    }
    const no = divisionNoFacturable(facturacion, sit);
    if (no) {
      sonar('error');
      return setCausaDivision({ pedido: no.pedido.id, causa: no.causa });
    }
    setEtapa('facturacion');
    navigate('/facturacion');
  }

  const continuar = () => {
    if (!avisos) return;
    if (avisos.idx + 1 < avisos.lista.length) return setAvisos({ ...avisos, idx: avisos.idx + 1 });
    abrir(avisos.siguiente, avisos.estado);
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
              label={facturacion.rondaId}
              value={pendientes === total ? `${total} ${total === 1 ? 'pedido' : 'pedidos'}` : `${pendientes} de ${total} pedidos por embarcar`}
            />
          </div>
        </div>
        <InfoBlock title="Actividad" icon={activityIcon} iconSize={{ w: 13.482, h: 19.872 }} rows={[{ value: 'FACTURAR Y EMBARCAR PEDIDO' }]} />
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
          rows={facturacion.pedidos.map((p) => ({
            // El pedido dividido no lleva contenedores por pedido: se lista cada pedido de la división.
            label: total > 1 && !facturacion.division ? `Contenedor ${p.letra}` : 'Pedido',
            value: total > 1 ? `${p.tipo === 'traspaso' ? 'Petición ' : ''}${p.id} · ${estado(p)}` : p.id,
          }))}
        />
      </ContentPanel>
      <BottomBar>
        <div className="row">
          <Button asset={botonCancelar} label="Cancelar" className={tareas.half} />
          <Button variant="success" icon="check" label="Aceptar" className={tareas.half} onClick={aceptar} />
        </div>
      </BottomBar>

      {modal === 'tarea-incompleta' && (
        <AvisoModal titulo="Tarea incompleta" tipo="reloj" botones={[{ label: 'Cerrar', variante: 'error', onClick: () => setModal(null) }]}>
          <TextoAviso>
            Esta tarea aún no ha sido finalizada en Exodus Sucursales. Por favor, conclúyela desde ese sistema para poder continuar.
          </TextoAviso>
        </AvisoModal>
      )}
      {modal === 'sin-permiso' && <SinPermisoModal onCerrar={() => setModal(null)} />}
      {causaDivision && (
        <AvisoModal titulo="Tarea incompleta" tipo="reloj" botones={[{ label: 'Cerrar', variante: 'error', onClick: () => setCausaDivision(null) }]}>
          <TextoAviso>
            <b>Pedido {causaDivision.pedido}</b>: {TEXTO_CAUSA[causaDivision.causa].mensaje}
          </TextoAviso>
          <TextoAviso>
            Esta tarea aún no ha sido finalizada en Exodus Sucursales. Por favor, conclúyela desde ese sistema para poder continuar.
          </TextoAviso>
        </AvisoModal>
      )}
      {avisos && <AvisoEmpaqueModal aviso={avisos.lista[avisos.idx]} siguiente={avisos.siguiente} onContinuar={continuar} />}
    </div>
  );
}
