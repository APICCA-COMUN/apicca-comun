// RF-13 (001), RF-6 (002), RF-13 (002) · 13.1, 13.3 · Control de visibilidad de la ficha: hace público o privado un ápice. Quien lo muestra decide
// con `canChangeVisibility` si la persona puede verlo; la op lo vuelve a comprobar en el servidor.
// Hacer privado y hacer público son secundarias: la 001 no les pide confirmación ni motivo (RF-6 (002) · 6.3).
// Sin spec (análisis de seguridad del 29-11-2026), A6: la única excepción es hacer público un Ápice con ubicación exacta: antes avisa
// que cualquier visitante verá el punto y pide un segundo paso («Hacer público de todos modos» o «Cancelar»).
import { useEffect, useRef, useState } from 'react';
import type { Visibility } from '../../shared/domain/apice';
import { ConditionTag } from './ConditionTag';
import { api, ApiClientError, type ApiOps, type OpClient } from '../data/api';
import { MAKE_PUBLIC_EXACT_NOTICE } from './locationText';

interface Props {
  id: string;
  visibility: Visibility;
  /** Sin spec (análisis de seguridad del 29-11-2026), A6: el Ápice tiene ubicación exacta guardada. */
  exactLocation?: boolean;
  client?: OpClient<ApiOps>;
}

export function VisibilityControl({ id, visibility, exactLocation = false, client = api }: Props) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const target: Visibility = visibility === 'public' ? 'private' : 'public';
  const [confirming, setConfirming] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const needsConfirmation = target === 'public' && exactLocation;
  const focusAfter = useRef<'cancel' | 'trigger' | null>(null);

  // El foco sigue al paso que se muestra: «Cancelar» al abrir el aviso y el botón de origen al cerrarlo.
  useEffect(() => {
    if (focusAfter.current === 'cancel') cancelRef.current?.focus();
    else if (focusAfter.current === 'trigger') triggerRef.current?.focus();
    focusAfter.current = null;
  }, [confirming]);

  // Sin spec (QA de Agy del 29-11-2026): Esc cancela la confirmación, igual que «Cancelar» (el foco vuelve a «Hacer público»).
  const cancel = () => {
    focusAfter.current = 'trigger';
    setConfirming(false);
  };

  const change = async () => {
    setConfirming(false);
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      await client.call('setVisibility', { id, visibility: target });
      setNotice(target === 'public' ? 'El ápice ahora es público.' : 'El ápice ahora es privado.');
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'No se pudo cambiar la visibilidad. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Visibilidad">
      <p className="c-cuerpo">
        Este ápice es <ConditionTag condition="visibility">{visibility === 'public' ? 'público' : 'privado'}</ConditionTag>
        {visibility === 'public' ? ': cualquier persona lo ve.' : ': solo lo ven las cuentas con sesión.'}
        {visibility === 'public' ? ' Si lo haces privado, dejará de verse para quien no tenga sesión.' : ''}
      </p>
      {confirming && needsConfirmation ? (
        <div
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            cancel();
          }}
        >
          <p role="alert" className="block">{MAKE_PUBLIC_EXACT_NOTICE}</p>
          <div className="button-group">
            <button type="button" className="c-enlace action-secondary" disabled={busy} onClick={() => void change()}>
              Hacer público de todos modos
            </button>
            <button
              type="button"
              ref={cancelRef}
              className="c-enlace action-secondary"
              onClick={cancel}
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          ref={triggerRef}
          className="c-enlace action-secondary"
          disabled={busy}
          onClick={() => {
            if (needsConfirmation) {
              setNotice(null);
              setError(null);
              focusAfter.current = 'cancel';
              setConfirming(true);
            } else void change();
          }}
        >
          {target === 'public' ? 'Hacer público' : 'Hacer privado'}
        </button>
      )}
      {notice === null ? null : <p role="status" className="block">{notice}</p>}
      {error === null ? null : <p role="alert" className="block">{error}</p>}
    </section>
  );
}
