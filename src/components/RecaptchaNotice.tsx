// RF-4 (001), RF-3 (001) · Sin spec (decisión del 29-11-2026): aviso de reCAPTCHA en `/solicitar` y `/entrar`. Los términos de
// reCAPTCHA lo exigen porque el sitio oculta su insignia (`.grecaptcha-badge`, `src/styles/base.css`); App Check está en
// `src/data/appCheck.ts`, que también da los enlaces.
import { RECAPTCHA_PRIVACY_URL, RECAPTCHA_TERMS_URL } from '../data/appCheck';

export function RecaptchaNotice() {
  return (
    <p className="recaptcha-notice">
      Este sitio está protegido por reCAPTCHA. Se aplican la{' '}
      <a className="enlace-texto" href={RECAPTCHA_PRIVACY_URL} target="_blank" rel="noopener noreferrer">
        Política de privacidad
      </a>{' '}
      y las{' '}
      <a className="enlace-texto" href={RECAPTCHA_TERMS_URL} target="_blank" rel="noopener noreferrer">
        Condiciones del servicio
      </a>{' '}
      de Google.
    </p>
  );
}
