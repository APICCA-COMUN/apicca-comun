// Regresión del correo de restablecimiento: el enlace vuelve a la página de acción del propio sitio (RF-3 (001)).
// Sin spec (decisión del 29-11-2026): segundo factor TOTP al entrar y al inscribirlo, contra un Firebase Auth simulado.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fb = vi.hoisted(() => {
  const user = {
    email: 'fabi@ejemplo.org',
    getIdTokenResult: vi.fn(async () => ({ signInSecondFactor: null as string | null })),
  };
  const mfaUser = {
    enrolledFactors: [] as Array<{ uid: string; factorId: string }>,
    getSession: vi.fn(async () => 'sesion-mfa'),
    enroll: vi.fn(async () => undefined),
  };
  const auth = { currentUser: user as typeof user | null };
  return {
    auth,
    user,
    mfaUser,
    sendPasswordResetEmail: vi.fn(() => Promise.resolve()),
    signInWithEmailAndPassword: vi.fn(async () => ({})),
    getMultiFactorResolver: vi.fn(),
    reauthenticateWithCredential: vi.fn(async () => ({})),
    credential: vi.fn((email: string, password: string) => ({ email, password })),
    assertionForSignIn: vi.fn((uid: string, code: string) => ({ kind: 'sign-in', uid, code })),
    assertionForEnrollment: vi.fn((secret: unknown, code: string) => ({ kind: 'enroll', secret, code })),
    generateSecret: vi.fn(async () => ({ secretKey: 'CLAVE', enrollmentCompletionDeadline: 'x', generateQrCodeUrl: () => 'otpauth://' })),
  };
});

vi.mock('firebase/auth', () => ({
  sendPasswordResetEmail: fb.sendPasswordResetEmail,
  signInWithEmailAndPassword: fb.signInWithEmailAndPassword,
  verifyPasswordResetCode: vi.fn(),
  confirmPasswordReset: vi.fn(),
  getMultiFactorResolver: fb.getMultiFactorResolver,
  reauthenticateWithCredential: fb.reauthenticateWithCredential,
  multiFactor: () => fb.mfaUser,
  EmailAuthProvider: { credential: fb.credential },
  TotpMultiFactorGenerator: {
    FACTOR_ID: 'totp',
    assertionForSignIn: fb.assertionForSignIn,
    assertionForEnrollment: fb.assertionForEnrollment,
    generateSecret: fb.generateSecret,
  },
}));
vi.mock('./firebase', () => ({ firebase: () => ({ auth: fb.auth }), firebaseProjectId: () => 'demo-apicca' }));

const { firebaseAuthService, TOTP_DISPLAY_NAME } = await import('./authService');

const mfaRequired = () => Object.assign(new Error('mfa'), { code: 'auth/multi-factor-auth-required' });

beforeEach(() => {
  vi.clearAllMocks();
  fb.auth.currentUser = fb.user;
  fb.mfaUser.enrolledFactors = [];
  fb.user.getIdTokenResult.mockResolvedValue({ signInSecondFactor: null });
});
afterEach(() => vi.unstubAllGlobals());

describe('firebaseAuthService.sendReset', () => {
  it('RF-3 (001): el enlace del correo lleva a /accion del sitio desde el que se pidió', async () => {
    vi.stubGlobal('window', { location: { origin: 'https://apicca--preview-0rd2vdcl.web.app' } });
    await firebaseAuthService.sendReset('ana@ejemplo.org');
    expect(fb.sendPasswordResetEmail).toHaveBeenCalledWith(fb.auth, 'ana@ejemplo.org', {
      url: 'https://apicca--preview-0rd2vdcl.web.app/accion',
      handleCodeInApp: true,
    });
  });

  it('RF-3 (001): sin ventana, el enlace usa el sitio publicado', async () => {
    vi.stubGlobal('window', undefined);
    await firebaseAuthService.sendReset('ana@ejemplo.org');
    expect(fb.sendPasswordResetEmail).toHaveBeenCalledWith(fb.auth, 'ana@ejemplo.org', {
      url: 'https://apicca.web.app/accion',
      handleCodeInApp: true,
    });
  });
});

describe('firebaseAuthService.signIn · segundo factor', () => {
  it('RF-3 (001): sin segundo factor, entrar termina en un paso', async () => {
    expect(await firebaseAuthService.signIn('ana@ejemplo.org', 'clave')).toEqual({ status: 'done' });
  });

  it('RF-3 (001): con TOTP inscrito pide el código y lo resuelve con la pista TOTP', async () => {
    const resolveSignIn = vi.fn(async () => ({}));
    fb.signInWithEmailAndPassword.mockRejectedValueOnce(mfaRequired());
    fb.getMultiFactorResolver.mockReturnValueOnce({
      hints: [
        { uid: 'tel-1', factorId: 'phone' },
        { uid: 'totp-1', factorId: 'totp' },
      ],
      resolveSignIn,
    });
    const result = await firebaseAuthService.signIn('fabi@ejemplo.org', 'clave');
    expect(result.status).toBe('second-factor');
    if (result.status !== 'second-factor') return;
    await result.complete('123456');
    expect(fb.assertionForSignIn).toHaveBeenCalledWith('totp-1', '123456');
    expect(resolveSignIn).toHaveBeenCalledWith({ kind: 'sign-in', uid: 'totp-1', code: '123456' });
  });

  it('RF-3 (001): si la cuenta solo tiene un factor que no es TOTP, el error sigue su curso', async () => {
    const error = mfaRequired();
    fb.signInWithEmailAndPassword.mockRejectedValueOnce(error);
    fb.getMultiFactorResolver.mockReturnValueOnce({ hints: [{ uid: 'tel-1', factorId: 'phone' }], resolveSignIn: vi.fn() });
    await expect(firebaseAuthService.signIn('fabi@ejemplo.org', 'clave')).rejects.toBe(error);
  });

  it('RF-3 (001): otros errores no piden segundo paso', async () => {
    const error = Object.assign(new Error('x'), { code: 'auth/invalid-credential' });
    fb.signInWithEmailAndPassword.mockRejectedValueOnce(error);
    await expect(firebaseAuthService.signIn('ana@ejemplo.org', 'mala')).rejects.toBe(error);
    expect(fb.getMultiFactorResolver).not.toHaveBeenCalled();
  });
});

describe('firebaseAuthService · inscripción TOTP', () => {
  it('RF-3 (001): en la demo y las pruebas (proyecto demo-) no se exige el factor', () => {
    expect(firebaseAuthService.factorRequired).toBe(false);
  });

  it('RF-3 (001): factorState dice si hay TOTP inscrito y si la sesión entró con él', async () => {
    expect(await firebaseAuthService.factorState()).toEqual({ enrolled: false, signedInWithTotp: false, email: 'fabi@ejemplo.org' });
    fb.mfaUser.enrolledFactors = [{ uid: 'totp-1', factorId: 'totp' }];
    fb.user.getIdTokenResult.mockResolvedValue({ signInSecondFactor: 'totp' });
    expect(await firebaseAuthService.factorState()).toEqual({ enrolled: true, signedInWithTotp: true, email: 'fabi@ejemplo.org' });
  });

  it('RF-3 (001): factorState sin sesión falla en vez de inventar un estado', async () => {
    fb.auth.currentUser = null;
    await expect(firebaseAuthService.factorState()).rejects.toMatchObject({ code: 'auth/requires-recent-login' });
  });

  it('RF-3 (001): startTotpEnrollment reautentica con la contraseña antes de pedir la sesión y la clave', async () => {
    const secret = await firebaseAuthService.startTotpEnrollment('clave');
    expect(fb.credential).toHaveBeenCalledWith('fabi@ejemplo.org', 'clave');
    expect(fb.reauthenticateWithCredential).toHaveBeenCalledWith(fb.user, { email: 'fabi@ejemplo.org', password: 'clave' });
    expect(fb.generateSecret).toHaveBeenCalledWith('sesion-mfa');
    expect(fb.reauthenticateWithCredential.mock.invocationCallOrder[0]!).toBeLessThan(fb.mfaUser.getSession.mock.invocationCallOrder[0]!);
    expect(secret.secretKey).toBe('CLAVE');
  });

  it('RF-3 (001): con la contraseña equivocada no se genera ninguna clave', async () => {
    fb.reauthenticateWithCredential.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'auth/invalid-credential' }));
    await expect(firebaseAuthService.startTotpEnrollment('mala')).rejects.toMatchObject({ code: 'auth/invalid-credential' });
    expect(fb.mfaUser.getSession).not.toHaveBeenCalled();
    expect(fb.generateSecret).not.toHaveBeenCalled();
  });

  it('RF-3 (001): finishTotpEnrollment inscribe con el código y el nombre «Aplicación de autenticación»', async () => {
    const secret = { secretKey: 'CLAVE', enrollmentCompletionDeadline: 'x', generateQrCodeUrl: () => '' };
    await firebaseAuthService.finishTotpEnrollment(secret, '654321');
    expect(fb.assertionForEnrollment).toHaveBeenCalledWith(secret, '654321');
    expect(fb.mfaUser.enroll).toHaveBeenCalledWith({ kind: 'enroll', secret, code: '654321' }, 'Aplicación de autenticación');
    expect(TOTP_DISPLAY_NAME).toBe('Aplicación de autenticación');
  });
});
