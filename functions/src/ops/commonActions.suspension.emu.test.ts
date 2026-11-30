// T-5 (010) · RF-9 (010), D-T6 (010): al suspender una cuenta se ocultan sus participaciones y las Acciones Comunes que propuso,
// sin borrar nada; al reactivarla vuelven.
import { beforeEach, describe, expect, it } from 'vitest';
import { clearEmulators, createTestCtx, seedAccount, type TestCtx } from '../testing';
import { VALID } from '../testing/apiceKit';
import { handleCreateApice } from './createApice';
import { handleJoinCommonAction } from './joinCommonAction';
import { handleProposeCommonAction } from './proposeCommonAction';
import { handleReactivateAccount } from './reactivateAccount';
import { handleSuspendAccount } from './suspendAccount';

let ctx: TestCtx;
let ana: string;
let beto: string;
let fabi: string;
let apices: string[];

const action = async (id: string) => (await ctx.db.doc(`commonActions/${id}`).get()).data() as Record<string, unknown>;
const participant = async (id: string, uid: string) => (await ctx.db.doc(`commonActions/${id}/participants/${uid}`).get()).data() as Record<string, unknown> | undefined;
const propose = (uid: string) =>
  handleProposeCommonAction(ctx, { title: 'Agua lluvia', description: 'Juntemos el agua lluvia del barrio.', apiceIds: apices }, uid);

beforeEach(async () => {
  await clearEmulators();
  ctx = createTestCtx({ now: new Date('2026-11-10T12:00:00Z') });
  ana = (await seedAccount(ctx, { username: 'ana' })).uid;
  beto = (await seedAccount(ctx, { username: 'beto' })).uid;
  fabi = (await seedAccount(ctx, { username: 'fabi', role: 'facilitator' })).uid;
  apices = [];
  for (let i = 0; i < 3; i += 1) apices.push((await handleCreateApice(ctx, { ...VALID, name: `Ápice ${i}` }, ana)).id);
});

describe('Acciones Comunes · suspensión', () => {
  it('RF-9 (010): suspender oculta la participación (sin borrarla) y descuenta a la persona', async () => {
    const { id } = await propose(ana);
    await handleJoinCommonAction(ctx, { actionId: id }, beto);
    await handleSuspendAccount(ctx, { uid: beto }, fabi);
    expect(await participant(id, beto)).toEqual(expect.objectContaining({ uid: beto, suspended: true }));
    // Sin spec (análisis de seguridad del 29-11-2026): la lista pública no delata a la cuenta suspendida.
    expect(await action(id)).toEqual(expect.objectContaining({ participantCount: 1, participantUids: [ana], isListed: true }));
  });

  it('RF-9 (010), D-T6 (010): suspender a la autora saca de la lista lo que propuso, sin borrarlo', async () => {
    const { id } = await propose(ana);
    await handleSuspendAccount(ctx, { uid: ana }, fabi);
    expect(await action(id)).toEqual(expect.objectContaining({ authorSuspended: true, isListed: false, status: 'abierta' }));
    expect(await participant(id, ana)).toEqual(expect.objectContaining({ suspended: true }));
    expect(await action(id)).toEqual(expect.objectContaining({ participantUids: [], participantCount: 0 }));
  });

  it('RF-9 (010): reactivar devuelve las participaciones, el conteo y la lista', async () => {
    const { id } = await propose(ana);
    await handleJoinCommonAction(ctx, { actionId: id }, beto);
    await handleSuspendAccount(ctx, { uid: ana }, fabi);
    await handleSuspendAccount(ctx, { uid: beto }, fabi);
    await handleReactivateAccount(ctx, { uid: ana }, fabi);
    await handleReactivateAccount(ctx, { uid: beto }, fabi);
    expect(await action(id)).toEqual(expect.objectContaining({ authorSuspended: false, isListed: true, participantCount: 2 }));
    expect(await participant(id, beto)).toEqual(expect.objectContaining({ suspended: false }));
    expect((await action(id))['participantUids']).toEqual(expect.arrayContaining([ana, beto]));
  });

  it('Sin spec (análisis de seguridad del 29-11-2026): suspender quita el uid, reactivar lo devuelve, y el conteo coincide con el largo de la lista', async () => {
    const first = (await propose(ana)).id;
    const second = (await propose(ana)).id;
    const third = (await propose(beto)).id;
    for (const id of [first, second, third]) await handleJoinCommonAction(ctx, { actionId: id }, id === third ? ana : beto);
    const consistent = async () => {
      for (const id of [first, second, third]) {
        const data = await action(id);
        expect(data['participantCount'], id).toBe((data['participantUids'] as string[]).length);
      }
    };
    await consistent();

    await handleSuspendAccount(ctx, { uid: beto }, fabi);
    for (const id of [first, second, third]) expect((await action(id))['participantUids'], id).not.toContain(beto);
    expect((await ctx.db.collection('commonActions').where('participantUids', 'array-contains', beto).get()).size).toBe(0);
    await consistent();

    // Suspender dos veces no descuenta ni cambia nada más.
    await handleSuspendAccount(ctx, { uid: beto }, fabi).catch(() => undefined);
    await consistent();

    await handleReactivateAccount(ctx, { uid: beto }, fabi);
    for (const id of [first, second, third]) expect((await action(id))['participantUids'], id).toContain(beto);
    expect((await ctx.db.collection('commonActions').where('participantUids', 'array-contains', beto).get()).size).toBe(3);
    await consistent();
    expect((await action(first))['participantCount']).toBe(2);
    expect((await action(third))['participantCount']).toBe(2);
  });

  it('Sin spec (análisis de seguridad del 29-11-2026): la reactivación encuentra las participaciones por `participants.uid`, aunque la lista ya no tenga el uid', async () => {
    const { id } = await propose(ana);
    await handleJoinCommonAction(ctx, { actionId: id }, beto);
    await handleSuspendAccount(ctx, { uid: beto }, fabi);
    expect((await action(id))['participantUids']).toEqual([ana]);
    await handleReactivateAccount(ctx, { uid: beto }, fabi);
    expect(await participant(id, beto)).toEqual(expect.objectContaining({ suspended: false }));
    expect(await action(id)).toEqual(expect.objectContaining({ participantCount: 2 }));
  });
});
