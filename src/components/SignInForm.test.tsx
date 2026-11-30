// RF-3 (001) · RF-6 (002) · Formulario de entrada: envío, error y forma de bloque.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AuthServiceContext } from '../data/authService';
import { authError, fakeAuth } from '../testing/fakeAuth';
import { expectBlocks } from '../testing/expectBlocks';
import { SignInForm } from './SignInForm';

function setup(auth = fakeAuth()) {
  render(
    <AuthServiceContext.Provider value={auth}>
      <SignInForm />
    </AuthServiceContext.Provider>,
  );
  return auth;
}

async function fillAndSend() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Correo'), ' ana@ejemplo.org ');
  await user.type(screen.getByLabelText('Contraseña'), 'una-clave-larga');
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
}

describe('SignInForm', () => {
  it('RF-3 (001): entra con el correo sin espacios y la contraseña', async () => {
    const auth = setup();
    await fillAndSend();
    expect(auth.signIn).toHaveBeenCalledWith('ana@ejemplo.org', 'una-clave-larga');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('RF-3 (001): un fallo se informa con un aviso', async () => {
    setup(fakeAuth({ signIn: () => Promise.reject(authError('auth/invalid-credential')) }));
    await fillAndSend();
    expect((await screen.findByRole('alert')).textContent).toMatch(/correo o la contraseña/);
  });

  it('RF-6 (002) · 6.1, 6.3: campos, aviso y botón son bloques; «Entrar» es la acción principal', async () => {
    setup(fakeAuth({ signIn: () => Promise.reject(authError('auth/invalid-credential')) }));
    await fillAndSend();
    await screen.findByRole('alert');
    expect(screen.getByRole('button', { name: 'Entrar' }).className).toBe('block action-primary');
    expectBlocks(document.body);
  });
});

describe('SignInForm · campos (003)', () => {
  it('RF-5 (003) · 5.2; RF-17 (003) · 17.1: cada campo tiene su etiqueta visible asociada encima del control', () => {
    setup();
    for (const name of ['Correo', 'Contraseña']) {
      const control = screen.getByLabelText(name) as HTMLInputElement;
      const label = control.closest('label') ?? document.querySelector(`label[for="${control.id}"]`);
      expect(label).not.toBeNull();
      expect(label?.textContent).toContain(name);
      expect(label?.hasAttribute('hidden')).toBe(false);
      expect(control.getAttribute('aria-label')).toBeNull();
      expect(label?.compareDocumentPosition(control) ?? 0).toBeGreaterThan(0);
    }
  });

  it('RF-5 (003) · 5.3: el error se dice con texto en un aviso, no solo con color', async () => {
    setup(fakeAuth({ signIn: () => Promise.reject(authError('auth/invalid-credential')) }));
    await fillAndSend();
    const alert = await screen.findByRole('alert');
    expect((alert.textContent ?? '').length).toBeGreaterThan(0);
  });
});

describe('SignInForm · ajuste al diseño (005)', () => {
  it('RF-5 (005) · 5.1, 5.2: «Mostrar contraseña» alterna el campo entre oculto y visible con aria-pressed', async () => {
    setup();
    const user = userEvent.setup();
    const field = screen.getByLabelText('Contraseña') as HTMLInputElement;
    const reveal = screen.getByRole('button', { name: 'Mostrar contraseña' });
    expect(reveal.getAttribute('type')).toBe('button');
    expect(reveal.getAttribute('aria-pressed')).toBe('false');
    expect(field.type).toBe('password');
    await user.click(reveal);
    expect(reveal.getAttribute('aria-pressed')).toBe('true');
    expect(field.type).toBe('text');
    await user.click(reveal);
    expect(reveal.getAttribute('aria-pressed')).toBe('false');
    expect(field.type).toBe('password');
    expect(reveal.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('RF-5 (005) · 5.2: mostrar la contraseña no envía el formulario', async () => {
    const auth = setup();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(auth.signIn).not.toHaveBeenCalled();
  });

  it('RF-5 (005) · 5.3: el formulario lleva la clase que pone «Entrar» a todo el ancho', () => {
    setup();
    const form = screen.getByRole('button', { name: 'Entrar' }).closest('form');
    expect(form?.classList.contains('sign-in-form')).toBe(true);
  });

  it('RF-5 (005) · 5.4: el error va precedido de un ícono decorativo y conserva su texto y su rol', async () => {
    setup(fakeAuth({ signIn: () => Promise.reject(authError('auth/invalid-credential')) }));
    await fillAndSend();
    const alert = await screen.findByRole('alert');
    const icon = alert.firstElementChild;
    expect(icon?.tagName.toLowerCase()).toBe('svg');
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
    expect(alert.textContent).toMatch(/correo o la contraseña/);
  });
});

// Sin spec (decisión del 29-11-2026): segundo paso con el código de la aplicación de autenticación.
describe('SignInForm · segundo factor', () => {
  function twoSteps(complete = vi.fn(() => Promise.resolve())) {
    const auth = setup(fakeAuth({ signIn: vi.fn(() => Promise.resolve({ status: 'second-factor' as const, complete })) }));
    return { auth, complete };
  }

  it('RF-3 (001): tras la contraseña pide el código en el mismo formulario, con el foco en el campo nuevo', async () => {
    const { complete } = twoSteps();
    await fillAndSend();
    const field = (await screen.findByLabelText('Código de tu aplicación de autenticación')) as HTMLInputElement;
    expect(document.activeElement).toBe(field);
    expect(field.getAttribute('inputmode')).toBe('numeric');
    expect(field.getAttribute('autocomplete')).toBe('one-time-code');
    expect(field.getAttribute('pattern')).toBe('[0-9]{6}');
    expect(field.required).toBe(true);
    expect(screen.queryByLabelText('Contraseña')).toBeNull();
    expect(field.closest('form')?.classList.contains('sign-in-form')).toBe(true);

    await userEvent.setup().type(field, '123 456');
    expect(field.value).toBe('123456');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Entrar' }));
    expect(complete).toHaveBeenCalledWith('123456');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('RF-3 (001): un código inválido se informa y deja seguir en el segundo paso', async () => {
    twoSteps(vi.fn(() => Promise.reject(authError('auth/invalid-verification-code'))));
    await fillAndSend();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Código de tu aplicación de autenticación'), '000000');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'El código no coincide. Escribe el que muestra ahora tu aplicación de autenticación.',
    );
    expect(screen.getByLabelText('Código de tu aplicación de autenticación')).toBeTruthy();
  });

  it('RF-3 (001): «Volver» empieza de nuevo: conserva el correo, borra la contraseña y pone el foco en ella', async () => {
    const { auth } = twoSteps();
    await fillAndSend();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Volver' }));
    expect(screen.queryByLabelText('Código de tu aplicación de autenticación')).toBeNull();
    expect((screen.getByLabelText('Correo') as HTMLInputElement).value.trim()).toBe('ana@ejemplo.org');
    const password = screen.getByLabelText('Contraseña') as HTMLInputElement;
    expect(password.value).toBe('');
    expect(document.activeElement).toBe(password);
    expect(auth.signIn).toHaveBeenCalledTimes(1);
  });

  it('RF-3 (001): si la espera del código venció, vuelve a la contraseña con el aviso', async () => {
    twoSteps(vi.fn(() => Promise.reject(authError('auth/invalid-multi-factor-session'))));
    await fillAndSend();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Código de tu aplicación de autenticación'), '123456');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Empieza de nuevo/);
    expect(screen.getByLabelText('Contraseña')).toBeTruthy();
  });

  it('RF-6 (002) · 6.3: en el segundo paso «Entrar» sigue siendo la acción principal y «Volver» es secundaria', async () => {
    twoSteps();
    await fillAndSend();
    await screen.findByLabelText('Código de tu aplicación de autenticación');
    expect(screen.getByRole('button', { name: 'Entrar' }).className).toBe('block action-primary');
    expect(screen.getByRole('button', { name: 'Volver' }).className).toBe('block action-secondary');
    expectBlocks(document.body);
  });
});
