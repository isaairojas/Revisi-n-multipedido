/**
 * "Detalle del producto" de la revisión, como hoy (SDD 2026-11-30-revision-multipedido-ronda: cada pedido se revisa con las reglas de hoy).
 * Figma "🔎 Revisión - Independiente" › Detalle de producto; `AssortmentCheckProductDetailScreen` de exodus-gtm-pwa:
 * - Simplificada (misceláneo) sin revisar: "Cantidad revisada:" con contador y "Confirmar revisión".
 * - Simplificada ya revisada: el contador queda fijo y el botón es "Cancelar revisión".
 * - Escaneable: "Surtido" y "Revisado" de solo lectura; "Cancelar revisión" inhabilitado si no hay revisión.
 *
 * SDD revisión · Corregir un producto en la revisión de la ronda (clarificación 22): en la ronda, "Cancelar revisión" pasa
 * a "Corregir" y solo aparece si el producto ya tiene piezas revisadas en ese pedido. Pide confirmación ("Corregir
 * revisión"); al aceptar, lo revisado vuelve a 0 solo en el pedido en pantalla. En un simplificado reabre el contador y lo
 * guardado se sustituye solo al confirmar. El pedido dividido no cambia: sigue con "Cancelar revisión".
 */
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { AppHeader } from '@ds/components/organisms/AppHeader/AppHeader';
import { ContentPanel } from '@ds/components/organisms/ContentPanel/ContentPanel';
import { BottomBar } from '@ds/components/organisms/BottomBar/BottomBar';
import { Button } from '@ds/components/atoms/Button/Button';
import { LabeledField } from '@ds/components/molecules/LabeledField/LabeledField';
import { ProductSummary } from '@ds/components/molecules/ProductSummary/ProductSummary';
import { AVISOS_REVISION, pedidoEnPantalla } from '../../domain/revision';
import { sonar } from '../../domain/sonidos';
import { useStore } from '../../store/AppStore';
import { CantidadSurtida } from '../surtido/CantidadSurtida';
import { AvisoModal, TextoAviso, botonesConfirmar } from '../surtido/overlays/Avisos';
import { useFoto } from './useFoto';
import styles from './Revision.module.css';

export function DetalleRevision() {
  const { codigo } = useParams();
  const navigate = useNavigate();
  const { revision, dispatchRevision, mostrarToast } = useStore();
  // En el pedido dividido, el producto con la cantidad sumada de todos sus pedidos.
  const pedido = revision ? pedidoEnPantalla(revision) : null;
  const partida = pedido?.partidas.find((x) => x.codigo === codigo);
  const [valor, setValor] = useState(partida ? (partida.revisado > 0 ? partida.revisado : partida.surtido) : 0);
  const foto = useFoto(partida?.imagen ?? '');
  // "Corregir revisión" abierto, y el contador del simplificado reabierto tras aceptar.
  const [confirmando, setConfirmando] = useState(false);
  const [reabierto, setReabierto] = useState(false);

  if (!partida) return <Navigate to="/revision" replace />;

  const volver = () => navigate('/revision');
  const revisado = partida.revisado > 0;
  // En la ronda (no en el pedido dividido) el detalle usa "Corregir".
  const enRonda = !!revision && !revision.division;
  const contadorAbierto = !revisado || reabierto;

  const confirmar = () => {
    if (valor > partida.surtido) {
      sonar('error');
      return mostrarToast({ kind: 'error', ...AVISOS_REVISION.sobrante });
    }
    dispatchRevision({ type: 'fijar', codigo: partida.codigo, cantidad: valor });
    sonar('ok');
    volver();
  };

  const cancelar = () => {
    dispatchRevision({ type: 'fijar', codigo: partida.codigo, cantidad: 0 });
    volver();
  };

  /** Acepta "Corregir revisión": el escaneable vuelve a 0 en este pedido; el simplificado reabre el contador. */
  const corregir = () => {
    setConfirmando(false);
    if (partida.simplificada) return setReabierto(true);
    cancelar();
  };

  return (
    <div className={styles.screen}>
      <AppHeader onBack={volver} />
      <ContentPanel title="Detalle del producto" bottom={124} scroll>
        <div className={styles.detalle}>
          <ProductSummary foto={foto} codigo={partida.codigo} descripcion={partida.descripcion} photoStyle="framed" />
          {partida.simplificada ? (
            <>
              <div className={styles.mitadAncho}>
                <LabeledField label="Surtido" value={partida.surtido} />
              </div>
              <div className={styles.cantidadRevisada}>
                <span>Cantidad revisada:</span>
                <CantidadSurtida valor={valor} maximo={partida.surtido} habilitada={contadorAbierto} onCambiar={setValor} />
              </div>
            </>
          ) : (
            <div className={styles.par}>
              <LabeledField label="Surtido" value={partida.surtido} />
              <LabeledField label="Revisado" value={partida.revisado} />
            </div>
          )}
        </div>
      </ContentPanel>
      <BottomBar>
        <div className="row">
          <Button variant="default" label="Regresar" className={styles.mitad} onClick={volver} />
          {partida.simplificada && contadorAbierto ? (
            <Button variant="success" label="Confirmar revisión" className={styles.mitad} disabled={valor < 1} onClick={confirmar} />
          ) : enRonda ? (
            revisado && <Button variant="error" label="Corregir" className={styles.mitad} onClick={() => setConfirmando(true)} />
          ) : (
            <Button variant="error" label="Cancelar revisión" className={styles.mitad} disabled={!revisado} onClick={cancelar} />
          )}
        </div>
      </BottomBar>
      {confirmando && (
        <AvisoModal titulo="Corregir revisión" botones={botonesConfirmar(() => setConfirmando(false), corregir)}>
          <TextoAviso>¿Deseas regresar a 0 lo revisado de este producto?</TextoAviso>
        </AvisoModal>
      )}
    </div>
  );
}
