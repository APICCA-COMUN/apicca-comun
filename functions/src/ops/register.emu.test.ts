// T-1.19 a T-1.22: registro por invitación (RF-2 (001), D-T15 (001)); T-6 (016): token con hash y registros simultáneos (RF-8 (016)).
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Ctx } from '../context';
import { ApiError } from '../errors';
import { hashToken } from '../invitationToken';
import { clearEmulators, createTestCtx, seedAccount, type TestCtx } from '../testing';
import { handleCancelInvitation } from './cancelInvitation';
import { withOrigin } from '../rateLimit';
import { handleInvite } from './invite';
import { handleRegister } from './register';

const invitationPath = (email: string) => `invitations/${createHash('sha256').update(email).digest('hex')}`;
const DAY = 24 * 3600 * 1000;

async function codeOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiError) return error.code;
    throw error;
  }
  return undefined;
}

let ctx: TestCtx;
let facilitator: string;

async function invite(email = 'ana@ejemplo.org'): Promise<string> {
  const { link } = (await handleInvite(ctx, { email }, facilitator)) as { link: string };
  return link.replace('/registro/', '');
}

/** Invitación como las guardaba la versión anterior a RF-8 (016) · 8.1: el token en claro y sin `tokenHash`. */
async function seedLegacyInvitation(email: string, token: string): Promise<void> {
  await ctx.db.doc(invitationPath(email)).set({
    email,
    token,
    status: 'pending',
    issuedAt: ctx.now(),
    expiresAt: new Date(ctx.now().getTime() + 30 * DAY),
    createdBy: facilitator,
  });
}

const form = (token: string, extra: Record<string, unknown> = {}) => ({
  token,
  password: 'una-clave-larga',
  name: '  Ana Pérez ',
  username: 'Ana_P',
  ...extra,
});

const authUserCount = async () => (await ctx.auth.listUsers()).users.length;
const status = async (email = 'ana@ejemplo.org') => (await ctx.db.doc(invitationPath(email)).get()).get('status');

/**
 * Ctx cuya transacción corre `before` justo antes de empezar, o falla si `fail`.
 * La primera transacción de `register` es el cobro de la cuota por origen (Sin spec (análisis de seguridad del 29-11-2026)):
 * pasa sin gancho; el gancho es para la segunda, la que crea la cuenta.
 */
function withTransactionHook(base: TestCtx, hook: { before?: () => Promise<void>; fail?: boolean }): Ctx {
  let transactions = 0;
  const db = new Proxy(base.db, {
    get(target, prop) {
      if (prop === 'runTransaction') {
        return async (...args: unknown[]) => {
          transactions += 1;
          if (transactions === 1) return (target.runTransaction as (...a: unknown[]) => Promise<unknown>)(...args);
          if (hook.fail) throw new Error('boom');
          await hook.before?.();
          return (target.runTransaction as (...a: unknown[]) => Promise<unknown>)(...args);
        };
      }
      const value = Reflect.get(target, prop) as unknown;
      return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
    },
  });
  return { ...base, db };
}

beforeEach(async () => {
  await clearEmulators();
  ctx = withOrigin(createTestCtx({ now: new Date('2026-09-01T15:00:00Z') }), '203.0.113.7', 'sal-de-prueba');
  facilitator = (await seedAccount(ctx, { username: 'fabi', role: 'facilitator' })).uid;
});

describe('register · camino feliz', () => {
  it('RF-2 (001): registra a la persona con el correo de la invitación y deja la invitación aceptada', async () => {
    const token = await invite();
    const result = (await handleRegister(ctx, form(token), null)) as { uid: string };
    const account = (await ctx.db.doc(`accounts/${result.uid}`).get()).data();
    expect(account).toEqual({ email: 'ana@ejemplo.org', name: 'Ana Pérez', username: 'ana_p', role: 'member', status: 'active' });
    expect((await ctx.db.doc('usernames/ana_p').get()).data()).toEqual({ uid: result.uid });
    expect((await ctx.auth.getUser(result.uid)).email).toBe('ana@ejemplo.org');
    expect(await status()).toBe('accepted');
  });

  it('RF-2 (001): el correo no se puede cambiar por el payload', async () => {
    const token = await invite();
    const result = (await handleRegister(ctx, form(token, { email: 'otro@ejemplo.org' }), null)) as { uid: string };
    expect((await ctx.auth.getUser(result.uid)).email).toBe('ana@ejemplo.org');
    expect((await ctx.db.doc(`accounts/${result.uid}`).get()).get('email')).toBe('ana@ejemplo.org');
  });

  it('RF-2 (001): el rol de una persona registrada es miembro aunque el payload pida otro', async () => {
    const token = await invite();
    const result = (await handleRegister(ctx, form(token, { role: 'facilitator' }), null)) as { uid: string };
    expect((await ctx.db.doc(`accounts/${result.uid}`).get()).get('role')).toBe('member');
  });
});

describe('register · token con hash (016)', () => {
  it('RF-8 (016) · 8.1: una invitación nueva (solo tokenHash) permite registrarse y conserva el hash', async () => {
    const token = await invite();
    const doc = (await ctx.db.doc(invitationPath('ana@ejemplo.org')).get()).data() as Record<string, unknown>;
    expect(doc['token']).toBeUndefined();
    expect(doc['tokenHash']).toBe(hashToken(token));
    const { uid } = (await handleRegister(ctx, form(token), null)) as { uid: string };
    expect((await ctx.db.doc(`accounts/${uid}`).get()).get('email')).toBe('ana@ejemplo.org');
    expect(await status()).toBe('accepted');
  });

  it('RF-8 (016) · 8.1: no se registra nadie con el hash en lugar del token', async () => {
    const token = await invite();
    expect(await codeOf(handleRegister(ctx, form(hashToken(token)), null))).toBe('invitation-not-found');
    expect(await status()).toBe('pending');
  });

  it('RF-8 (016) · 8.1: una invitación heredada, con el token en claro, sigue sirviendo para registrarse', async () => {
    await seedLegacyInvitation('ana@ejemplo.org', 'token-heredado-en-claro-0123456789');
    const { uid } = (await handleRegister(ctx, form('token-heredado-en-claro-0123456789'), null)) as { uid: string };
    expect((await ctx.db.doc(`accounts/${uid}`).get()).get('email')).toBe('ana@ejemplo.org');
    expect((await ctx.auth.getUser(uid)).email).toBe('ana@ejemplo.org');
    expect(await status()).toBe('accepted');
  });

  it('RF-8 (016) · 8.1: una renovación de una invitación heredada invalida el token en claro anterior', async () => {
    await seedLegacyInvitation('ana@ejemplo.org', 'token-heredado-en-claro-0123456789');
    const fresh = await invite();
    expect(await codeOf(handleRegister(ctx, form('token-heredado-en-claro-0123456789'), null))).toBe('invitation-not-found');
    await handleRegister(ctx, form(fresh), null);
    expect(await status()).toBe('accepted');
  });
});

describe('register · datos', () => {
  const cases: Array<[string, Record<string, unknown>, string]> = [
    ['contraseña corta', { password: '1234567' }, 'password-too-short'],
    ['nombre vacío', { name: '   ' }, 'name-invalid'],
    ['usuario inválido', { username: 'ñu' }, 'username-invalid'],
    ['usuario reservado', { username: 'Admin' }, 'username-reserved'],
    ['campo de otro tipo', { username: 42 }, 'invalid-request'],
  ];
  for (const [label, extra, code] of cases) {
    it(`RF-2 (001): ${label} se rechaza sin consumir la invitación ni crear usuario`, async () => {
      const token = await invite();
      const before = await authUserCount();
      expect(await codeOf(handleRegister(ctx, form(token, extra), null))).toBe(code);
      expect(await status()).toBe('pending');
      expect(await authUserCount()).toBe(before);
    });
  }

  it('RF-2 (001): un usuario ya existente, activo o suspendido, se rechaza igual aunque cambien las mayúsculas', async () => {
    await seedAccount(ctx, { username: 'ana_p', status: 'suspended' });
    const token = await invite();
    const before = await authUserCount();
    expect(await codeOf(handleRegister(ctx, form(token, { username: 'ANA_P' }), null))).toBe('username-taken');
    expect(await status()).toBe('pending');
    expect(await authUserCount()).toBe(before);
  });
});

describe('register · invitación', () => {
  it('RF-2 (001): sin enlace, con enlace inexistente o mal tipado se rechaza', async () => {
    expect(await codeOf(handleRegister(ctx, form(''), null))).toBe('invalid-request');
    expect(await codeOf(handleRegister(ctx, { ...form('x'), token: undefined }, null))).toBe('invalid-request');
    expect(await codeOf(handleRegister(ctx, form('x'.repeat(32)), null))).toBe('invitation-not-found');
  });

  it('RF-2 (001): un enlace ya usado se rechaza', async () => {
    const token = await invite();
    await handleRegister(ctx, form(token), null);
    expect(await codeOf(handleRegister(ctx, form(token, { username: 'otra' }), null))).toBe('invitation-used');
  });

  it('RF-2 (001): un enlace vencido se rechaza', async () => {
    const token = await invite();
    ctx.setNow(new Date(ctx.now().getTime() + 31 * DAY));
    expect(await codeOf(handleRegister(ctx, form(token), null))).toBe('invitation-expired');
    expect(await authUserCount()).toBe(1);
  });

  it('RF-2 (001): un enlace anulado o reemplazado por una renovación se rechaza', async () => {
    const old = await invite();
    const fresh = await invite();
    expect(await codeOf(handleRegister(ctx, form(old), null))).toBe('invitation-not-found');
    await handleCancelInvitation(ctx, { email: 'ana@ejemplo.org' }, facilitator);
    expect(await codeOf(handleRegister(ctx, form(fresh), null))).toBe('invitation-not-found');
  });

  it('RF-2 (001): se anula o renueva la invitación mientras se completa el registro', async () => {
    const token = await invite();
    const cancelling = withTransactionHook(ctx, {
      before: async () => void (await handleCancelInvitation(ctx, { email: 'ana@ejemplo.org' }, facilitator)),
    });
    expect(await codeOf(handleRegister(cancelling, form(token), null))).toBe('invitation-cancelled');
    expect(await status()).toBe('cancelled');

    const token2 = await invite();
    const renewing = withTransactionHook(ctx, { before: async () => void (await invite()) });
    expect(await codeOf(handleRegister(renewing, form(token2), null))).toBe('invitation-not-found');
    expect(await status()).toBe('pending');
    expect((await ctx.db.collection('accounts').get()).size).toBe(1); // solo la facilitadora
    expect(await authUserCount()).toBe(1);
  });

  it('RF-2 (001): un correo que ya tiene cuenta se rechaza', async () => {
    const token = await invite();
    await seedAccount(ctx, { email: 'ana@ejemplo.org', username: 'otra' });
    expect(await codeOf(handleRegister(ctx, form(token), null))).toBe('account-exists');
    expect(await status()).toBe('pending');
  });
});

describe('register · concurrencia y compensación', () => {
  it('RF-2 (001): dos registros con el mismo usuario a la vez, solo uno gana', async () => {
    const a = await invite('ana@ejemplo.org');
    const b = await invite('beto@ejemplo.org');
    const results = await Promise.allSettled([
      handleRegister(ctx, form(a), null),
      handleRegister(ctx, form(b, { name: 'Beto' }), null),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const loser = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect((loser.reason as ApiError).code).toBe('username-taken');
    expect((await ctx.db.collection('accounts').where('username', '==', 'ana_p').get()).size).toBe(1);
    expect(await authUserCount()).toBe(2); // facilitadora + la ganadora
    const loserEmail = (await status('ana@ejemplo.org')) === 'accepted' ? 'beto@ejemplo.org' : 'ana@ejemplo.org';
    expect(await status(loserEmail)).toBe('pending');
  }, 20_000);

  it('RF-2 (001): si la transacción falla se borra el usuario de Auth', async () => {
    const token = await invite();
    const broken = withTransactionHook(ctx, { fail: true });
    await expect(handleRegister(broken, form(token), null)).rejects.toThrow('boom');
    await expect(ctx.auth.getUserByEmail('ana@ejemplo.org')).rejects.toThrow();
    expect(await status()).toBe('pending');
  });

  it('RF-2 (001): un usuario de Auth huérfano de hace más de cinco minutos se reemplaza y el registro termina bien', async () => {
    // El reloj de la prueba avanza; el huérfano se crea con la hora real, así que parece de hace 10 minutos.
    ctx.setNow(new Date(Date.now() + 10 * 60 * 1000));
    const token = await invite();
    const orphan = await ctx.auth.createUser({ email: 'ana@ejemplo.org', password: 'clave-vieja-1234' });
    const result = (await handleRegister(ctx, form(token), null)) as { uid: string };
    expect(result.uid).not.toBe(orphan.uid);
    expect((await ctx.auth.getUserByEmail('ana@ejemplo.org')).uid).toBe(result.uid);
    expect(await status()).toBe('accepted');
  });

  it('RF-8 (016) · 8.2: un usuario de Auth sin cuenta creado hace menos de cinco minutos no se borra: puede ser de otro registro en curso', async () => {
    const token = await invite();
    // Creado con la hora real; el reloj de la prueba (septiembre) lo ve como «ahora».
    const inProgress = await ctx.auth.createUser({ email: 'ana@ejemplo.org', password: 'clave-de-otro-1234' });
    expect(await codeOf(handleRegister(ctx, form(token), null))).toBe('invitation-used');
    expect((await ctx.auth.getUserByEmail('ana@ejemplo.org')).uid).toBe(inProgress.uid);
    expect(await status()).toBe('pending');
  });

  it('RF-8 (016) · 8.2: dos registros simultáneos con la misma invitación dejan una sola cuenta con su usuario de Auth', async () => {
    for (const email of ['ana@ejemplo.org', 'beto@ejemplo.org', 'carla@ejemplo.org']) {
      const token = await invite(email);
      const results = await Promise.allSettled([
        handleRegister(ctx, form(token, { username: `u_${email.slice(0, 2)}_1` }), null),
        handleRegister(ctx, form(token, { username: `u_${email.slice(0, 2)}_2` }), null),
      ]);
      const winners = results.filter((r): r is PromiseFulfilledResult<{ uid: string }> => r.status === 'fulfilled');
      expect(winners).toHaveLength(1);
      const loser = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
      expect(['invitation-used', 'account-exists']).toContain((loser?.reason as ApiError).code);

      const uid = winners[0]!.value.uid;
      const accounts = await ctx.db.collection('accounts').where('email', '==', email).get();
      expect(accounts.size).toBe(1);
      expect(accounts.docs[0]?.id).toBe(uid);
      expect((await ctx.auth.getUser(uid)).email).toBe(email);
      expect((await ctx.auth.getUserByEmail(email)).uid).toBe(uid);
      expect(await status(email)).toBe('accepted');
    }
    expect(await authUserCount()).toBe(4); // facilitadora + las tres registradas
  }, 30_000);
});

describe('register · cuota por origen', () => {
  it('Sin spec (análisis de seguridad del 29-11-2026), RF-2 (001): 10 llamadas por hora por origen; la 11 es rate-limited sin tocar la invitación, y otro origen sigue pudiendo', async () => {
    const token = await invite();
    const usersBefore = await authUserCount();
    const bad = form('x'.repeat(32));
    for (let i = 0; i < 10; i += 1) expect(await codeOf(handleRegister(ctx, bad, null))).toBe('invitation-not-found');
    expect(await codeOf(handleRegister(ctx, form(token), null))).toBe('rate-limited');
    expect(await status()).toBe('pending');
    expect(await authUserCount()).toBe(usersBefore);
    const other = withOrigin(ctx, '203.0.113.8', 'sal-de-prueba');
    await handleRegister(other, form(token), null);
    expect(await status()).toBe('accepted');
  });

  it('Sin spec (análisis de seguridad del 29-11-2026), RF-2 (001): pasada la hora el origen vuelve a poder registrarse', async () => {
    const token = await invite();
    for (let i = 0; i < 10; i += 1) await codeOf(handleRegister(ctx, form('x'.repeat(32)), null));
    expect(await codeOf(handleRegister(ctx, form(token), null))).toBe('rate-limited');
    ctx.setNow(new Date('2026-09-01T16:00:01Z'));
    await handleRegister(ctx, form(token), null);
    expect(await status()).toBe('accepted');
  });
});
