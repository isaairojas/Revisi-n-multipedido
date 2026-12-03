/**
 * Aviso entre pedidos de la ronda (revisión y empaque): "Continúa con: <letra> · Pedido <número> · <cliente>" o, hacia la
 * petición de traspaso del empaque, "Continúa con: <letra> · Petición <número> · Sucursal <destino>". Solo se confirma
 * con ✓ (SDD 2026-11-30-revision-multipedido-ronda · Paso al siguiente pedido de la ronda; 2026-11-30-empaque-ronda-multipedido
 * · Paso al siguiente pedido del empaque de la ronda y Aviso de paso con la petición de traspaso). Sin nodo en Figma.
 */
import type { ReactNode } from 'react';
import iconoPregunta from '@assets/icons/modal-icono-pregunta.svg';
import { ModalHeader, ModalIcon, ModalSheet } from '@ds/components/organisms/ModalSheet/ModalSheet';
import { Button } from '@ds/components/atoms/Button/Button';
import { ContenedorLetra } from '../surtido/Contenedores';
import overlays from '../surtido/overlays/overlays.module.css';
import styles from './Revision.module.css';

export type Destino = { letra: string; rotulo: 'Pedido' | 'Petición'; numero: string; detalle: string };

export function ContinuaCon({ destino }: { destino: Destino }) {
  return (
    <div className={overlays.transicion}>
      <span className={overlays.transicionEtiqueta}>Continúa con</span>
      <span className={`${overlays.transicionPedido} ${styles.transicionConLetra}`}>
        <ContenedorLetra letra={destino.letra} size={26} /> {destino.rotulo} {destino.numero}
      </span>
      <span className={overlays.transicionCliente}>{destino.detalle}</span>
    </div>
  );
}

/** Aviso de la ronda con título, texto, "Continúa con…" (si queda algo) y solo ✓. */
export function AvisoRondaModal({
  titulo,
  children,
  siguiente,
  icono = iconoPregunta,
  onContinuar,
}: {
  titulo: string;
  children?: ReactNode;
  siguiente: Destino | null;
  icono?: string;
  onContinuar: () => void;
}) {
  return (
    <ModalSheet icon={<ModalIcon src={icono} inset="-2.84% -2.27% -0.56% -1.14%" />} gap={10} doubleShadow>
      <div className={overlays.col} style={{ gap: 18 }}>
        <ModalHeader title={titulo} gap={18} />
        {children && <p className={overlays.text}>{children}</p>}
        {siguiente && <ContinuaCon destino={siguiente} />}
        <Button variant="success" icon="check" label="Continuar" className={overlays.full} onClick={onContinuar} />
      </div>
    </ModalSheet>
  );
}
