// Doble de `AuthService` para las pruebas de interfaz: cada método registra sus llamadas
// y se puede programar para que falle con un código de Firebase Auth.
import { vi } from 'vitest';
import type { AuthService } from '../data/authService';

export function authError(code: string): Error & { code: string } {
  return Object.assign(new Error(code), { code });
}

export function fakeAuth(overrides: Partial<AuthService> = {}): { [K in keyof AuthService]: ReturnType<typeof vi.fn> } & AuthService {
  return {
    signIn: vi.fn(() => Promise.resolve({ status: 'done' })),
    sendReset: vi.fn(() => Promise.resolve()),
    verifyResetCode: vi.fn(() => Promise.resolve('ana@ejemplo.org')),
    confirmReset: vi.fn(() => Promise.resolve()),
    // Sin spec (decisión del 29-11-2026): como en la demo y las pruebas, por defecto no se exige el segundo factor.
    factorRequired: false,
    factorState: vi.fn(() => Promise.resolve({ enrolled: false, signedInWithTotp: false, email: 'ana@ejemplo.org' })),
    startTotpEnrollment: vi.fn(() => Promise.reject(new Error('sin doble'))),
    finishTotpEnrollment: vi.fn(() => Promise.resolve()),
    ...overrides,
  } as never;
}
