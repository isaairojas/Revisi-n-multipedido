/**
 * Modales del empaque de la ronda (SDD 2026-11-30-empaque-ronda-multipedido, sobre `2026-10-27-empacar-pedido` y
 * `2026-10-27-empacar-traspaso`). Base: los del prototipo hermano "Solicitud anticipada Uber" (mismo design system),
 * ajustados a Figma "🚚 Embarque":
 *   Nuevo embarque 6157:11984 (paquetería y comentario obligatorios) · Embarque creado 6157:13886
 *   Agregar embarque 6166:14379 · Selector 6166:14971 / 6166:15187 · Factura agregada 6178:15407
 *   Factura sin timbrar (🧾 Facturación 6953:10868; botón "Entendido" y sin reintento de timbrado, como la spec base)
 * Nuevos de la ronda: `AvisoEmpaqueModal` (paso entre pedidos y pedidos saltados), `TraspasoCreadoModal` y
 * `NuevoEmbarqueTraspasoModal` (petición de traspaso de la ronda).
 *
 * SDD 2026-12-02-ajustes-impresion-embarque-hh: en "Agregar embarque" la paquetería y el comentario del embarque elegido
 * se pueden cambiar y se guardan solo al confirmar. SDD 2026-12-02-division-factura-hh: `plural` cuando lo que se liga
 * son todas las facturas del pedido dividido.
 */
import { useState } from 'react';
import iconoPlus from '@assets/icons/modal-icono-embarque-plus.svg';
import iconoCheck from '@assets/icons/modal-icono-embarque-check.svg';
import iconoPregunta from '@assets/icons/modal-icono-pregunta.svg';
import iconoNegado from '@assets/icons/modal-icono-negado.svg';
import grupo45 from '@assets/icons/grupo-45-cancelar.svg';
import { ModalHeader, ModalIcon, ModalSheet } from '@ds/components/organisms/ModalSheet/ModalSheet';
import { Button } from '@ds/components/atoms/Button/Button';
import { FloatingLabelInput } from '@ds/components/molecules/FloatingLabelInput/FloatingLabelInput';
import {
  MAX_COMENTARIO,
  TEXTO_CAUSA,
  cambiosEmbarqueValidos,
  detalleDe,
  paqueteriaInicial,
  rotuloDe,
  textoEmbarque,
  type AvisoEmpaque,
  type Embarque,
  type PedidoFacturacion,
} from '../../domain/facturacion';
import { AvisoRondaModal, type Destino } from '../revision/ContinuaCon';
import { AvisoModal, TextoAviso } from '../surtido/overlays/Avisos';
import styles from './FacturacionModals.module.css';

const ICONO = '-2.84% -2.27% -0.56% -1.14%';
const iconPlus = <ModalIcon src={iconoPlus} inset={ICONO} />;
const iconCheck = <ModalIcon src={iconoCheck} inset={ICONO} />;

/** Lista desplegable sencilla con el estilo de los selectores de la demo. */
function Selector({ etiqueta, valor, opciones, onElegir }: { etiqueta: string; valor: string | null; opciones: string[]; onElegir: (v: string) => void }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div className={styles.campo}>
      <FloatingLabelInput label={etiqueta} placeholder={etiqueta} value={valor ?? ''} isSelect labelFont="select" onClick={() => setAbierto((a) => !a)} />
      {abierto && (
        <div className={styles.opciones} role="listbox" aria-label={etiqueta}>
          {opciones.map((o) => (
            <button
              type="button"
              role="option"
              aria-selected={o === valor}
              key={o}
              className={styles.opcion}
              onClick={() => {
                onElegir(o);
                setAbierto(false);
              }}
            >
              {o}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Campo "Comentario" (multilínea, obligatorio, hasta 50 caracteres). */
function Comentario({ valor, onCambiar }: { valor: string; onCambiar: (v: string) => void }) {
  return (
    <label className={styles.comentario}>
      <span className={styles.comentarioEtiqueta}>Comentario</span>
      <textarea
        value={valor}
        maxLength={Math.max(MAX_COMENTARIO, valor.length)}
        placeholder="Campo obligatorio"
        onChange={(e) => onCambiar(e.target.value)}
        aria-label="Comentario"
      />
    </label>
  );
}

/* ---------- Nuevo embarque — 6157:11984 ---------- */
export function NuevoEmbarqueModal({
  hayActivos,
  opciones,
  onCancel,
  onConfirm,
}: {
  /** Se llegó desde "Agregar embarque" (sí hay activos): no se dice que no existen. */
  hayActivos: boolean;
  /** SDD paquetería · Opciones de paquetería del embarque nuevo (Uber y BlueGo donde operan, Paqueterías siempre). */
  opciones: string[];
  onCancel: () => void;
  onConfirm: (paqueteria: string, comentario: string) => void;
}) {
  // SDD paquetería · Sin preselección por la paquetería del pedido / Paqueterías como única opción.
  const [paqueteria, setPaqueteria] = useState<string | null>(paqueteriaInicial(opciones));
  const [comentario, setComentario] = useState('');
  const listo = !!paqueteria && comentario.trim().length > 0;
  return (
    <ModalSheet icon={iconPlus} gap={10} doubleShadow>
      <div className={styles.col} style={{ gap: 16 }}>
        <ModalHeader title="Nuevo embarque" />
        <div className={styles.text}>
          {!hayActivos && <p>No existe un embarque activo para este cliente.</p>}
          <p>¿Continuar con la creación de un nuevo embarque?</p>
        </div>
        <Selector etiqueta="Paquetería" valor={paqueteria} opciones={opciones} onElegir={setPaqueteria} />
        <Comentario valor={comentario} onCambiar={setComentario} />
        <div className={styles.buttons}>
          <Button asset={grupo45} label="Cancelar" className={styles.flex1} onClick={onCancel} />
          <Button
            variant="success"
            icon="check"
            label="Aceptar"
            disabled={!listo}
            className={styles.flex1}
            onClick={() => listo && onConfirm(paqueteria!, comentario.trim())}
          />
        </div>
      </div>
    </ModalSheet>
  );
}

/* ---------- Embarque creado — 6157:13886 ---------- */
export function EmbarqueCreadoModal({ numero, traspaso, plural, onConfirm }: { numero: string; traspaso?: boolean; plural?: boolean; onConfirm: () => void }) {
  return (
    <ModalSheet icon={iconCheck} gap={10} doubleShadow>
      <div className={styles.col} style={{ gap: 18 }}>
        <ModalHeader title="Embarque creado" />
        <p className={styles.text}>
          Se registró correctamente el embarque para {traspaso ? 'este traspaso' : plural ? 'estas facturas' : 'esta factura'}.
        </p>
        <div className={styles.box}>
          <p className={styles.boxTitle}>No. de embarque</p>
          <p className={styles.boxValue}>{numero}</p>
        </div>
        <Button variant="success" icon="check" checkWidth={31.012} label="Aceptar" className={styles.full} onClick={onConfirm} />
      </div>
    </ModalSheet>
  );
}

/* ---------- Agregar embarque (elección) — 6166:14379 ---------- */
export function AgregarEmbarqueEleccionModal({
  cantidad,
  traspaso,
  plural,
  onNuevo,
  onAgregar,
  onCancel,
}: {
  cantidad: number;
  traspaso?: boolean;
  plural?: boolean;
  onNuevo: () => void;
  onAgregar: () => void;
  onCancel: () => void;
}) {
  const sujeto = traspaso ? 'compatible' : 'activo para este mismo cliente';
  const sujetos = traspaso ? 'compatibles' : 'activos para este mismo cliente';
  return (
    <ModalSheet icon={iconPlus} gap={10} doubleShadow>
      <div className={styles.col} style={{ gap: 18 }}>
        <ModalHeader title="Agregar embarque" />
        <div className={styles.text}>
          <p>
            {cantidad === 1 ? `Existe 1 embarque ${sujeto}.` : `Existen ${cantidad} embarques ${sujetos}.`}
          </p>
          <p>¿Deseas agregar {traspaso ? 'este traspaso' : plural ? 'estas facturas' : 'esta factura'} a uno existente o generar uno nuevo?</p>
        </div>
        <div className={styles.buttons}>
          <Button variant="default" label="Nuevo embarque" className={styles.flex1} onClick={onNuevo} />
          <Button variant="success" label="Agregar existente" className={styles.flex1} onClick={onAgregar} />
        </div>
        <Button variant="error" icon="cross" label="Cancelar" className={styles.full} onClick={onCancel} />
      </div>
    </ModalSheet>
  );
}

/** Lo que el usuario cambió del embarque existente (solo lo que cambió; se guarda al confirmar). */
export type CambiosEmbarque = { paqueteria?: string; comentario?: string };

/* ---------- Agregar embarque (selector) — 6166:14971 / 6166:15187 ---------- */
/**
 * SDD 2026-12-02-ajustes-impresion-embarque-hh · embarque-pedido:
 * - Orden de los embarques compatibles: llegan ya ordenados del más viejo al más nuevo, todos, sin búsqueda ni filtro.
 * - Cambiar paquetería y comentario del embarque existente: al elegir uno se ven su paquetería y su comentario y se pueden
 *   cambiar (mismo catálogo y reglas que al crear uno); la regla del comentario solo aplica si se edita.
 * - Guardar los cambios del embarque al confirmar: se devuelven con ✔; con ✘ no se guarda nada.
 * La preselección con un solo compatible no cambia.
 */
export function AgregarEmbarqueSelectorModal({
  embarques,
  opciones,
  plural,
  onCancel,
  onConfirm,
}: {
  embarques: Embarque[];
  /** SDD paquetería · Opciones al cambiar la paquetería del embarque existente: solo las de la sucursal. */
  opciones: string[];
  plural?: boolean;
  onCancel: () => void;
  onConfirm: (embarqueId: string, cambios: CambiosEmbarque) => void;
}) {
  const inicial = embarques.length === 1 ? embarques[0] : null;
  const [seleccion, setSeleccion] = useState<string | null>(inicial?.id ?? null);
  const [paqueteria, setPaqueteria] = useState<string | null>(inicial?.paqueteria ?? null);
  const [comentario, setComentario] = useState(inicial?.comentario ?? '');
  const [editado, setEditado] = useState(false);
  const sel = embarques.find((e) => e.id === seleccion) ?? null;
  // Se puede dejar la que tiene (p. ej. transporte interno) o cambiarla a una de las opciones; una vez cambiada, el
  // combo ya no ofrece transporte interno.
  const listo = !!sel && !!paqueteria && cambiosEmbarqueValidos(paqueteria, comentario, editado, [sel.paqueteria, ...opciones]);

  const elegir = (texto: string) => {
    const e = embarques.find((x) => textoEmbarque(x) === texto) ?? null;
    setSeleccion(e?.id ?? null);
    setPaqueteria(e?.paqueteria ?? null);
    setComentario(e?.comentario ?? '');
    setEditado(false);
  };

  const confirmar = () => {
    if (!sel || !listo) return;
    onConfirm(sel.id, {
      ...(paqueteria !== sel.paqueteria ? { paqueteria: paqueteria! } : {}),
      ...(editado && comentario.trim() !== sel.comentario ? { comentario: comentario.trim() } : {}),
    });
  };

  return (
    <ModalSheet icon={iconPlus} gap={10} doubleShadow>
      <div className={styles.col} style={{ gap: 16 }}>
        <ModalHeader title="Agregar embarque" />
        <p className={styles.text}>Seleccione el embarque al que desea agregar {plural ? 'las facturas' : 'la factura'}:</p>
        <Selector etiqueta="Embarque" valor={sel ? textoEmbarque(sel) : null} opciones={embarques.map(textoEmbarque)} onElegir={elegir} />
        {/* Como en Figma, los dos campos se ven siempre; se llenan con los del embarque elegido y ya no son de solo lectura. */}
        <Selector etiqueta="Paquetería" valor={paqueteria} opciones={opciones} onElegir={setPaqueteria} />
        <Comentario
          valor={comentario}
          onCambiar={(v) => {
            setComentario(v);
            setEditado(true);
          }}
        />
        <div className={styles.buttons}>
          <Button asset={grupo45} label="Cancelar" className={styles.flex1} onClick={onCancel} />
          <Button variant="success" icon="check" label="Aceptar" disabled={!listo} className={styles.flex1} onClick={confirmar} />
        </div>
      </div>
    </ModalSheet>
  );
}

/* ---------- Factura agregada — 6178:15407 ---------- */
export function FacturaAgregadaModal({
  embarque,
  traspaso,
  plural,
  onConfirm,
}: {
  embarque: Embarque;
  traspaso?: boolean;
  plural?: boolean;
  onConfirm: () => void;
}) {
  const titulo = traspaso ? 'Traspaso agregado' : plural ? 'Facturas agregadas' : 'Factura agregada';
  return (
    <ModalSheet icon={iconCheck} gap={10} doubleShadow>
      <div className={styles.col} style={{ gap: 18 }}>
        <ModalHeader title={traspaso ? 'Traspaso agregado al embarque' : titulo} />
        <p className={styles.text}>{titulo} correctamente al embarque:</p>
        <div className={styles.box}>
          <p className={styles.boxTitle}>No. de embarque</p>
          <p className={styles.boxValue}>{embarque.id}</p>
          <p className={styles.boxDetail}>
            ({embarque.facturas} facturas) {embarque.fecha}
          </p>
        </div>
        <Button variant="success" icon="check" checkWidth={31.012} label="Aceptar" className={styles.full} onClick={onConfirm} />
      </div>
    </ModalSheet>
  );
}

/* ---------- Factura sin timbrar — 6953:10868 (empacar-pedido base · Factura creada sin timbrar) ---------- */
export function FacturaSinTimbrarModal({ folio, onContinuar }: { folio: string; onContinuar: () => void }) {
  return (
    <ModalSheet icon={<ModalIcon src={iconoPregunta} inset={ICONO} />} gap={10} doubleShadow>
      <div className={styles.col} style={{ gap: 18 }}>
        <ModalHeader title="Factura sin timbrar" />
        <div className={styles.text}>
          <p>
            La factura <b>{folio}</b> se creó correctamente, pero no se pudo timbrar: el código postal fiscal no coincide con el RFC
            del cliente.
          </p>
          <p>Puedes embarcarla; el timbrado queda pendiente en Exodus Sucursales.</p>
        </div>
        <Button variant="success" label="Entendido" className={styles.full} onClick={onContinuar} />
      </div>
    </ModalSheet>
  );
}

/* ---------- Traspaso creado (empacar-traspaso · Confirmación y envío a la sucursal destino) ---------- */
export function TraspasoCreadoModal({ numero, onConfirm }: { numero: string; onConfirm: () => void }) {
  return (
    <ModalSheet icon={iconCheck} gap={10} doubleShadow>
      <div className={styles.col} style={{ gap: 18 }}>
        <ModalHeader title="Traspaso creado" />
        <div className={styles.box}>
          <p className={styles.boxTitle}>No. de traspaso</p>
          <p className={styles.boxValue}>{numero}</p>
        </div>
        <p className={styles.text}>El traspaso se enviará a la sucursal destino.</p>
        <Button variant="success" icon="check" checkWidth={31.012} label="Aceptar" className={styles.full} onClick={onConfirm} />
      </div>
    </ModalSheet>
  );
}

/* ---------- Embarque nuevo del traspaso local (embarque-traspaso) ---------- */
/**
 * SDD 2026-12-10-paqueteria-tres-opciones-embarque-hh · embarque-traspaso · Captura del embarque nuevo del traspaso
 * local (clarificaciones 1 y 7): ya no es transporte interno fijo; pide una de las opciones de paquetería (mismas reglas
 * que el pedido) y un comentario obligatorio de hasta 50 caracteres.
 */
export function NuevoEmbarqueTraspasoModal({
  hayActivos,
  opciones,
  onCancel,
  onConfirm,
}: {
  /** Se llegó desde la elección (sí hay compatibles): no se dice que no existen. */
  hayActivos: boolean;
  opciones: string[];
  onCancel: () => void;
  onConfirm: (paqueteria: string, comentario: string) => void;
}) {
  const [paqueteria, setPaqueteria] = useState<string | null>(paqueteriaInicial(opciones));
  const [comentario, setComentario] = useState('');
  const listo = !!paqueteria && comentario.trim().length > 0;
  return (
    <ModalSheet icon={iconPlus} gap={10} doubleShadow>
      <div className={styles.col} style={{ gap: 16 }}>
        <ModalHeader title="Nuevo embarque" />
        <div className={styles.text}>
          {!hayActivos && <p>No existe un embarque compatible para este traspaso.</p>}
          <p>¿Continuar con la creación de un nuevo embarque?</p>
        </div>
        <Selector etiqueta="Paquetería" valor={paqueteria} opciones={opciones} onElegir={setPaqueteria} />
        <Comentario valor={comentario} onCambiar={setComentario} />
        <div className={styles.buttons}>
          <Button asset={grupo45} label="Cancelar" className={styles.flex1} onClick={onCancel} />
          <Button
            variant="success"
            icon="check"
            label="Aceptar"
            disabled={!listo}
            className={styles.flex1}
            onClick={() => listo && onConfirm(paqueteria!, comentario.trim())}
          />
        </div>
      </div>
    </ModalSheet>
  );
}

/* ---------- Avisos de la ronda (SDD 2026-11-30-empaque-ronda-multipedido; sin nodo en Figma) ---------- */
export const destinoEmpaque = (p: PedidoFacturacion): Destino => ({ letra: p.letra, rotulo: rotuloDe(p), numero: p.id, detalle: detalleDe(p) });

/** Aviso que se confirma con ✓: el paso entre pedidos (lo que quedó ligado) o un pedido que se salta o no se empaca. */
export type AvisoPaso = { tipo: 'embarcado'; pedido: PedidoFacturacion; embarqueId: string } | AvisoEmpaque;

/**
 * - embarque-pedido · Paso al siguiente pedido del empaque de la ronda / Aviso de paso con la petición de traspaso:
 *   "Pedido <letra> embarcado" (también al embarcar la petición; Producto, 2026-12-03) con "Continúa con…".
 * - empacar-pedido · Pedido ya empacado en Exodus Sucursales al aceptar la tarea: "Pedido <letra> ya embarcado en Exodus
 *   Sucursales".
 * - empacar-pedido · Pedido de la ronda cancelado después de la revisión / Pedido retenido en la ronda: "Pedido <letra>
 *   cancelado" / "Pedido <letra> retenido".
 * - La causa de un pedido o de la petición que no se empaca en la HH, como en un pedido solo (sin "Continúa con…").
 */
export function AvisoEmpaqueModal({ aviso, siguiente, onContinuar }: { aviso: AvisoPaso; siguiente: PedidoFacturacion | null; onContinuar: () => void }) {
  const { pedido } = aviso;
  const destino = siguiente ? destinoEmpaque(siguiente) : null;
  const peticion = pedido.tipo === 'traspaso';
  const nombre = `${peticion ? 'Petición' : 'Pedido'} ${pedido.letra}`;
  switch (aviso.tipo) {
    case 'embarcado':
      return (
        <AvisoRondaModal titulo={`Pedido ${pedido.letra} embarcado`} siguiente={destino} onContinuar={onContinuar}>
          {peticion ? 'El traspaso de la petición' : 'El pedido'} <b>{pedido.id}</b> quedó en el embarque <b>{aviso.embarqueId}</b>.
        </AvisoRondaModal>
      );
    case 'externo':
      return (
        <AvisoRondaModal titulo={`${nombre} ya ${peticion ? 'embarcada' : 'embarcado'} en Exodus Sucursales`} siguiente={destino} onContinuar={onContinuar}>
          Se ligó a un embarque desde Exodus Sucursales; ya no se empaca en la HH.
        </AvisoRondaModal>
      );
    case 'cancelado':
      return (
        <AvisoRondaModal titulo={`${nombre} cancelado`} siguiente={destino} icono={iconoNegado} onContinuar={onContinuar}>
          El pedido <b>{pedido.id}</b> se canceló y no se factura.
        </AvisoRondaModal>
      );
    case 'retenido':
      return (
        <AvisoRondaModal titulo={`${nombre} retenido`} siguiente={destino} icono={iconoNegado} onContinuar={onContinuar}>
          El pedido <b>{pedido.id}</b> está retenido y no se factura; se termina cuando lo liberen.
        </AvisoRondaModal>
      );
    case 'causa': {
      const t = TEXTO_CAUSA[aviso.causa];
      return (
        <AvisoRondaModal titulo={t.titulo} siguiente={null} icono={iconoNegado} onContinuar={onContinuar}>
          <b>{nombre} · {pedido.id}</b>: {t.mensaje}
        </AvisoRondaModal>
      );
    }
  }
}

/* ---------- Opciones de paquetería que no se pueden consultar ---------- */

/**
 * SDD paquetería · Uber y BlueGo por sucursal / No se puede saber si la sucursal opera Uber o BlueGo (clarificación 13):
 * aviso con "Reintentar"; no se crea el embarque y la tarea sigue pendiente. Texto provisional: la spec no lo fija.
 */
export function OpcionesNoConsultadasModal({ onCerrar, onReintentar }: { onCerrar: () => void; onReintentar: () => void }) {
  return (
    <AvisoModal
      titulo="Se produjo un error"
      tipo="reloj"
      botones={[
        { label: 'Cancelar', variante: 'error', onClick: onCerrar },
        { label: 'Reintentar', variante: 'success', onClick: onReintentar },
      ]}
    >
      <TextoAviso>No fue posible consultar las opciones de paquetería. Por favor, vuelve a intentarlo.</TextoAviso>
    </AvisoModal>
  );
}
