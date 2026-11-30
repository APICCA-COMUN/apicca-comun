// RF-3 (001) · Sin spec (decisión del 29-11-2026): inscripción del segundo factor TOTP de Facilitación. Pide la contraseña,
// muestra la clave en grupos de cuatro con «Copiar clave» (el patrón del portapapeles de `LinkBox`), un enlace `otpauth://`
// para abrirla en la aplicación de autenticación, el plazo para terminar y el consejo de guardarla en dos aplicaciones,
// porque no hay códigos de respaldo; después pide el primer código. Sin QR: una biblioteca nueva chocaría con «ninguna
// dependencia nueva». La clave vive solo en el estado de este componente: nunca se registra ni se guarda.
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { isFactorSessionOver, totpSetupMessage } from '../app/authMessages';
import { authCode, useAuthService, type TotpEnrollmentSecret } from '../data/authService';
import { colombiaTime, groupSecretKey } from '../../shared/domain/secondFactor';
import { SITE_NAME } from '../../shared/domain';
import { SignInError, TotpCodeField } from './SignInForm';
import './SignInForm.css';
import './TotpSetup.css';

/** Copia la clave al portapapeles; si no se puede, la deja seleccionable a mano (como `LinkBox`). */
function SecretKey({ secretKey }: { secretKey: string }) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  // Cada intento monta un aviso nuevo, para que el lector lo anuncie también la segunda vez (RNF-1 (019)).
  const [attempt, setAttempt] = useState(0);
  const compact = secretKey.replace(/\s+/g, '');

  const copy = async () => {
    setAttempt((count) => count + 1);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard no disponible');
      await navigator.clipboard.writeText(compact);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  return (
    <div className="totp-setup__key">
      <code>{groupSecretKey(compact)}</code>
      <button type="button" className="block action-secondary" onClick={() => void copy()}>
        Copiar clave
      </button>
      {copyState === 'idle' ? null : (
        <span key={attempt} role="status" className="totp-setup__status">
          {copyState === 'copied' ? 'Clave copiada.' : 'No se pudo copiar automáticamente. Copia la clave a mano:'}
        </span>
      )}
      {copyState === 'failed' ? (
        <input
          type="text"
          readOnly
          value={compact}
          aria-label="Clave completa"
          className="block totp-setup__manual"
          onFocus={(event) => event.currentTarget.select()}
        />
      ) : null}
    </div>
  );
}

export function TotpSetup({ email, onDone }: { email: string | null; onDone: () => void }) {
  const auth = useAuthService();
  const passwordHelpId = useId();
  const [password, setPassword] = useState('');
  const [secret, setSecret] = useState<TotpEnrollmentSecret | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const keyRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // Al cambiar de paso, el foco va al comienzo del paso nuevo; al montar no se mueve.
  useEffect(() => {
    if (!moved.current) return;
    if (secret === null) passwordRef.current?.focus();
    else keyRef.current?.focus();
  }, [secret]);

  async function start(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const next = await auth.startTotpEnrollment(password);
      moved.current = true;
      setPassword('');
      setSecret(next);
    } catch (failure) {
      setError(totpSetupMessage(authCode(failure)));
    } finally {
      setBusy(false);
    }
  }

  async function finish(event: FormEvent) {
    event.preventDefault();
    if (secret === null) return;
    setBusy(true);
    setError(null);
    try {
      await auth.finishTotpEnrollment(secret, code);
      setSecret(null);
      onDone();
    } catch (failure) {
      const failed = authCode(failure);
      if (isFactorSessionOver(failed)) {
        // La clave venció: se descarta y se vuelve a pedir la contraseña para generar otra.
        moved.current = true;
        setSecret(null);
        setCode('');
      }
      setError(totpSetupMessage(failed));
    } finally {
      setBusy(false);
    }
  }

  if (secret === null) {
    return (
      <div className="totp-setup">
        <h2>Activa el segundo factor</h2>
        <p>
          Para usar Facilitación, tu cuenta necesita un segundo factor: un código de seis cifras que cambia cada 30 segundos
          y que te da una aplicación de autenticación, en tu teléfono o en tu gestor de contraseñas.
        </p>
        <form className="sign-in-form" onSubmit={(event) => void start(event)}>
          {/* Sin spec (QA de Agy del 29-11-2026): «Contraseña» sola confundía; se dice de cuál y para qué se pide. */}
          <label>
            Tu contraseña de APICCA
            <input
              ref={passwordRef}
              className="block"
              type="password"
              autoComplete="current-password"
              aria-describedby={passwordHelpId}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <p id={passwordHelpId} className="sign-in-form__hint">
            Para confirmar que eres tú antes de agregar el segundo factor.
          </p>
          <button type="submit" className="block action-primary" disabled={busy}>
            Continuar
          </button>
          {error !== null && <SignInError text={error} />}
        </form>
      </div>
    );
  }

  const deadline = colombiaTime(secret.enrollmentCompletionDeadline);
  // La etiqueta y el emisor van codificados: Firebase arma la URI sin codificarlos y «APICCA COMÚN» lleva espacio y tilde.
  const uri = secret.generateQrCodeUrl(encodeURIComponent(email ?? ''), encodeURIComponent(SITE_NAME));
  return (
    <div className="totp-setup">
      <h2 ref={keyRef} tabIndex={-1}>
        Agrega la clave a tu aplicación
      </h2>
      <p>Escribe o pega esta clave en tu aplicación de autenticación, como una cuenta nueva con clave de configuración.</p>
      <SecretKey secretKey={secret.secretKey} />
      <a className="block action-secondary" href={uri}>
        Abrir en la aplicación de autenticación
      </a>
      <p>
        <strong>Guárdala en dos aplicaciones:</strong> la de tu teléfono y tu gestor de contraseñas. No hay códigos de
        respaldo: si pierdes las dos, no podrás usar Facilitación hasta que quien administra el proyecto quite el factor.
      </p>
      <p>
        {deadline === null
          ? 'Termina pronto: la clave vence a los pocos minutos y después hay que empezar de nuevo.'
          : `Termina antes de las ${deadline} (hora de Colombia); después, la clave vence y hay que empezar de nuevo.`}
      </p>
      <form className="sign-in-form" onSubmit={(event) => void finish(event)}>
        <TotpCodeField value={code} onChange={setCode} />
        <button type="submit" className="block action-primary" disabled={busy}>
          Terminar
        </button>
        {error !== null && <SignInError text={error} />}
      </form>
    </div>
  );
}
