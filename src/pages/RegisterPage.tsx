// RF-2 (001), RF-3 (020) · /registro/:token: crea el acceso con el correo de la invitación (D-T15 (001)).
// RF-13 (003) · 13.1, 13.2, D-T19 (003): formulario en un lote angosto; «Entrar» es un enlace de texto.
// RF-6 (002) · 6.1, 6.3: campos, avisos y envío como bloques; «Crear mi acceso» es la acción principal.
// Ante cualquier error del servidor conserva lo escrito mientras la página siga abierta.
// RF-6 (017): inicia sesión con el servicio de autenticación de `src/data/`, como Entrar.
// Sin spec (decisión del 29-11-2026): al abrir la página se llama a `api` (`inspectInvitation`), que carga reCAPTCHA para App Check;
// por eso lleva el aviso (`RecaptchaNotice`), como `/solicitar` y `/entrar`.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { messageFor } from '../../shared/domain/messages';
import { isSignedIn, useSession } from '../app/session';
import { Link, navigate } from '../app/router';
import { usePageTitle } from '../app/usePageTitle';
import { RecaptchaNotice } from '../components/RecaptchaNotice';
import { SignedInNotice } from '../components/SignedInNotice';
import { api, ApiClientError, type ApiOps } from '../data/api';
import { useAuthService } from '../data/authService';

export interface RegisterOps {
  inspect(token: string): Promise<ApiOps['inspectInvitation']['out']>;
  register(input: ApiOps['register']['in']): Promise<ApiOps['register']['out']>;
}

export const realRegisterOps: RegisterOps = {
  inspect: (token) => api.call('inspectInvitation', { token }),
  register: (input) => api.call('register', input),
};

const NEW_INVITATION = 'Pide una invitación nueva a un facilitador.';

/** Mensaje de un error; los de invitación indican qué hacer (RF-2 (001)), y los inesperados no filtran su detalle. */
function describe(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.code.startsWith('invitation-') ? `${error.message} ${NEW_INVITATION}` : error.message;
  }
  return 'No pudimos completar el registro. Revisa tu conexión e inténtalo de nuevo.';
}

type Inspection =
  | { kind: 'loading' }
  | { kind: 'ready'; email: string }
  | { kind: 'account-exists' }
  | { kind: 'rejected'; message: string };

export function RegisterPage({ token, ops = realRegisterOps }: { token: string; ops?: RegisterOps }) {
  usePageTitle({ contentTitle: 'Crear acceso' });
  const session = useSession();
  const auth = useAuthService();
  const [inspection, setInspection] = useState<Inspection>({ kind: 'loading' });
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** La cuenta ya existe, pero el inicio de sesión falló: no se vuelve a registrar, solo se entra. */
  const [created, setCreated] = useState(false);
  /** Envío en curso: frena un segundo envío síncrono antes de que `busy` llegue a pintarse. */
  const sendingRef = useRef(false);
  /** El aviso de cuenta creada: al desmontarse el formulario, el foco se lleva aquí en vez de perderse en `<body>`. */
  const createdNotice = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let current = true;
    // Otra invitación: se descarta lo que dependía de la anterior (el aviso de cuenta creada y el correo ya comprobado).
    setCreated(false);
    setInspection({ kind: 'loading' });
    ops
      .inspect(token)
      .then((view) => {
        if (!current) return;
        if (view.state === 'expired') setInspection({ kind: 'rejected', message: `${messageFor('invitation-expired')} ${NEW_INVITATION}` });
        else if (view.state === 'accepted') setInspection({ kind: 'rejected', message: `${messageFor('invitation-used')} ${NEW_INVITATION}` });
        else if (view.accountExists) setInspection({ kind: 'account-exists' });
        else setInspection({ kind: 'ready', email: view.email });
      })
      .catch((e: unknown) => {
        if (current) setInspection({ kind: 'rejected', message: describe(e) });
      });
    return () => {
      current = false;
    };
  }, [token, ops]);

  // Al reemplazar el formulario por el aviso, el foco (que estaba en «Crear mi acceso») cae en `<body>`: se lleva al aviso.
  useEffect(() => {
    if (created) createdNotice.current?.focus({ preventScroll: true });
  }, [created]);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (inspection.kind !== 'ready' || created || sendingRef.current) return;
    sendingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      try {
        await ops.register({ token, password, name, username });
      } catch (e: unknown) {
        setError(describe(e));
        return;
      }
      try {
        const signedIn = await auth.signIn(inspection.email, password);
        // Sin spec (decisión del 29-11-2026): una cuenta recién creada no tiene segundo factor; si lo pidiera, se pasa a entrar.
        if (signedIn.status === 'second-factor') {
          setCreated(true);
          return;
        }
      } catch {
        // El registro ya tuvo éxito: reintentar chocaría con «invitation-used», así que se pasa a entrar.
        setCreated(true);
        return;
      }
      navigate('/');
    } finally {
      sendingRef.current = false;
      setBusy(false);
    }
  }

  if (isSignedIn(session)) {
    return (
      <div className="lot lot--access">
        <h1>Crear acceso</h1>
        <SignedInNotice />
      </div>
    );
  }
  return (
    <div className="lot lot--access">
      <h1>Crear acceso</h1>
      {inspection.kind === 'loading' && <p role="status" className="block">Comprobando tu invitación…</p>}
      {inspection.kind === 'rejected' && <p role="alert" className="block">{inspection.message}</p>}
      {inspection.kind === 'account-exists' && (
        <p>
          Este correo ya tiene una cuenta. <Link href="/entrar" className="enlace-texto">Entrar</Link>
        </p>
      )}
      {inspection.kind === 'ready' && created && (
        <p role="status" className="block" tabIndex={-1} ref={createdNotice}>
          {/* Propuesta del asistente: texto del aviso cuando la cuenta quedó creada pero el inicio de sesión falló. */}
          Tu cuenta quedó creada, pero no pudimos iniciar tu sesión. Entra con tu correo y tu contraseña.{' '}
          <Link href="/entrar" className="enlace-texto">Entrar</Link>
        </p>
      )}
      {inspection.kind === 'ready' && !created && (
        <form onSubmit={(e) => void submit(e)}>
          <label>
            Correo
            <input className="block" type="email" value={inspection.email} readOnly />
          </label>
          <label>
            Contraseña
            <input className="block" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <label>
            Nombre
            <input className="block" type="text" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Nombre de usuario
            <input className="block" type="text" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} />
          </label>
          {error !== null && <p role="alert" className="block">{error}</p>}
          <button type="submit" className="block action-primary" disabled={busy}>
            Crear mi acceso
          </button>
        </form>
      )}
      <RecaptchaNotice />
    </div>
  );
}
