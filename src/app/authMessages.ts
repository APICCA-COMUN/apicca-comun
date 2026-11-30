// RF-3 (001) · Textos de los errores de Firebase Auth al entrar y al restablecer la contraseña.
// RF-3 (001) · Sin spec (decisión del 29-11-2026): textos del segundo factor TOTP, al entrar y al inscribirlo.
import { messageFor } from '../../shared/domain/messages';

/** Mismo texto para correo o contraseña incorrectos: no revela cuál falló (RF-3 (001)). */
export const BAD_CREDENTIALS = 'El correo o la contraseña no coinciden.';
export const SIGN_IN_FAILED = 'No pudimos iniciar tu sesión. Inténtalo de nuevo.';
export const RESET_LINK_INVALID = 'Este enlace venció o ya se usó. Puedes pedir otro.';
export const RESET_SENT =
  'Si el correo tiene una cuenta, te enviaremos un enlace para elegir una contraseña nueva. Revisa tu bandeja.';

// Segundo factor (Sin spec, decisión del 29-11-2026).
export const CODE_INVALID = 'El código no coincide. Escribe el que muestra ahora tu aplicación de autenticación.';
export const CODE_MISSING = 'Escribe el código de seis cifras de tu aplicación de autenticación.';
export const CODE_EXPIRED = 'Se acabó el tiempo para usar este código. Empieza de nuevo.';
export const FACTOR_SESSION_INVALID = 'Pasó demasiado tiempo desde que escribiste tu contraseña. Empieza de nuevo.';
export const EMAIL_UNVERIFIED = 'Tu correo aún no está verificado. Pide a Facilitación que verifique tu correo.';
export const RECENT_LOGIN_REQUIRED = 'Por seguridad, escribe otra vez tu contraseña para continuar.';
export const PASSWORD_MISMATCH = 'La contraseña no coincide.';
export const TOTP_SETUP_FAILED = 'No pudimos inscribir tu aplicación de autenticación. Inténtalo de nuevo.';

/** Textos del segundo factor que valen igual al entrar y al inscribirlo; `undefined` si el código no es de este grupo. */
function factorMessage(code: string | undefined): string | undefined {
  switch (code) {
    case 'auth/invalid-verification-code':
      return CODE_INVALID;
    case 'auth/missing-verification-code':
      return CODE_MISSING;
    case 'auth/code-expired':
      return CODE_EXPIRED;
    case 'auth/invalid-multi-factor-session':
      return FACTOR_SESSION_INVALID;
    case 'auth/unverified-email':
      return EMAIL_UNVERIFIED;
    case 'auth/requires-recent-login':
      return RECENT_LOGIN_REQUIRED;
    case 'auth/too-many-requests':
      // El umbral y la duración los fija Firebase Auth (RF-3 (001)).
      return messageFor('rate-limited');
    default:
      return undefined;
  }
}

/** El segundo paso ya no sirve y hay que volver a la contraseña. */
export function isFactorSessionOver(code: string | undefined): boolean {
  return code === 'auth/code-expired' || code === 'auth/invalid-multi-factor-session';
}

export function signInMessage(code: string | undefined): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return BAD_CREDENTIALS;
    default:
      return factorMessage(code) ?? SIGN_IN_FAILED;
  }
}

/** Errores al inscribir el factor: aquí solo se pide la contraseña, así que decirlo no revela nada. */
export function totpSetupMessage(code: string | undefined): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return PASSWORD_MISMATCH;
    default:
      return factorMessage(code) ?? TOTP_SETUP_FAILED;
  }
}

export function isResetLinkError(code: string | undefined): boolean {
  return code === 'auth/expired-action-code' || code === 'auth/invalid-action-code' || code === 'auth/user-disabled';
}
