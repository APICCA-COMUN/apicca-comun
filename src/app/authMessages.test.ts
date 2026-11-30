// RF-3 (001) · Textos de los errores de Firebase Auth; Sin spec (decisión del 29-11-2026): los del segundo factor TOTP.
import { describe, expect, it } from 'vitest';
import { messageFor } from '../../shared/domain/messages';
import { BAD_CREDENTIALS, isFactorSessionOver, SIGN_IN_FAILED, signInMessage, TOTP_SETUP_FAILED, totpSetupMessage } from './authMessages';

const FACTOR_TEXTS: Array<[string, string]> = [
  ['auth/invalid-verification-code', 'El código no coincide. Escribe el que muestra ahora tu aplicación de autenticación.'],
  ['auth/missing-verification-code', 'Escribe el código de seis cifras de tu aplicación de autenticación.'],
  ['auth/code-expired', 'Se acabó el tiempo para usar este código. Empieza de nuevo.'],
  ['auth/invalid-multi-factor-session', 'Pasó demasiado tiempo desde que escribiste tu contraseña. Empieza de nuevo.'],
  ['auth/unverified-email', 'Tu correo aún no está verificado. Pide a Facilitación que verifique tu correo.'],
  ['auth/requires-recent-login', 'Por seguridad, escribe otra vez tu contraseña para continuar.'],
];

describe('authMessages', () => {
  it('RF-3 (001): correo o contraseña incorrectos dan el mismo texto al entrar', () => {
    for (const code of ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email']) {
      expect(signInMessage(code)).toBe(BAD_CREDENTIALS);
    }
    expect(signInMessage('auth/too-many-requests')).toBe(messageFor('rate-limited'));
    expect(signInMessage(undefined)).toBe(SIGN_IN_FAILED);
    expect(signInMessage('auth/multi-factor-auth-required')).toBe(SIGN_IN_FAILED);
  });

  it.each(FACTOR_TEXTS)('RF-3 (001): %s tiene un texto claro al entrar y al inscribir el factor', (code, text) => {
    expect(signInMessage(code)).toBe(text);
    expect(totpSetupMessage(code)).toBe(text);
  });

  it('RF-3 (001): al inscribir el factor, la contraseña equivocada se dice tal cual', () => {
    expect(totpSetupMessage('auth/invalid-credential')).toBe('La contraseña no coincide.');
    expect(totpSetupMessage('auth/wrong-password')).toBe('La contraseña no coincide.');
    expect(totpSetupMessage('auth/too-many-requests')).toBe(messageFor('rate-limited'));
    expect(totpSetupMessage(undefined)).toBe(TOTP_SETUP_FAILED);
  });

  it('RF-3 (001): solo el código vencido y la sesión de verificación inválida obligan a empezar de nuevo', () => {
    expect(isFactorSessionOver('auth/code-expired')).toBe(true);
    expect(isFactorSessionOver('auth/invalid-multi-factor-session')).toBe(true);
    expect(isFactorSessionOver('auth/invalid-verification-code')).toBe(false);
    expect(isFactorSessionOver(undefined)).toBe(false);
  });
});
