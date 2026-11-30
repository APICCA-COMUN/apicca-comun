// RF-9 (024) · 9.2, D-T12 (024): «Entrar» vuelve a esta página.
// RF-5 (024) · 5.2, D-T8 (024): la fecha de cada versión va en forma larga, con su hora.
// RF-12 (001), RF-6 (002) · 6.1, 6.3; RF-4 (003) · 4.6; RF-12 (003) · 12.1, 12.5; RF-3 (003) · 3.3,
// RF-18 (019) · 18.1, D-T12 (019) · Historial de un ápice: versiones de la más reciente a la más antigua con quién y cuándo, y
// restaurar una versión anterior como versión nueva (con manejo de conflicto y de ápice archivado; «Restaurar» es secundaria).
// El título de la página es h1 en todos los estados.
// Sin spec (QA de Agy del 29-11-2026): la lista de versiones va sin viñetas (`lot-list`), con «Volver al Ápice» bajo el título, y
// quien puede restaurar pero no fijar la ubicación (ni autora ni Facilitación) lee una nota, enlazada a cada «Restaurar», de que
// la ubicación vigente no cambia (el servidor la conserva en ese caso: `restoreVersion.ts`).
import { useEffect, useId, useMemo, useState } from 'react';
import { canEdit, canSeeHistory, canSetLocation, type ApiceViewer } from '../../shared/domain/access';
import { formatLongDateTime } from '../../shared/domain/dates';
import { Link } from '../app/router';
import { useSession, type PersonSession } from '../app/session';
import { usePageTitle } from '../app/usePageTitle';
import { SignInLink } from '../components/SignInLink';
import { api, ApiClientError, type ApiOps, type OpClient } from '../data/api';
import { firestoreHistorySource, type ApiceHead, type HistorySource, type VersionRow } from '../data/versions';

interface Props {
  id: string;
  source?: HistorySource;
  client?: OpClient<ApiOps>;
}

const KIND_LABELS = { create: 'Creación', edit: 'Edición' } as const;

/** Fecha larga y hora de un guardado, en hora de Colombia (RF-5 (024) · 5.2). */
function formatWhen(at: VersionRow['savedAt']): string {
  return formatLongDateTime(at);
}

export function ApiceHistory({ id, source = firestoreHistorySource, client = api }: Props) {
  usePageTitle({ area: 'Ápices', contentTitle: 'Historial' });
  const session = useSession();
  if (session.status === 'loading') return <p>Cargando…</p>;
  if (session.status !== 'person') {
    return (
      <section>
        <h1>Historial</h1>
        <p>El historial es solo para cuentas con sesión activa.</p>
        <SignInLink />
      </section>
    );
  }
  return <History id={id} source={source} client={client} session={session} />;
}

type Conflict = { n: number; currentVersion: number };

function History({ id, source, client, session }: Required<Props> & { session: PersonSession }) {
  const [head, setHead] = useState<ApiceHead | null | undefined>(undefined);
  useEffect(() => source.onApice(id, setHead), [source, id]);

  const viewer: ApiceViewer = { uid: session.uid, role: session.role, status: 'active' };
  const allowed = head != null && canSeeHistory(viewer, head);

  if (head === undefined) return <p>Cargando…</p>;
  if (!allowed) {
    return (
      <section>
        <h1>Historial</h1>
        <p>No se encontró el ápice.</p>
      </section>
    );
  }
  const canRestore = canEdit(viewer, head);
  return <Versions id={id} head={head} source={source} client={client} canRestore={canRestore} keepsLocation={canRestore && !canSetLocation(viewer, head)} />;
}

/** Sin spec (QA de Agy del 29-11-2026): lo que el servidor hace al restaurar cuando quien restaura no es la autora ni Facilitación. */
const KEEPS_LOCATION_NOTE = 'Restaurar recupera el contenido de esta versión; la ubicación vigente no cambia.';

function Versions({ id, head, source, client, canRestore, keepsLocation }: { id: string; head: ApiceHead; source: HistorySource; client: OpClient<ApiOps>; canRestore: boolean; keepsLocation: boolean }) {
  const noteId = useId();
  const [rows, setRows] = useState<VersionRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  useEffect(() => source.onVersions(id, setRows, () => setFailed(true)), [source, id]);
  const sorted = useMemo(() => [...(rows ?? [])].sort((a, b) => b.n - a.n), [rows]);

  const restore = async (n: number, baseVersion: number) => {
    setBusy(true);
    setNotice(null);
    setError(null);
    setConflict(null);
    try {
      const result = await client.call('restoreVersion', { id, n, baseVersion });
      if (result.ok) setNotice(`La versión ${n} quedó como versión ${result.version}.`);
      else setConflict({ n, currentVersion: result.current.version });
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'No se pudo restaurar la versión. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  // La nota solo sale si hay algo que restaurar; los botones «Restaurar» la tienen como descripción (aria-describedby).
  const hasRestorable = canRestore && sorted.some((row) => row.n !== head.version);
  const noteFor = keepsLocation && hasRestorable ? { 'aria-describedby': noteId } : {};

  return (
    <section className="lot">
      <h1>Historial</h1>
      <p>
        <Link href={`/apices/${id}`} className="c-enlace">Volver al Ápice</Link>
      </p>
      {head.isArchived ? <p>Este ápice está archivado: no se pueden restaurar versiones.</p> : null}
      {keepsLocation && hasRestorable ? <p id={noteId}>{KEEPS_LOCATION_NOTE}</p> : null}
      {notice === null ? null : <p role="status" className="block">{notice}</p>}
      {error === null ? null : <p role="alert" className="block">{error}</p>}
      {conflict === null ? null : (
        <p role="alert" className="block">
          Alguien guardó otra versión mientras tanto; no se restauró nada.{' '}
          <button type="button" className="block action-secondary" disabled={busy} {...noteFor} onClick={() => void restore(conflict.n, conflict.currentVersion)}>
            Restaurar sobre la versión vigente
          </button>
        </p>
      )}
      {failed ? <p role="alert" className="block">No se pudo leer el historial.</p> : null}
      <ul className="lot-list" aria-label="Versiones">
        {sorted.map((row) => (
          <li key={row.n} className="block">
            <strong>Versión {row.n}</strong> · {row.kind === 'restore' ? `Restaurada de la versión ${row.restoredFromN ?? '?'}` : KIND_LABELS[row.kind]} ·{' '}
            por {row.savedByUsername} · {formatWhen(row.savedAt)}
            {canRestore && row.n !== head.version ? (
              <>
                {' '}
                <button type="button" className="block action-secondary" disabled={busy} {...noteFor} onClick={() => void restore(row.n, head.version)}>
                  Restaurar
                </button>
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
