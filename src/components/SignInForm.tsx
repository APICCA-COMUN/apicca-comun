// RF-3 (001) · Formulario de correo y contraseña, común a `/entrar` y al diálogo de reautenticación.
// RF-6 (002) · 6.1, 6.3: campos, aviso y envío como bloques; «Entrar» es la acción principal.
// RF-7 (008) · 7.5, 7.7, D-10 (008): «Correo» con su ejemplo y el aviso de error después de «Entrar», sin bloque.
// RF-5 (005): «Mostrar contraseña» con `aria-pressed`, «Entrar» a todo el ancho y un ícono decorativo antes del error.
// RF-3 (001) · Sin spec (decisión del 29-11-2026): si la cuenta tiene segundo factor, el mismo formulario pide el código
// de la aplicación de autenticación, con el foco en el campo nuevo y «Volver» para empezar de nuevo.
import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { isFactorSessionOver, signInMessage } from '../app/authMessages';
import { authCode, useAuthService } from '../data/authService';
import './SignInForm.css';

/** Ojo angular (sin curvas ni círculos), abierto o tachado mientras la contraseña se ve. */
function EyeGlyph({ crossed }: { crossed: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width={22} height={22} aria-hidden="true" focusable="false" className="sign-in-form__glyph">
      <path d="M2 12 L7 6 H17 L22 12 L17 18 H7 Z" />
      <rect x="9.5" y="9.5" width="5" height="5" />
      {crossed && <path d="M4 20 L20 4" />}
    </svg>
  );
}

/** Señal de error: cuadrado con signo de exclamación. */
function AlertGlyph() {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden="true" focusable="false" className="sign-in-form__glyph">
      <rect x="3" y="3" width="18" height="18" />
      <path d="M12 7 V13 M12 16.5 V17" />
    </svg>
  );
}

/** Etiqueta del campo del código TOTP; la comparten el segundo paso de entrar y la inscripción del factor. */
export const TOTP_CODE_LABEL = 'Código de tu aplicación de autenticación';

/**
 * Campo del código de seis cifras de la aplicación de autenticación. Quita los espacios al escribir o pegar
 * («123 456»). Sin spec (decisión del 29-11-2026).
 */
export function TotpCodeField({ value, onChange, inputRef, describedBy }: {
  value: string;
  onChange: (value: string) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  describedBy?: string;
}) {
  return (
    <label>
      {TOTP_CODE_LABEL}
      <input
        ref={inputRef}
        className="block"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        title="Seis cifras"
        required
        {...(describedBy !== undefined ? { 'aria-describedby': describedBy } : {})}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\s+/g, ''))}
      />
    </label>
  );
}

/** Aviso de error con su ícono decorativo antes del texto (RF-5 (005) · 5.4). */
export function SignInError({ text }: { text: string }) {
  return (
    <p role="alert" className="block sign-in-form__error">
      <AlertGlyph />
      {text}
    </p>
  );
}

type SecondStep = { complete(code: string): Promise<void> };

export function SignInForm({ autoFocus = false }: { autoFocus?: boolean }) {
  const auth = useAuthService();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Sin spec (decisión del 29-11-2026): segundo paso con el código TOTP, dentro del mismo formulario.
  const [secondStep, setSecondStep] = useState<SecondStep | null>(null);
  const [code, setCode] = useState('');
  const codeRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  /** A dónde va el foco tras cambiar de paso; `null` al montar, para respetar `autoFocus`. */
  const focusNext = useRef<'code' | 'password' | null>(null);

  useEffect(() => {
    if (focusNext.current === 'code') codeRef.current?.focus();
    if (focusNext.current === 'password') passwordRef.current?.focus();
    focusNext.current = null;
  }, [secondStep]);

  /** Vuelve al primer paso: conserva el correo y pide otra vez la contraseña. */
  function restart() {
    focusNext.current = 'password';
    setSecondStep(null);
    setCode('');
    setPassword('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (secondStep !== null) {
        await secondStep.complete(code);
        return;
      }
      const result = await auth.signIn(email.trim(), password);
      if (result.status === 'second-factor') {
        focusNext.current = 'code';
        // La contraseña ya cumplió su parte: no se queda en memoria durante el segundo paso.
        setPassword('');
        setShown(false);
        setSecondStep({ complete: result.complete });
      }
    } catch (failure) {
      const failed = authCode(failure);
      if (secondStep !== null && isFactorSessionOver(failed)) restart();
      setError(signInMessage(failed));
    } finally {
      setBusy(false);
    }
  }

  if (secondStep !== null) {
    return (
      <form className="sign-in-form" onSubmit={(event) => void submit(event)}>
        <p id="sign-in-form-code-hint" className="sign-in-form__hint">
          Tu cuenta pide un segundo paso. Abre tu aplicación de autenticación y escribe el código de seis cifras que muestra ahora.
        </p>
        <TotpCodeField value={code} onChange={setCode} inputRef={codeRef} describedBy="sign-in-form-code-hint" />
        <button type="submit" className="block action-primary" disabled={busy}>
          Entrar
        </button>
        <button
          type="button"
          className="block action-secondary"
          disabled={busy}
          onClick={() => {
            setError(null);
            restart();
          }}
        >
          Volver
        </button>
        {error !== null && <SignInError text={error} />}
      </form>
    );
  }

  return (
    <form className="sign-in-form" onSubmit={(event) => void submit(event)}>
      <label>
        Correo
        <input className="block" type="email" placeholder="tu@correo.com" autoComplete="email" required autoFocus={autoFocus} value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <div className="sign-in-form__password">
        <label>
          Contraseña
          <input ref={passwordRef} className="block" type={shown ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button
          type="button"
          className="block icon-button sign-in-form__reveal"
          aria-label="Mostrar contraseña"
          aria-pressed={shown}
          onClick={() => setShown((value) => !value)}
        >
          <EyeGlyph crossed={shown} />
        </button>
      </div>
      <button type="submit" className="block action-primary" disabled={busy}>
        Entrar
      </button>
      {error !== null && <SignInError text={error} />}
    </form>
  );
}
