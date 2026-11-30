// Pruebas de FacilitationShell (RF-7 (003) · 7.9, 7.4, RF-13 (019) · 13.1, 13.2, D-T7 (019), RF-18 (019) · 18.1, D-T12 (019)):
// RF-2 (024) · 2.1: sin el rol de facilitación, la página tiene un solo h1. RF-9 (024) · 9.1: sin sesión ofrece entrar.
// el menú interno marca su página vigente, el título es h1 y LinkBox muestra el enlace abreviado y copia el completo.
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FACILITATION_MENU } from '../../shared/domain/navigation';
import { SessionProvider, type SessionSource, type SessionState } from '../app/session';
import { AuthServiceContext, type FactorState } from '../data/authService';
import { fakeAuth } from '../testing/fakeAuth';
import { AsFacilitator } from '../testing/facilitationDoubles';
import { FacilitationShell, LinkBox, shortenLink } from './FacilitationShell';

afterEach(() => {
  window.history.replaceState(null, '', '/');
  window.sessionStorage.clear();
});

function setup(path: string) {
  window.history.replaceState(null, '', path);
  render(
    <AsFacilitator>
      <FacilitationShell title="Cuentas">{() => <p>contenido</p>}</FacilitationShell>
    </AsFacilitator>,
  );
  return within(screen.getByRole('navigation', { name: 'Facilitación' }));
}

describe('FacilitationShell', () => {
  it('RF-7 (003) · 7.9: renderiza FACILITATION_MENU con sus href', () => {
    const nav = setup('/facilitacion/cuentas');
    expect(nav.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual(
      FACILITATION_MENU.map((item) => [item.label, item.href]),
    );
  });

  it('RF-7 (003) · 7.9, 7.4: la página vigente lleva aria-current="page" y solo ella', () => {
    const nav = setup('/facilitacion/solicitudes');
    const current = nav.getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page');
    expect(current.map((link) => link.textContent)).toEqual(['Solicitudes']);
  });

  it('RF-18 (019) · 18.1, D-T12 (019): el título de la página es h1', () => {
    setup('/facilitacion/cuentas');
    expect(screen.getByRole('heading', { level: 1, name: 'Cuentas' })).toBeTruthy();
  });
});

describe('LinkBox · RF-13 (019) · 13.2, D-T7 (019)', () => {
  it('RF-13 (019) · 13.2: muestra el enlace abreviado sin el origen', () => {
    render(<LinkBox path="/registro/abc123" />);
    const code = document.querySelector('.link-box code')!;
    expect(code.textContent).toBe('/registro/abc123');
    expect(code.textContent).not.toContain(window.location.origin);
  });

  it('RF-13 (019) · 13.2: abrevia con «…» tokens de más de 12 caracteres', () => {
    expect(shortenLink('/registro/abcdef1234567890')).toBe('/registro/…567890');
    expect(shortenLink('/registro/corto')).toBe('/registro/corto');
  });

  it('RF-13 (019) · 13.2: copia el enlace completo y muestra «Enlace copiado.» en role="status"', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    const clipboard = Object.getOwnPropertyDescriptor(Navigator.prototype, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

    try {
      render(<LinkBox path="/registro/tok-123" />);
      const copy = screen.getByRole('button', { name: 'Copiar enlace' });
      await user.click(copy);
      expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/registro/tok-123`);
      const status = screen.getByRole('status');
      expect(status.textContent?.trim()).toBe('Enlace copiado.');
      // RNF-1 (019): al copiar otra vez se monta un aviso nuevo, para que el lector lo anuncie de nuevo.
      await user.click(copy);
      const again = screen.getByRole('status');
      expect(again).not.toBe(status);
      expect(again.textContent?.trim()).toBe('Enlace copiado.');
    } finally {
      if (clipboard !== undefined) Object.defineProperty(Navigator.prototype, 'clipboard', clipboard);
    }
  });

  it('RF-13 (019) · 13.2: si clipboard falla, role="status" dice cómo copiar a mano y el enlace completo queda seleccionable', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockRejectedValue(new Error('Permiso denegado'));
    const clipboard = Object.getOwnPropertyDescriptor(Navigator.prototype, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

    try {
      render(<LinkBox path="/registro/tok-error" />);
      const copy = screen.getByRole('button', { name: 'Copiar enlace' });
      await user.click(copy);
      const status = screen.getByRole('status');
      expect(status.textContent).toContain('Copia el enlace a mano');
      const input = screen.getByRole('textbox', { name: 'Enlace completo de la invitación' }) as HTMLInputElement;
      expect(input.value).toBe(`${window.location.origin}/registro/tok-error`);
      expect(input.readOnly).toBe(true);
    } finally {
      if (clipboard !== undefined) Object.defineProperty(Navigator.prototype, 'clipboard', clipboard);
    }
  });
});

describe('FacilitationShell sin permiso · RF-2 (024), RF-9 (024)', () => {
  const NO_ROLE: Array<[string, SessionState]> = [
    ['visitante', { status: 'visitor' }],
    ['cuenta sin el rol', { status: 'person', uid: 'u1', role: 'member', username: 'ana' }],
    ['cuenta suspendida', { status: 'suspended', uid: 'u2' }],
  ];

  function setupWith(session: SessionState) {
    window.history.replaceState(null, '', '/facilitacion/cuentas');
    render(
      <SessionProvider initial={session}>
        <FacilitationShell title="Cuentas">{() => <p>contenido</p>}</FacilitationShell>
      </SessionProvider>,
    );
  }

  it.each(NO_ROLE)('RF-2 (024) · 2.1: %s ve un solo h1 con el título de la página y no el contenido', (_name, session) => {
    setupWith(session);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Cuentas' })).toBeTruthy();
    expect(screen.queryByText('contenido')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Facilitación' })).toBeNull();
    expect(screen.getByText(/Esta página es solo para quienes facilitan\./)).toBeTruthy();
  });

  it('RF-9 (024) · 9.1: sin sesión invita a entrar y ofrece «Entrar»', () => {
    setupWith({ status: 'visitor' });
    expect(screen.getByText('Esta página es solo para quienes facilitan. Entra con tu cuenta para verla.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Entrar' }).getAttribute('href')).toBe('/entrar');
  });

  it('RF-9 (024) · 9.2: «Entrar» guarda la ruta de Facilitación al hacer clic, y no antes', async () => {
    setupWith({ status: 'visitor' });
    expect(window.sessionStorage.getItem('apicca:returnTo')).toBeNull();
    await userEvent.click(screen.getByRole('link', { name: 'Entrar' }));
    expect(window.location.pathname).toBe('/entrar');
    expect(window.sessionStorage.getItem('apicca:returnTo')).toBe('/facilitacion/cuentas');
  });

  it.each(NO_ROLE.slice(1))('RF-9 (024) · 9.1: %s no ve «Entrar»', (_name, session) => {
    setupWith(session);
    expect(screen.queryByRole('link', { name: 'Entrar' })).toBeNull();
  });
});

// Sin spec (decisión del 29-11-2026): compuerta del segundo factor TOTP de Facilitación.
describe('FacilitationShell · segundo factor', () => {
  const state = (enrolled: boolean, signedInWithTotp: boolean): FactorState => ({ enrolled, signedInWithTotp, email: 'fab@ejemplo.org' });

  /** Sesión de Facilitación con fuente controlable, para ver qué pasa al salir. */
  function facilitatorSource() {
    let emit: (uid: string | null) => void = () => undefined;
    const signOut = vi.fn(async () => emit(null));
    const source: SessionSource = {
      onAuth: (callback) => {
        emit = (uid) => act(() => callback(uid));
        callback('fab');
        return () => undefined;
      },
      onAccount: (uid, callback) => {
        callback({ email: `${uid}@ejemplo.org`, name: uid, username: 'fabi', role: 'facilitator', status: 'active' });
        return () => undefined;
      },
      signOut,
    };
    return { source, signOut };
  }

  function setupGate(auth: ReturnType<typeof fakeAuth>) {
    window.history.replaceState(null, '', '/facilitacion/cuentas');
    const { source, signOut } = facilitatorSource();
    render(
      <AuthServiceContext.Provider value={auth}>
        <SessionProvider source={source}>
          <FacilitationShell title="Cuentas">{() => <p>contenido</p>}</FacilitationShell>
        </SessionProvider>
      </AuthServiceContext.Provider>,
    );
    return { signOut };
  }

  it('RF-3 (001): sin exigencia (demo y pruebas) muestra el contenido y no consulta el factor', async () => {
    const auth = fakeAuth({ factorRequired: false });
    setupGate(auth);
    expect(await screen.findByText('contenido')).toBeTruthy();
    expect(auth.factorState).not.toHaveBeenCalled();
  });

  it('RF-3 (001): con exigencia y sesión TOTP muestra el contenido', async () => {
    setupGate(fakeAuth({ factorRequired: true, factorState: vi.fn(() => Promise.resolve(state(true, true))) }));
    expect(await screen.findByText('contenido')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Facilitación' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Cuentas' })).toBeTruthy();
    expect(document.title).toBe('Cuentas · Facilitación · APICCA COMÚN');
  });

  it('RF-3 (001): con exigencia y sin factor inscrito muestra la inscripción en lugar del contenido', async () => {
    setupGate(fakeAuth({ factorRequired: true, factorState: vi.fn(() => Promise.resolve(state(false, false))) }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Activa el segundo factor' })).toBeTruthy();
    expect(screen.queryByText('contenido')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Facilitación' })).toBeNull();
    // Sin spec (QA de Agy del 29-11-2026): con la compuerta, el título (h1 y pestaña) es «Facilitación», no el de la página pedida.
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Facilitación']);
    expect(document.title).toBe('Facilitación · APICCA COMÚN');
  });

  it('RF-3 (001): con factor inscrito pero sesión sin TOTP pide salir y volver a entrar', async () => {
    const { signOut } = setupGate(fakeAuth({ factorRequired: true, factorState: vi.fn(() => Promise.resolve(state(true, false))) }));
    expect(await screen.findByText(/esta sesión empezó antes de inscribirla/)).toBeTruthy();
    expect(screen.queryByText('contenido')).toBeNull();
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Facilitación']);
    expect(document.title).toBe('Facilitación · APICCA COMÚN');
    const exit = screen.getByRole('button', { name: 'Salir' });
    expect(exit.className).toBe('block action-primary');
    await userEvent.click(exit);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('link', { name: 'Entrar' })).toBeTruthy();
  });

  it('RF-3 (001): mientras comprueba el factor no muestra el contenido', () => {
    setupGate(fakeAuth({ factorRequired: true, factorState: vi.fn(() => new Promise<FactorState>(() => undefined)) }));
    expect(screen.getByText('Cargando…')).toBeTruthy();
    expect(screen.queryByText('contenido')).toBeNull();
  });

  it('RF-3 (001): si no puede comprobar el factor, no muestra el contenido y lo dice', async () => {
    setupGate(fakeAuth({ factorRequired: true, factorState: vi.fn(() => Promise.reject(new Error('red'))) }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/No pudimos comprobar tu segundo factor/);
    expect(screen.queryByText('contenido')).toBeNull();
  });

  it('RF-3 (001): al terminar la inscripción cierra la sesión y pide entrar de nuevo con el código', async () => {
    const secret = { secretKey: 'ABCDEFGH', enrollmentCompletionDeadline: 'x', generateQrCodeUrl: () => 'otpauth://totp/x' };
    const auth = fakeAuth({
      factorRequired: true,
      factorState: vi.fn(() => Promise.resolve(state(false, false))),
      startTotpEnrollment: vi.fn(() => Promise.resolve(secret)),
    });
    const { signOut } = setupGate(auth);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Tu contraseña de APICCA'), 'una-clave-larga');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await user.type(await screen.findByLabelText('Código de tu aplicación de autenticación'), '123456');
    await user.click(screen.getByRole('button', { name: 'Terminar' }));
    expect(auth.finishTotpEnrollment).toHaveBeenCalledWith(secret, '123456');
    expect(signOut).toHaveBeenCalledTimes(1);
    expect((await screen.findByRole('status')).textContent).toMatch(/quedó inscrita\. Entra de nuevo con tu contraseña y el código/);
    expect(screen.getByRole('link', { name: 'Entrar' }).getAttribute('href')).toBe('/entrar');
  });
});
