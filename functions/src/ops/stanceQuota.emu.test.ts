// Sin spec (análisis de seguridad del 29-11-2026): las cinco operaciones de postura cobran la cuota diaria `stance` (50)
// y, cuando no escriben nada, no la gastan. Evita crear documentos sin tope objetando y retirando en bucle.
import { beforeEach, describe, expect, it } from 'vitest';
import { clearEmulators, createTestCtx, seedAccount, type TestCtx } from '../testing';
import { codeOf } from '../testing/apiceKit';
import { seedAmendment, seedConstitution } from '../testing/constitutionKit';
import { handleAgreeAmendment } from './agreeAmendment';
import { handleObjectAmendment } from './objectAmendment';
import { handleResolveObjection } from './resolveObjection';
import { handleRevokeAgreement } from './revokeAgreement';
import { handleWithdrawObjection } from './withdrawObjection';

let ctx: TestCtx;
let ana: string;
let beto: string;

const seedDaily = (uid: string, count: number) =>
  ctx.db.doc(`rateLimits/daily-stance-${uid}`).set({ count, windowStart: ctx.now(), expiresAt: new Date(ctx.now().getTime() + 24 * 3600 * 1000) });
const dailyCount = async (uid: string) => (await ctx.db.doc(`rateLimits/daily-stance-${uid}`).get()).get('count') as number | undefined;
const eventCount = async () => (await ctx.db.collection('amendments/a1/events').get()).size;

beforeEach(async () => {
  await clearEmulators();
  ctx = createTestCtx({ now: new Date('2026-10-01T12:00:00Z') });
  ana = (await seedAccount(ctx, { username: 'ana' })).uid;
  beto = (await seedAccount(ctx, { username: 'beto' })).uid;
  await seedConstitution(ctx, { isOpen: true, sections: [{ id: 's1' }] });
});

describe('posturas · cuota diaria «stance»', () => {
  it('acordar: con el cupo agotado responde rate-limited y no escribe; con uno libre acuerda y cobra', async () => {
    await seedAmendment(ctx, { id: 'a1', sectionId: 's1', author: { uid: ana, username: 'ana' } });
    await seedDaily(beto, 50);
    expect(await codeOf(handleAgreeAmendment(ctx, { amendmentId: 'a1' }, beto))).toBe('rate-limited');
    expect((await ctx.db.doc(`amendments/a1/stances/${beto}`).get()).exists).toBe(false);
    expect(await eventCount()).toBe(1);
    await seedDaily(beto, 49);
    await handleAgreeAmendment(ctx, { amendmentId: 'a1' }, beto);
    expect(await dailyCount(beto)).toBe(50);
  });

  it('acordar de nuevo (sin cambio) no gasta cupo', async () => {
    await seedAmendment(ctx, { id: 'a1', sectionId: 's1', author: { uid: ana, username: 'ana' }, stances: [{ uid: beto, username: 'beto' }] });
    await seedDaily(beto, 50);
    expect(await codeOf(handleAgreeAmendment(ctx, { amendmentId: 'a1' }, beto))).toBeUndefined();
    expect(await dailyCount(beto)).toBe(50);
  });

  it('revocar: con el cupo agotado responde rate-limited y el acuerdo sigue vigente', async () => {
    await seedAmendment(ctx, { id: 'a1', sectionId: 's1', author: { uid: ana, username: 'ana' }, stances: [{ uid: beto, username: 'beto' }] });
    await seedDaily(beto, 50);
    expect(await codeOf(handleRevokeAgreement(ctx, { amendmentId: 'a1' }, beto))).toBe('rate-limited');
    expect((await ctx.db.doc(`amendments/a1/stances/${beto}`).get()).get('agreement')).toBe('active');
    expect(await eventCount()).toBe(1);
  });

  it('revocar sin acuerdo vigente no gasta cupo', async () => {
    await seedAmendment(ctx, { id: 'a1', sectionId: 's1', author: { uid: ana, username: 'ana' } });
    await seedDaily(beto, 50);
    expect(await codeOf(handleRevokeAgreement(ctx, { amendmentId: 'a1' }, beto))).toBeUndefined();
    expect(await dailyCount(beto)).toBe(50);
  });

  it('objetar: con el cupo agotado responde rate-limited y no crea la objeción', async () => {
    await seedAmendment(ctx, { id: 'a1', sectionId: 's1', author: { uid: ana, username: 'ana' } });
    await seedDaily(beto, 50);
    expect(await codeOf(handleObjectAmendment(ctx, { amendmentId: 'a1', reason: 'No me convence.' }, beto))).toBe('rate-limited');
    expect((await ctx.db.collection('amendments/a1/objections').get()).size).toBe(0);
  });

  it('resolver y retirar una objeción: con el cupo agotado responden rate-limited y la objeción sigue abierta', async () => {
    await seedAmendment(ctx, { id: 'a1', sectionId: 's1', author: { uid: ana, username: 'ana' }, objections: [{ id: 'o1', uid: beto, username: 'beto' }] });
    await seedDaily(beto, 50);
    expect(await codeOf(handleResolveObjection(ctx, { amendmentId: 'a1', objectionId: 'o1' }, beto))).toBe('rate-limited');
    expect(await codeOf(handleWithdrawObjection(ctx, { amendmentId: 'a1', objectionId: 'o1' }, beto))).toBe('rate-limited');
    expect((await ctx.db.doc('amendments/a1/objections/o1').get()).get('status')).toBe('open');
  });

  it('el bucle objetar y retirar se corta al llegar al tope del día', async () => {
    await seedAmendment(ctx, { id: 'a1', sectionId: 's1', author: { uid: ana, username: 'ana' } });
    await seedDaily(beto, 46);
    for (let i = 0; i < 2; i += 1) {
      const { objectionId } = await handleObjectAmendment(ctx, { amendmentId: 'a1', reason: 'Otra vez.' }, beto);
      await handleWithdrawObjection(ctx, { amendmentId: 'a1', objectionId }, beto);
    }
    expect(await dailyCount(beto)).toBe(50);
    expect(await codeOf(handleObjectAmendment(ctx, { amendmentId: 'a1', reason: 'Otra más.' }, beto))).toBe('rate-limited');
    expect((await ctx.db.collection('amendments/a1/objections').get()).size).toBe(2);
  });

  it('una postura rechazada por otra causa (propuesta cerrada, propia) no gasta cupo', async () => {
    await seedAmendment(ctx, { id: 'a1', sectionId: 's1', author: { uid: ana, username: 'ana' } });
    await seedAmendment(ctx, { id: 'a2', sectionId: 's1', author: { uid: ana, username: 'ana' }, isOpen: false, result: 'rejected' });
    await seedDaily(beto, 49);
    expect(await codeOf(handleAgreeAmendment(ctx, { amendmentId: 'a2' }, beto))).toBe('amendment-closed');
    await seedDaily(ana, 49);
    expect(await codeOf(handleObjectAmendment(ctx, { amendmentId: 'a1', reason: 'Propia.' }, ana))).toBe('own-amendment');
    expect(await dailyCount(beto)).toBe(49);
    expect(await dailyCount(ana)).toBe(49);
  });
});
