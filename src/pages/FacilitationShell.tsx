// RF-1 (001), RF-4 (001), RF-5 (001), RF-6 (002) · 6.1, 6.3, RF-7 (003) · 7.9,
// RF-13 (019) · 13.1, 13.2, D-T7 (019), RF-18 (019) · 18.1, D-T12 (019) · Armazón común de las páginas de facilitación:
// solo para quien facilita, navegación entre ellas, listas sin viñeta con filas como bloques, enlace abreviado con
// acción de copiar al portapapeles y un solo h1 por página, también sin permiso (RF-2 (024) · 2.1, D-T2 (024)); sin sesión ofrece
// entrar y volver a la página (RF-9 (024) · 9.1, 9.2, D-T12 (024)).
// RF-3 (001) · Sin spec (decisión del 29-11-2026): compuerta del segundo factor. Donde se exige (`factorRequired`, fuera de
// la demo y las pruebas), una sesión de Facilitación que no entró con TOTP no ve el contenido: sin factor inscrito, lo
// inscribe con `TotpSetup`; con factor pero sesión anterior a la inscripción, se le pide salir y volver a entrar.
// Es solo la interfaz: quien exige el factor es el servidor.
import { useEffect, useState, type ReactNode } from 'react';
import { FACILITATION_MENU, isCurrentSection } from '../../shared/domain/navigation';
import { Link, useRoute } from '../app/router';
import { useSession, useSignOut, type PersonSession } from '../app/session';
import { usePageTitle } from '../app/usePageTitle';
import { SignInLink } from '../components/SignInLink';
import { TotpSetup } from '../components/TotpSetup';
import { ApiClientError } from '../data/api';
import { useAuthService, type FactorState } from '../data/authService';
import './Facilitation.css';

const AREA = 'Facilitación';

/** Mensaje en español de un error del servidor; uno que no sea tipificado cae en el genérico. */
export function errorText(error: unknown): string {
  return error instanceof ApiClientError ? error.message : 'No se pudo completar la acción. Inténtalo de nuevo.';
}

/** El servidor devuelve la ruta (`/registro/<token>`); la persona necesita la URL completa para compartirla. */
export const absoluteLink = (path: string): string =>
  path.startsWith('http://') || path.startsWith('https://') ? path : `${window.location.origin}${path}`;

/** Muestra la ruta sin el origen; para tokens largos abrevia con «…» para no desbordar en pantallas angostas. */
export function shortenLink(path: string): string {
  const prefix = '/registro/';
  if (path.startsWith(prefix)) {
    const token = path.slice(prefix.length);
    if (token.length > 12) {
      return `${prefix}…${token.slice(-6)}`;
    }
  }
  return path;
}

/** Estado del segundo factor de la sesión de Facilitación vigente (`uid`), o `failed` si no se pudo leer. */
type FactorCheck = { uid: string; state: FactorState | 'failed' };

/** Lee el estado del segundo factor cuando se exige y la sesión es de Facilitación. */
function useFactorCheck(uid: string | null): FactorCheck | null {
  const auth = useAuthService();
  const [check, setCheck] = useState<FactorCheck | null>(null);
  useEffect(() => {
    if (!auth.factorRequired) return;
    // Al salir se olvida el estado: la próxima sesión, aunque sea de la misma cuenta, se comprueba de nuevo.
    if (uid === null) {
      setCheck(null);
      return;
    }
    let live = true;
    auth.factorState().then(
      (state) => live && setCheck({ uid, state }),
      () => live && setCheck({ uid, state: 'failed' }),
    );
    return () => {
      live = false;
    };
  }, [auth, uid]);
  return check;
}

export function FacilitationShell({ title, children }: { title: string; children: (session: PersonSession) => ReactNode }) {
  const session = useSession();
  const { path } = useRoute();
  const auth = useAuthService();
  const signOut = useSignOut();
  const facilitatorUid = session.status === 'person' && session.role === 'facilitator' ? session.uid : null;
  const factor = useFactorCheck(facilitatorUid);
  /** Acaba de inscribir el factor y se cerró la sesión para entrar con el código. */
  const [justEnrolled, setJustEnrolled] = useState(false);
  // Sin spec (QA de Agy del 29-11-2026): cuando la compuerta del segundo factor reemplaza el contenido, la página ya no es la
  // pedida («Invitaciones»): su título, en la pestaña y en el h1, es «Facilitación».
  const gated =
    auth.factorRequired &&
    facilitatorUid !== null &&
    factor !== null &&
    factor.uid === facilitatorUid &&
    (factor.state === 'failed' || !factor.state.signedInWithTotp);
  const heading = gated ? AREA : title;
  usePageTitle(gated ? { contentTitle: AREA } : { area: AREA, contentTitle: title });

  if (session.status === 'loading') return <p>Cargando…</p>;
  if (session.status !== 'person' || session.role !== 'facilitator') {
    const visitor = session.status === 'visitor';
    return (
      <section>
        <h1>{title}</h1>
        {visitor && justEnrolled ? (
          <p role="status">
            Tu aplicación de autenticación quedó inscrita. Entra de nuevo con tu contraseña y el código que muestra la aplicación.
          </p>
        ) : (
          <p>{visitor ? 'Esta página es solo para quienes facilitan. Entra con tu cuenta para verla.' : 'Esta página es solo para quienes facilitan.'}</p>
        )}
        {visitor ? <SignInLink /> : null}
      </section>
    );
  }
  if (auth.factorRequired) {
    if (factor === null || factor.uid !== session.uid) return <p>Cargando…</p>;
    const state = factor.state;
    if (state === 'failed') {
      return (
        <section>
          <h1>{heading}</h1>
          <p role="alert">No pudimos comprobar tu segundo factor. Recarga la página para intentarlo de nuevo.</p>
        </section>
      );
    }
    if (!state.signedInWithTotp && !state.enrolled) {
      return (
        <section className="facilitation">
          <h1>{heading}</h1>
          <TotpSetup
            email={state.email}
            onDone={() => {
              setJustEnrolled(true);
              void signOut();
            }}
          />
        </section>
      );
    }
    if (!state.signedInWithTotp) {
      return (
        <section>
          <h1>{heading}</h1>
          <p>
            Tu cuenta ya tiene una aplicación de autenticación, pero esta sesión empezó antes de inscribirla. Sal y vuelve a
            entrar con tu contraseña y el código de la aplicación.
          </p>
          <button type="button" className="block action-primary" onClick={() => void signOut()}>
            Salir
          </button>
        </section>
      );
    }
  }
  return (
    <section className="facilitation">
      <nav aria-label="Facilitación" className="facilitation__nav">
        {FACILITATION_MENU.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="menu-link"
            {...(isCurrentSection(item.href, path) ? { 'aria-current': 'page' as const } : {})}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <h1>{title}</h1>
      {children(session)}
    </section>
  );
}

/** Lista que llega de la fuente; `rows` es `null` mientras carga y `failed` si la lectura falló. */
export function useRows<T>(subscribe: (callback: (rows: T[]) => void, onError: () => void) => () => void) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => subscribe(setRows, () => setFailed(true)), [subscribe]);
  return { rows, failed };
}

/** Enlace de invitación abreviado, con botón para copiar el enlace completo (RF-13 (019) · 13.2, D-T7 (019)). */
export function LinkBox({ path }: { path: string }) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  // Cada intento monta un aviso nuevo, para que el lector lo anuncie también la segunda vez (RNF-1 (019)).
  const [attempt, setAttempt] = useState(0);
  const url = absoluteLink(path);
  const abbreviated = shortenLink(path);

  const copy = async () => {
    setAttempt((count) => count + 1);
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard no disponible');
      }
      await navigator.clipboard.writeText(url);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  return (
    <span className="link-box">
      <code>{abbreviated}</code>{' '}
      <button type="button" className="block action-secondary" onClick={() => void copy()}>
        Copiar enlace
      </button>
      {copyState === 'idle' ? null : (
        <span key={attempt} role="status" className="link-box__status">
          {copyState === 'copied' ? 'Enlace copiado.' : 'No se pudo copiar automáticamente. Copia el enlace a mano:'}
        </span>
      )}
      {copyState === 'failed' ? (
        <input
          type="text"
          readOnly
          value={url}
          aria-label="Enlace completo de la invitación"
          className="block link-box__manual"
          onFocus={(event) => event.currentTarget.select()}
        />
      ) : null}
    </span>
  );
}
