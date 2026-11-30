// Sin spec (análisis de seguridad del 29-11-2026): `checkActor`, las comprobaciones puras de quien actúa, y `callerFromToken`.
// Incluye el segundo factor TOTP que se exige a Facilitación fuera de los proyectos `demo-`.
import { describe, expect, it } from 'vitest';
import type { AccountDoc } from '../../shared/domain/accounts';
import { checkActor } from './access';
import { callerFromToken, NO_CALLER, type Caller } from './context';
import { ApiError } from './errors';

const account: AccountDoc = { email: 'a@ejemplo.org', name: 'Ana', username: 'ana', role: 'member', status: 'active' };
const facilitator: AccountDoc = { ...account, role: 'facilitator' };
const DEMO: Caller = { secondFactor: null, audience: 'demo-apicca' };
const PROD: Caller = { secondFactor: null, audience: 'apicca-com' };
const PROD_TOTP: Caller = { secondFactor: 'totp', audience: 'apicca-com' };

function code(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    if (error instanceof ApiError) return error.code;
    throw error;
  }
  return undefined;
}

describe('access · checkActor (Sin spec, análisis de seguridad del 29-11-2026)', () => {
  it('Sin spec (análisis de seguridad del 29-11-2026): devuelve los mismos códigos que requireActor y requireFacilitator', () => {
    expect(code(() => checkActor(null, undefined, DEMO))).toBe('unauthenticated');
    expect(code(() => checkActor('u', undefined, DEMO))).toBe('forbidden');
    expect(code(() => checkActor('u', { ...account, status: 'suspended' }, DEMO))).toBe('account-suspended');
    expect(code(() => checkActor('u', account, DEMO, { facilitator: true }))).toBe('forbidden');
    expect(code(() => checkActor('u', { ...facilitator, status: 'suspended' }, DEMO, { facilitator: true }))).toBe('account-suspended');
    expect(checkActor('u', account, DEMO)).toMatchObject({ uid: 'u', username: 'ana' });
    expect(checkActor('u', facilitator, DEMO, { facilitator: true }).role).toBe('facilitator');
  });

  it('Sin spec (análisis de seguridad del 29-11-2026): Facilitación sin TOTP fuera de demo- es second-factor-required, en toda op', () => {
    expect(code(() => checkActor('u', facilitator, PROD, { facilitator: true }))).toBe('second-factor-required');
    expect(code(() => checkActor('u', facilitator, PROD))).toBe('second-factor-required');
    expect(code(() => checkActor('u', facilitator, NO_CALLER))).toBe('second-factor-required');
    expect(code(() => checkActor('u', facilitator, { secondFactor: 'phone', audience: 'apicca-com' }))).toBe('second-factor-required');
  });

  it('Sin spec (análisis de seguridad del 29-11-2026): con TOTP, o en un proyecto demo-, Facilitación pasa; a un miembro no se le exige', () => {
    expect(checkActor('u', facilitator, PROD_TOTP, { facilitator: true }).role).toBe('facilitator');
    expect(checkActor('u', facilitator, PROD_TOTP).role).toBe('facilitator');
    expect(checkActor('u', facilitator, DEMO, { facilitator: true }).role).toBe('facilitator');
    expect(checkActor('u', account, PROD).role).toBe('member');
    expect(checkActor('u', account, NO_CALLER).role).toBe('member');
  });

  it('Sin spec (análisis de seguridad del 29-11-2026): sesión, cuenta y suspensión se comprueban antes que el segundo factor', () => {
    expect(code(() => checkActor(null, undefined, PROD))).toBe('unauthenticated');
    expect(code(() => checkActor('u', undefined, PROD))).toBe('forbidden');
    expect(code(() => checkActor('u', { ...facilitator, status: 'suspended' }, PROD))).toBe('account-suspended');
    // Un miembro que pide una op de Facilitación sigue recibiendo forbidden, aunque no tenga segundo factor.
    expect(code(() => checkActor('u', account, PROD, { facilitator: true }))).toBe('forbidden');
  });
});

describe('context · callerFromToken (Sin spec, análisis de seguridad del 29-11-2026)', () => {
  it('Sin spec (análisis de seguridad del 29-11-2026): toma el segundo factor y el aud del token; sin token, falla cerrado', () => {
    expect(callerFromToken({ aud: 'apicca-com', firebase: { sign_in_second_factor: 'totp' } })).toEqual(PROD_TOTP);
    expect(callerFromToken({ aud: 'apicca-com', firebase: {} })).toEqual(PROD);
    expect(callerFromToken({ aud: 'apicca-com' })).toEqual(PROD);
    expect(callerFromToken({ firebase: { sign_in_second_factor: 'totp' } })).toEqual({ secondFactor: 'totp', audience: '' });
    expect(callerFromToken(undefined)).toEqual(NO_CALLER);
    expect(callerFromToken({ aud: 7, firebase: { sign_in_second_factor: 1 } })).toEqual(NO_CALLER);
  });
});
