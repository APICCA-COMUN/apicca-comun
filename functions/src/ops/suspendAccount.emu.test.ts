// T-1.27 y T-1.28: suspender y reactivar cuentas, con efecto inmediato (RF-5 (001)).
import { beforeEach, describe, expect, it } from 'vitest';
import { requireActor } from '../access';
import { ApiError } from '../errors';
import { Timestamp } from 'firebase-admin/firestore';
import { clearEmulators, createTestCtx, seedAccount, type TestCtx } from '../testing';
import { seedAmendment, seedConstitution } from '../testing/constitutionKit';
import { handleOpenAmendment } from './openAmendment';
import { handleReactivateAccount } from './reactivateAccount';
import { handleSuspendAccount } from './suspendAccount';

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
let member: string;

const status = async (uid: string) => (await ctx.db.doc(`accounts/${uid}`).get()).get('status');

beforeEach(async () => {
  await clearEmulators();
  ctx = createTestCtx({ now: new Date('2026-09-01T15:00:00Z') });
  facilitator = (await seedAccount(ctx, { username: 'fabi', role: 'facilitator' })).uid;
  member = (await seedAccount(ctx, { username: 'ana' })).uid;
});

describe('suspendAccount y reactivateAccount', () => {
  it('RF-5 (001): suspender cambia el estado y revoca los refresh tokens', async () => {
    const before = Date.parse((await ctx.auth.getUser(member)).tokensValidAfterTime ?? '');
    await new Promise((resolve) => setTimeout(resolve, 1100)); // la marca tiene resolución de segundos
    await handleSuspendAccount(ctx, { uid: member }, facilitator);
    expect(await status(member)).toBe('suspended');
    expect(Date.parse((await ctx.auth.getUser(member)).tokensValidAfterTime ?? '')).toBeGreaterThan(before);
  });

  it('RF-5 (001): reactivar devuelve la cuenta a activa', async () => {
    await handleSuspendAccount(ctx, { uid: member }, facilitator);
    await handleReactivateAccount(ctx, { uid: member }, facilitator);
    expect(await status(member)).toBe('active');
  });

  it('RF-5 (001): no se suspende a otro facilitador ni a sí misma', async () => {
    const other = (await seedAccount(ctx, { username: 'fede', role: 'facilitator' })).uid;
    expect(await codeOf(handleSuspendAccount(ctx, { uid: other }, facilitator))).toBe('cannot-suspend-facilitator');
    expect(await codeOf(handleSuspendAccount(ctx, { uid: facilitator }, facilitator))).toBe('cannot-suspend-self');
    expect(await status(other)).toBe('active');
    expect(await status(facilitator)).toBe('active');
  });

  it('RF-5 (001): quien no es facilitador no suspende ni reactiva', async () => {
    const third = (await seedAccount(ctx, { username: 'beto' })).uid;
    expect(await codeOf(handleSuspendAccount(ctx, { uid: third }, member))).toBe('forbidden');
    await handleSuspendAccount(ctx, { uid: third }, facilitator);
    expect(await codeOf(handleReactivateAccount(ctx, { uid: third }, member))).toBe('forbidden');
  });

  it('RF-5 (001): una cuenta inexistente o un payload sin uid se rechaza', async () => {
    expect(await codeOf(handleSuspendAccount(ctx, { uid: 'nadie' }, facilitator))).toBe('invalid-request');
    expect(await codeOf(handleReactivateAccount(ctx, {}, facilitator))).toBe('invalid-request');
  });
});

describe('suspensión inmediata', () => {
  it('RF-5 (001): la siguiente op de la persona suspendida falla sin esperar a que caduque su token', async () => {
    await requireActor(ctx, member);
    await handleSuspendAccount(ctx, { uid: member }, facilitator);
    expect(await codeOf(requireActor(ctx, member))).toBe('account-suspended');
    await handleReactivateAccount(ctx, { uid: member }, facilitator);
    await expect(requireActor(ctx, member)).resolves.toMatchObject({ uid: member });
  });

  it('RF-5 (001): el nombre de usuario y el contenido de la cuenta suspendida siguen ahí', async () => {
    await handleSuspendAccount(ctx, { uid: member }, facilitator);
    expect((await ctx.db.doc('usernames/ana').get()).get('uid')).toBe(member);
    expect(await ctx.db.doc(`accounts/${member}`).get()).toMatchObject({ exists: true });
    expect((await ctx.db.doc(`accounts/${member}`).get()).get('username')).toBe('ana');
  });
});

describe('suspensión y propuestas (T-8.1, RF-14 (004))', () => {
  let ana: string;
  const stanceOf = async (id: string) => (await ctx.db.doc(`amendments/${id}/stances/${member}`).get()).data();

  beforeEach(async () => {
    ana = (await seedAccount(ctx, { username: 'anaa' })).uid;
    await seedConstitution(ctx, { isOpen: true, sections: [{ id: 's1' }, { id: 's2' }] });
    const author = { uid: ana, username: 'anaa' };
    await seedAmendment(ctx, { id: 'a1', sectionId: 's1', author, stances: [{ uid: member, username: 'ana' }] });
    await seedAmendment(ctx, { id: 'a2', sectionId: 's2', author, objections: [{ id: 'o1', uid: member, username: 'ana' }] });
  });

  it('RF-14 (004) · 14.1: al suspender se retiran el acuerdo y la objeción abierta, con la marca de cuenta inactiva', async () => {
    await handleSuspendAccount(ctx, { uid: member }, facilitator);
    expect(await status(member)).toBe('suspended');
    expect(await stanceOf('a1')).toMatchObject({ agreement: 'withdrawn', withdrawnReason: 'inactive' });
    expect(await stanceOf('a2')).toMatchObject({ openObjectionId: null });
    const objection = (await ctx.db.doc('amendments/a2/objections/o1').get()).data();
    expect(objection).toMatchObject({ status: 'withdrawn', closedBy: 'inactive', resolvedByRevision: null });
    expect((objection?.['closedAt'] as Timestamp).toDate().toISOString()).toBe('2026-09-01T15:00:00.000Z');
  });

  it('RF-14 (004) · 14.1: si la transacción falla, no cambian ni el estado ni las posturas', async () => {
    await ctx.db.doc('amendments/a2').update({ eventSeq: 0 }); // el evento 1 ya existe: el commit falla por completo
    await expect(handleSuspendAccount(ctx, { uid: member }, facilitator)).rejects.toThrow();
    expect(await status(member)).toBe('active');
    expect(await stanceOf('a1')).toMatchObject({ agreement: 'active', withdrawnReason: null });
    expect((await ctx.db.doc('amendments/a2/objections/o1').get()).get('status')).toBe('open');
    expect((await ctx.db.collection('amendments/a1/events').get()).size).toBe(1);
  });

  it('RF-14 (004) · 14.1: las propuestas cerradas y las posturas de otras personas no se tocan', async () => {
    const other = (await seedAccount(ctx, { username: 'beto' })).uid;
    await seedConstitution(ctx, { isOpen: true, sections: [{ id: 's1' }, { id: 's2' }, { id: 's3' }] });
    await seedAmendment(ctx, { id: 'a3', sectionId: 's3', author: { uid: ana, username: 'anaa' }, isOpen: false, result: 'approved', stances: [{ uid: member, username: 'ana' }] });
    await ctx.db.doc(`amendments/a1/stances/${other}`).set({ username: 'beto', agreement: 'active', agreedAtRevision: 1, agreedAt: null, openObjectionId: null, withdrawnReason: null });
    await handleSuspendAccount(ctx, { uid: member }, facilitator);
    expect((await ctx.db.doc(`amendments/a3/stances/${member}`).get()).get('agreement')).toBe('active');
    expect((await ctx.db.doc(`amendments/a1/stances/${other}`).get()).get('agreement')).toBe('active');
  });

  it('RNF-1 (004): el retiro por suspensión deja evento con quién y cuándo, con el nombre de usuario de ese momento', async () => {
    await ctx.db.doc(`accounts/${facilitator}`).update({ username: 'fabiana' });
    await handleSuspendAccount(ctx, { uid: member }, facilitator);
    const events = await ctx.db.collection('amendments/a1/events').orderBy('seq').get();
    expect(events.size).toBe(2);
    const event = events.docs[1]!.data();
    expect(event).toMatchObject({ kind: 'stance-withdrawn-inactive', uid: facilitator, username: 'fabiana', detail: { subjectUid: member, subjectUsername: 'ana' } });
    expect((event['at'] as Timestamp).toDate().toISOString()).toBe('2026-09-01T15:00:00.000Z');
    expect((await ctx.db.collection('amendments/a2/events').get()).size).toBe(2);
  });
});

describe('suspensión y propuestas propias (D-T9 (004))', () => {
  const closed = async (id: string) => (await ctx.db.doc(`amendments/${id}`).get()).data() as Record<string, unknown>;
  const meta = async (id: string) => (await ctx.db.doc(`constitutionSections/${id}/private/meta`).get()).data() as Record<string, unknown>;

  async function seedAuthored() {
    await seedConstitution(ctx, { isOpen: true, sections: [{ id: 's1' }, { id: 's2' }, { id: 's3' }, { id: 's4' }] });
    const other = (await seedAccount(ctx, { username: 'beto' })).uid;
    await seedAmendment(ctx, { id: 'a1', sectionId: 's1', author: { uid: member, username: 'ana' }, stances: [{ uid: other, username: 'beto' }] });
    await seedAmendment(ctx, { id: 'a2', kind: 'add', after: 's2', author: { uid: member, username: 'ana' } });
    await seedAmendment(ctx, { id: 'a3', sectionId: 's3', author: { uid: facilitator, username: 'fabi' } });
    await seedAmendment(ctx, { id: 'a4', sectionId: 's4', author: { uid: member, username: 'ana' }, isOpen: false, result: 'approved' });
    return other;
  }

  it('Sin spec (análisis de seguridad del 29-11-2026), RF-14 (004) · 14.7: suspender a quien propuso retira sus propuestas abiertas y libera su lugar; las de otras personas y las cerradas no se tocan', async () => {
    await seedAuthored();
    await handleSuspendAccount(ctx, { uid: member }, facilitator);
    for (const id of ['a1', 'a2']) {
      expect(await closed(id)).toMatchObject({ isOpen: false, result: 'withdrawn' });
      expect(((await closed(id))['closedAt'] as Timestamp).toDate().toISOString()).toBe('2026-09-01T15:00:00.000Z');
    }
    expect((await ctx.db.doc('amendmentSlots/s:s1').get()).exists).toBe(false);
    expect((await ctx.db.doc('amendmentSlots/a:s2').get()).exists).toBe(false);
    expect((await meta('s1'))['openAmendment']).toBeNull();
    expect(await closed('a3')).toMatchObject({ isOpen: true, result: null });
    expect((await ctx.db.doc('amendmentSlots/s:s3').get()).exists).toBe(true);
    expect(await closed('a4')).toMatchObject({ isOpen: false, result: 'approved' });
  });

  it('Sin spec (análisis de seguridad del 29-11-2026): el retiro deja el evento withdrawn-suspended firmado por Facilitación y conserva el contenido y las posturas de otras personas', async () => {
    const other = await seedAuthored();
    await handleSuspendAccount(ctx, { uid: member }, facilitator);
    const event = (await ctx.db.doc('amendments/a1/events/2').get()).data();
    expect(event).toMatchObject({ seq: 2, kind: 'withdrawn-suspended', uid: facilitator, username: 'fabi', detail: { subjectUid: member, subjectUsername: 'ana' } });
    expect((await ctx.db.doc('amendments/a1').get()).get('eventSeq')).toBe(2);
    expect((await closed('a1'))['title']).toBe('Propuesta a1');
    expect((await ctx.db.doc(`amendments/a1/stances/${other}`).get()).get('agreement')).toBe('active');
  });

  it('Sin spec (análisis de seguridad del 29-11-2026): otra cuenta puede abrir una propuesta en el lugar que dejó la cuenta suspendida', async () => {
    const other = await seedAuthored();
    expect(await handleOpenAmendment(ctx, { kind: 'change', sectionId: 's1', title: 'Nuevo', text: 'Texto nuevo.', motive: 'Motivo.' }, other)).toMatchObject({ ok: false, taken: true });
    await handleSuspendAccount(ctx, { uid: member }, facilitator);
    expect(await handleOpenAmendment(ctx, { kind: 'change', sectionId: 's1', title: 'Nuevo', text: 'Texto nuevo.', motive: 'Motivo.' }, other)).toMatchObject({ ok: true });
    expect(await handleOpenAmendment(ctx, { kind: 'add', after: 's2', title: 'Añadida', text: 'Texto.', motive: 'Motivo.' }, other)).toMatchObject({ ok: true });
  });

  it('Sin spec (análisis de seguridad del 29-11-2026): si la transacción falla no se retira ninguna propuesta', async () => {
    await seedAuthored();
    await ctx.db.doc('amendments/a2').update({ eventSeq: 0 }); // el evento 1 ya existe: el commit falla por completo
    await expect(handleSuspendAccount(ctx, { uid: member }, facilitator)).rejects.toThrow();
    expect(await status(member)).toBe('active');
    expect(await closed('a1')).toMatchObject({ isOpen: true, result: null });
    expect((await ctx.db.doc('amendmentSlots/s:s1').get()).exists).toBe(true);
  });

  it('Sin spec (análisis de seguridad del 29-11-2026), RF-14 (004) · 14.7: reactivarla no reabre lo retirado y desmarca las abiertas marcadas de antes', async () => {
    await seedAuthored();
    await handleSuspendAccount(ctx, { uid: member }, facilitator);
    await ctx.db.doc('amendments/a3').update({ authorUid: member, authorSuspended: true }); // marca de una suspensión anterior al retiro
    await handleReactivateAccount(ctx, { uid: member }, facilitator);
    expect(await status(member)).toBe('active');
    expect(await closed('a3')).toMatchObject({ isOpen: true, authorSuspended: false });
    expect(await closed('a1')).toMatchObject({ isOpen: false, result: 'withdrawn' });
    expect((await ctx.db.doc('amendmentSlots/s:s1').get()).exists).toBe(false);
  });
});

describe('suspensión y reservas de subida (spec 016)', () => {
  it('RF-7 (016) · 7.3: suspender una cuenta revoca sus reservas de subida y deja las de otras personas', async () => {
    const expiresAt = new Date(ctx.now().getTime() + 3_600_000);
    await ctx.db.doc('uploadReservations/r1').set({ uid: member, createdAt: ctx.now(), expiresAt });
    await ctx.db.doc('uploadReservations/r2').set({ uid: member, createdAt: ctx.now(), expiresAt });
    await ctx.db.doc('uploadReservations/r3').set({ uid: facilitator, createdAt: ctx.now(), expiresAt });
    await handleSuspendAccount(ctx, { uid: member }, facilitator);
    const left = (await ctx.db.collection('uploadReservations').get()).docs.map((doc) => doc.id);
    expect(left).toEqual(['r3']);
  });

  it('RF-4 (017): las reservas se borran en la misma transacción que suspende, aunque falle lo que viene después (D-T4 (017))', async () => {
    // Una cuenta sin usuario de Auth: la revocación de tokens, posterior a la transacción, falla.
    await ctx.db.doc('accounts/sin-auth').set({ email: 'sin-auth@ejemplo.org', name: 'Sin Auth', username: 'sinauth', role: 'member', status: 'active' });
    const expiresAt = new Date(ctx.now().getTime() + 3600 * 1000);
    await ctx.db.doc('uploadReservations/r9').set({ uid: 'sin-auth', createdAt: ctx.now(), expiresAt });
    await handleSuspendAccount(ctx, { uid: 'sin-auth' }, facilitator).catch(() => undefined);
    expect((await ctx.db.doc('accounts/sin-auth').get()).get('status')).toBe('suspended');
    expect((await ctx.db.doc('uploadReservations/r9').get()).exists).toBe(false);
  });
});
