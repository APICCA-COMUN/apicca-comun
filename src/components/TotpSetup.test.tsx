// Sin spec (decisión del 29-11-2026): inscripción del segundo factor TOTP de Facilitación, con un doble del servicio.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AuthServiceContext, type TotpEnrollmentSecret } from '../data/authService';
import { authError, fakeAuth } from '../testing/fakeAuth';
import { expectBlocks } from '../testing/expectBlocks';
import { TotpSetup } from './TotpSetup';

const KEY = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

function fakeSecret(): TotpEnrollmentSecret & { generateQrCodeUrl: ReturnType<typeof vi.fn> } {
  return {
    secretKey: KEY,
    enrollmentCompletionDeadline: 'Sun, 29 Nov 2026 20:04:05 GMT',
    generateQrCodeUrl: vi.fn((account?: string, issuer?: string) => `otpauth://totp/${issuer}:${account}?secret=${KEY}&issuer=${issuer}`),
  };
}

function setup(overrides: Parameters<typeof fakeAuth>[0] = {}) {
  const secret = fakeSecret();
  const auth = fakeAuth({ startTotpEnrollment: vi.fn(() => Promise.resolve(secret)), ...overrides });
  const onDone = vi.fn();
  render(
    <AuthServiceContext.Provider value={auth}>
      <TotpSetup email="fabi@ejemplo.org" onDone={onDone} />
    </AuthServiceContext.Provider>,
  );
  return { auth, secret, onDone, user: userEvent.setup() };
}

async function toKeyStep(t: ReturnType<typeof setup>) {
  await t.user.type(screen.getByLabelText('Tu contraseña de APICCA'), 'una-clave-larga');
  await t.user.click(screen.getByRole('button', { name: 'Continuar' }));
  await screen.findByRole('heading', { name: 'Agrega la clave a tu aplicación' });
}

describe('TotpSetup', () => {
  it('RF-3 (001): primero pide la contraseña y con ella pide la clave', async () => {
    const t = setup();
    expect(screen.getByRole('heading', { level: 2, name: 'Activa el segundo factor' })).toBeTruthy();
    await toKeyStep(t);
    expect(t.auth.startTotpEnrollment).toHaveBeenCalledWith('una-clave-larga');
    expect(screen.queryByLabelText('Tu contraseña de APICCA')).toBeNull();
  });

  it('RF-3 (001) · Sin spec (QA de Agy del 29-11-2026): el campo dice que es la contraseña de APICCA y su ayuda visible lo explica', () => {
    setup();
    const field = screen.getByLabelText('Tu contraseña de APICCA');
    const helpId = field.getAttribute('aria-describedby');
    expect(helpId).toBeTruthy();
    const help = document.getElementById(helpId!);
    expect(help?.textContent).toBe('Para confirmar que eres tú antes de agregar el segundo factor.');
    expect(screen.getByText('Para confirmar que eres tú antes de agregar el segundo factor.')).toBe(help);
  });

  it('RF-3 (001): con la contraseña equivocada lo dice y no muestra ninguna clave', async () => {
    const t = setup({ startTotpEnrollment: vi.fn(() => Promise.reject(authError('auth/invalid-credential'))) });
    await t.user.type(screen.getByLabelText('Tu contraseña de APICCA'), 'mala');
    await t.user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect((await screen.findByRole('alert')).textContent).toBe('La contraseña no coincide.');
    expect(document.body.textContent).not.toContain('JBSW');
  });

  it('RF-3 (001): sin correo verificado pide a Facilitación que lo verifique', async () => {
    const t = setup({ startTotpEnrollment: vi.fn(() => Promise.reject(authError('auth/unverified-email'))) });
    await t.user.type(screen.getByLabelText('Tu contraseña de APICCA'), 'una-clave-larga');
    await t.user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Tu correo aún no está verificado. Pide a Facilitación que verifique tu correo.');
  });

  it('RF-3 (001): muestra la clave en grupos de cuatro, el enlace otpauth, el plazo y el consejo de las dos aplicaciones', async () => {
    const t = setup();
    await toKeyStep(t);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Agrega la clave a tu aplicación' }));
    expect(document.querySelector('.totp-setup__key code')?.textContent).toBe('JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP');
    expect(t.secret.generateQrCodeUrl).toHaveBeenCalledWith('fabi%40ejemplo.org', 'APICCA%20COM%C3%9AN');
    const link = screen.getByRole('link', { name: 'Abrir en la aplicación de autenticación' });
    expect(link.getAttribute('href')).toMatch(/^otpauth:\/\/totp\//);
    expect(document.body.textContent).toContain('Termina antes de las 15:04 (hora de Colombia)');
    expect(document.body.textContent).toMatch(/dos aplicaciones/);
    expect(document.body.textContent).toMatch(/No hay códigos de\s+respaldo/);
    const field = screen.getByLabelText('Código de tu aplicación de autenticación');
    expect(field.getAttribute('autocomplete')).toBe('one-time-code');
    expect(field.getAttribute('inputmode')).toBe('numeric');
    expectBlocks(document.body);
  });

  it('RF-3 (001): «Copiar clave» copia la clave sin espacios y lo anuncia', async () => {
    const t = setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    const clipboard = Object.getOwnPropertyDescriptor(Navigator.prototype, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    try {
      await toKeyStep(t);
      await t.user.click(screen.getByRole('button', { name: 'Copiar clave' }));
      expect(writeText).toHaveBeenCalledWith(KEY);
      expect(screen.getByRole('status').textContent).toBe('Clave copiada.');
    } finally {
      if (clipboard !== undefined) Object.defineProperty(Navigator.prototype, 'clipboard', clipboard);
    }
  });

  it('RF-3 (001): si el portapapeles falla, deja la clave completa para copiarla a mano', async () => {
    const t = setup();
    const writeText = vi.fn().mockRejectedValue(new Error('Permiso denegado'));
    const clipboard = Object.getOwnPropertyDescriptor(Navigator.prototype, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    try {
      await toKeyStep(t);
      await t.user.click(screen.getByRole('button', { name: 'Copiar clave' }));
      expect(screen.getByRole('status').textContent).toContain('Copia la clave a mano');
      expect((screen.getByRole('textbox', { name: 'Clave completa' }) as HTMLInputElement).value).toBe(KEY);
    } finally {
      if (clipboard !== undefined) Object.defineProperty(Navigator.prototype, 'clipboard', clipboard);
    }
  });

  it('RF-3 (001): con el primer código inscribe el factor y avisa que terminó', async () => {
    const t = setup();
    await toKeyStep(t);
    await t.user.type(screen.getByLabelText('Código de tu aplicación de autenticación'), '123456');
    await t.user.click(screen.getByRole('button', { name: 'Terminar' }));
    expect(t.auth.finishTotpEnrollment).toHaveBeenCalledWith(t.secret, '123456');
    expect(t.onDone).toHaveBeenCalledTimes(1);
  });

  it('RF-3 (001): un código inválido se informa y deja escribir otro con la misma clave', async () => {
    const t = setup({ finishTotpEnrollment: vi.fn(() => Promise.reject(authError('auth/invalid-verification-code'))) });
    await toKeyStep(t);
    await t.user.type(screen.getByLabelText('Código de tu aplicación de autenticación'), '000000');
    await t.user.click(screen.getByRole('button', { name: 'Terminar' }));
    expect((await screen.findByRole('alert')).textContent).toBe('El código no coincide. Escribe el que muestra ahora tu aplicación de autenticación.');
    expect(document.querySelector('.totp-setup__key code')).not.toBeNull();
    expect(t.onDone).not.toHaveBeenCalled();
  });

  it('RF-3 (001): si la clave venció, la descarta y vuelve a pedir la contraseña', async () => {
    const t = setup({ finishTotpEnrollment: vi.fn(() => Promise.reject(authError('auth/code-expired'))) });
    await toKeyStep(t);
    await t.user.type(screen.getByLabelText('Código de tu aplicación de autenticación'), '123456');
    await t.user.click(screen.getByRole('button', { name: 'Terminar' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Se acabó el tiempo para usar este código. Empieza de nuevo.');
    expect(document.activeElement).toBe(screen.getByLabelText('Tu contraseña de APICCA'));
    expect(document.body.textContent).not.toContain('JBSW');
  });

  it('RF-3 (001): la clave no se guarda en el navegador ni se escribe en la consola', async () => {
    const log = vi.spyOn(console, 'log');
    const info = vi.spyOn(console, 'info');
    const t = setup();
    await toKeyStep(t);
    await t.user.type(screen.getByLabelText('Código de tu aplicación de autenticación'), '123456');
    await t.user.click(screen.getByRole('button', { name: 'Terminar' }));
    const stored = [window.localStorage, window.sessionStorage].flatMap((s) => Object.keys(s).map((k) => s.getItem(k) ?? ''));
    expect(stored.join('')).not.toContain(KEY);
    expect([...log.mock.calls, ...info.mock.calls].flat().join(' ')).not.toContain(KEY);
    log.mockRestore();
    info.mockRestore();
  });
});
