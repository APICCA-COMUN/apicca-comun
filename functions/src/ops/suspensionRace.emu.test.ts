// Sin spec (análisis de seguridad del 29-11-2026) · Carrera con la suspensión: si Facilitación suspende a quien actúa entre el
// chequeo de afuera (`requireActor`) y la transacción, la escritura no ocurre. Cada prueba suspende (o cambia el rol o el nombre de)
// la cuenta justo antes de que empiece la transacción de la op, así que solo la lectura de dentro puede verlo.
// Una por operación, en cuatro familias: Acciones Comunes, foro, comentarios de propuestas y Facilitación.
import { beforeEach, describe, expect, it } from 'vitest';
import { emailKey } from '../../../shared/domain/invitations';
import type { Ctx } from '../context';
import { clearEmulators, createTestCtx, seedAccount, type TestCtx } from '../testing';
import { codeOf, VALID, withBeforeTransaction } from '../testing/apiceKit';
import { seedAmendment, seedConstitution } from '../testing/constitutionKit';
import { handleArchiveComment } from './archiveComment';
import { handleArchiveMessage } from './archiveMessage';
import { handleArchiveThread } from './archiveThread';
import { handleCancelInvitation } from './cancelInvitation';
import { handleCommentAmendment } from './commentAmendment';
import { handleCreateApice } from './createApice';
import { handleEditComment } from './editComment';
import { handleEditCommonAction } from './editCommonAction';
import { handleEditMessage } from './editMessage';
import { handleInvite } from './invite';
import { handleJoinCommonAction } from './joinCommonAction';
import { handleLeaveCommonAction } from './leaveCommonAction';
import { handleOpenThread } from './openThread';
import { handleProposeCommonAction } from './proposeCommonAction';
import { handleReactivateAccount } from './reactivateAccount';
import { handleReplyThread } from './replyThread';
import { handleResolveEnrollment } from './resolveEnrollment';
import { handleSetCommonActionStatus } from './setCommonActionStatus';
import { handleSuspendAccount } from './suspendAccount';

let ctx: TestCtx;
let ana: string;
let beto: string;
let fabi: string;

const doc = async (path: string) => (await ctx.db.doc(path).get()).data() as Record<string, unknown> | undefined;
const size = async (path: string) => (await ctx.db.collection(path).get()).size;
const suspend = (uid: string) => () => ctx.db.doc(`accounts/${uid}`).update({ status: 'suspended' }).then(() => undefined);
const demote = (uid: string) => () => ctx.db.doc(`accounts/${uid}`).update({ role: 'member' }).then(() => undefined);
/** Ctx cuya transacción corre `before` justo antes de empezar: entre el chequeo de afuera y el commit. */
const racing = (before: () => Promise<void>): Ctx => withBeforeTransaction(ctx, before);

beforeEach(async () => {
  await clearEmulators();
  ctx = createTestCtx({ now: new Date('2026-11-10T12:00:00Z') });
  ana = (await seedAccount(ctx, { username: 'ana' })).uid;
  beto = (await seedAccount(ctx, { username: 'beto' })).uid;
  fabi = (await seedAccount(ctx, { username: 'fabi', role: 'facilitator' })).uid;
});

describe('carrera con la suspensión · Acciones Comunes', () => {
  let apices: string[];
  let actionId: string;

  beforeEach(async () => {
    apices = [];
    for (let i = 0; i < 3; i += 1) apices.push((await handleCreateApice(ctx, { ...VALID, name: `Ápice ${i}` }, ana)).id);
    actionId = (await handleProposeCommonAction(ctx, { title: 'Agua lluvia', description: 'Juntemos el agua lluvia del barrio.', apiceIds: apices }, ana)).id;
  });

  it('joinCommonAction: quien se suma, suspendida a último momento, no queda como participante', async () => {
    expect(await codeOf(handleJoinCommonAction(racing(suspend(beto)), { actionId }, beto))).toBe('account-suspended');
    expect((await doc(`commonActions/${actionId}`))!['participantUids']).toEqual([ana]);
    expect(await size(`commonActions/${actionId}/participants`)).toBe(1);
  });

  it('leaveCommonAction: quien se retira, suspendida a último momento, no cambia la Acción Común', async () => {
    await handleJoinCommonAction(ctx, { actionId }, beto);
    expect(await codeOf(handleLeaveCommonAction(racing(suspend(beto)), { actionId }, beto))).toBe('account-suspended');
    expect((await doc(`commonActions/${actionId}`))!['participantUids']).toEqual([ana, beto]);
  });

  it('proposeCommonAction: quien propone, suspendida a último momento, no crea nada', async () => {
    const body = { title: 'Techo común', description: 'Techos que se comparten.', apiceIds: apices };
    expect(await codeOf(handleProposeCommonAction(racing(suspend(ana)), body, ana))).toBe('account-suspended');
    expect(await size('commonActions')).toBe(1);
  });

  it('editCommonAction: quien edita, suspendida a último momento, no deja versión nueva', async () => {
    const body = { actionId, title: 'Otro título', description: 'Otra descripción larga.' };
    expect(await codeOf(handleEditCommonAction(racing(suspend(ana)), body, ana))).toBe('account-suspended');
    expect((await doc(`commonActions/${actionId}`))!['version']).toBe(1);
    expect(await size(`commonActions/${actionId}/versions`)).toBe(1);
  });

  it('setCommonActionStatus: quien cierra, suspendida a último momento, no cambia el estado', async () => {
    expect(await codeOf(handleSetCommonActionStatus(racing(suspend(ana)), { actionId, status: 'cerrada' }, ana))).toBe('account-suspended');
    expect((await doc(`commonActions/${actionId}`))!['status']).toBe('abierta');
  });

  it('setCommonActionStatus: quien facilita y archiva, degradada a último momento, ya no archiva ajenas', async () => {
    expect(await codeOf(handleSetCommonActionStatus(racing(demote(fabi)), { actionId, status: 'archivada' }, fabi))).toBe('not-action-author');
    expect((await doc(`commonActions/${actionId}`))!['status']).toBe('abierta');
  });

  for (let round = 1; round <= 5; round += 1) {
    it(`sumarse frente a una suspensión real a la vez no sobrevive (corrida ${round})`, async () => {
      await Promise.all([codeOf(handleJoinCommonAction(ctx, { actionId }, beto)), codeOf(handleSuspendAccount(ctx, { uid: beto }, fabi))]);
      expect((await doc(`accounts/${beto}`))!['status']).toBe('suspended');
      expect((await doc(`commonActions/${actionId}`))!['participantUids']).not.toContain(beto);
    }, 30_000);
  }
});

describe('carrera con la suspensión · foro', () => {
  let threadId: string;
  let messageId: string;

  beforeEach(async () => {
    threadId = (await handleOpenThread(ctx, { title: '¿Cisterna o tanques?', axis: 'agua', text: 'Quiero comparar opciones.' }, ana)).id;
    messageId = (await handleReplyThread(ctx, { threadId, text: 'Yo prefiero tanques.' }, beto)).id;
  });

  it('openThread: quien abre, suspendida a último momento, no crea el hilo', async () => {
    const body = { title: 'Un hilo nuevo', axis: 'agua', text: 'Texto del hilo.' };
    expect(await codeOf(handleOpenThread(racing(suspend(ana)), body, ana))).toBe('account-suspended');
    expect(await size('threads')).toBe(1);
  });

  it('openThread: el nombre de usuario del hilo sale de la cuenta releída dentro de la transacción', async () => {
    const rename = () => ctx.db.doc(`accounts/${ana}`).update({ username: 'ana_nueva' }).then(() => undefined);
    const { id } = await handleOpenThread(racing(rename), { title: 'Un hilo nuevo', axis: 'agua', text: 'Texto del hilo.' }, ana);
    expect((await doc(`threads/${id}`))!['authorUsername']).toBe('ana_nueva');
  });

  it('replyThread: quien responde, suspendida a último momento, no deja mensaje', async () => {
    expect(await codeOf(handleReplyThread(racing(suspend(beto)), { threadId, text: 'Otra respuesta.' }, beto))).toBe('account-suspended');
    expect((await doc(`threads/${threadId}`))!['messageCount']).toBe(2);
    expect(await size(`threads/${threadId}/messages`)).toBe(2);
  });

  it('editMessage: quien edita, suspendida a último momento, no cambia el texto', async () => {
    expect(await codeOf(handleEditMessage(racing(suspend(beto)), { threadId, messageId, text: 'Editado.' }, beto))).toBe('account-suspended');
    expect((await doc(`threads/${threadId}/messages/${messageId}`))!['text']).toBe('Yo prefiero tanques.');
  });

  it('archiveMessage: quien archiva, suspendida a último momento, no archiva', async () => {
    expect(await codeOf(handleArchiveMessage(racing(suspend(beto)), { threadId, messageId }, beto))).toBe('account-suspended');
    expect((await doc(`threads/${threadId}/messages/${messageId}`))!['isArchived']).toBe(false);
  });

  it('archiveMessage: quien facilita, degradada a último momento, ya no archiva mensajes ajenos', async () => {
    expect(await codeOf(handleArchiveMessage(racing(demote(fabi)), { threadId, messageId }, fabi))).toBe('forbidden');
    expect((await doc(`threads/${threadId}/messages/${messageId}`))!['isArchived']).toBe(false);
  });

  it('archiveThread: quien archiva, suspendida a último momento, no archiva el hilo', async () => {
    expect(await codeOf(handleArchiveThread(racing(suspend(ana)), { threadId }, ana))).toBe('account-suspended');
    expect((await doc(`threads/${threadId}`))!['isArchived']).toBe(false);
  });
});

describe('carrera con la suspensión · comentarios de propuestas', () => {
  let commentId: string;

  beforeEach(async () => {
    await seedConstitution(ctx, { isOpen: true, sections: [{ id: 's1' }] });
    await seedAmendment(ctx, { id: 'a1', sectionId: 's1', author: { uid: ana, username: 'ana' } });
    commentId = (await handleCommentAmendment(ctx, { amendmentId: 'a1', text: 'Me parece bien.' }, beto)).id;
  });

  it('commentAmendment: quien comenta, suspendida a último momento, no deja comentario ni evento', async () => {
    expect(await codeOf(handleCommentAmendment(racing(suspend(beto)), { amendmentId: 'a1', text: 'Otro.' }, beto))).toBe('account-suspended');
    expect(await size('amendments/a1/comments')).toBe(1);
    expect((await doc('amendments/a1'))!['eventSeq']).toBe(2);
  });

  it('editComment: quien edita, suspendida a último momento, no cambia el comentario', async () => {
    expect(await codeOf(handleEditComment(racing(suspend(beto)), { amendmentId: 'a1', commentId, text: 'Editado.' }, beto))).toBe('account-suspended');
    expect((await doc(`amendments/a1/comments/${commentId}`))!['text']).toBe('Me parece bien.');
    expect(await size(`amendments/a1/comments/${commentId}/versions`)).toBe(0);
  });

  it('archiveComment: quien archiva, suspendida a último momento, no archiva', async () => {
    expect(await codeOf(handleArchiveComment(racing(suspend(beto)), { amendmentId: 'a1', commentId }, beto))).toBe('account-suspended');
    expect((await doc(`amendments/a1/comments/${commentId}`))!['archived']).toBe(false);
  });

  it('archiveComment: quien facilita, degradada a último momento, ya no archiva comentarios ajenos', async () => {
    expect(await codeOf(handleArchiveComment(racing(demote(fabi)), { amendmentId: 'a1', commentId }, fabi))).toBe('forbidden');
    expect((await doc(`amendments/a1/comments/${commentId}`))!['archived']).toBe(false);
  });
});

describe('carrera con la suspensión · Facilitación', () => {
  it('invite: quien invita, suspendida a último momento, no crea la invitación', async () => {
    expect(await codeOf(handleInvite(racing(suspend(fabi)), { email: 'nueva@ejemplo.org' }, fabi))).toBe('account-suspended');
    expect(await size('invitations')).toBe(0);
  });

  it('invite: quien invita, degradada a último momento, tampoco invita', async () => {
    expect(await codeOf(handleInvite(racing(demote(fabi)), { email: 'nueva@ejemplo.org' }, fabi))).toBe('forbidden');
    expect(await size('invitations')).toBe(0);
  });

  it('cancelInvitation: quien anula, suspendida a último momento, no anula', async () => {
    await handleInvite(ctx, { email: 'nueva@ejemplo.org' }, fabi);
    expect(await codeOf(handleCancelInvitation(racing(suspend(fabi)), { email: 'nueva@ejemplo.org' }, fabi))).toBe('account-suspended');
    expect((await doc(`invitations/${await emailKey('nueva@ejemplo.org')}`))!['status']).toBe('pending');
  });

  it('resolveEnrollment: quien resuelve, suspendida a último momento, ni acepta ni invita', async () => {
    const { id } = await ctx.db.collection('enrollmentRequests').add({ email: 'ana2@ejemplo.org', name: 'Ana', message: 'Quiero sumarme', status: 'pending', createdAt: ctx.now() });
    expect(await codeOf(handleResolveEnrollment(racing(suspend(fabi)), { id, decision: 'accept' }, fabi))).toBe('account-suspended');
    expect((await doc(`enrollmentRequests/${id}`))!['status']).toBe('pending');
    expect(await size('invitations')).toBe(0);
  });

  it('suspendAccount: quien suspende, suspendida a último momento, no suspende a nadie', async () => {
    expect(await codeOf(handleSuspendAccount(racing(suspend(fabi)), { uid: beto }, fabi))).toBe('account-suspended');
    expect((await doc(`accounts/${beto}`))!['status']).toBe('active');
  });

  it('reactivateAccount: quien reactiva, suspendida a último momento, no reactiva', async () => {
    await handleSuspendAccount(ctx, { uid: beto }, fabi);
    expect(await codeOf(handleReactivateAccount(racing(suspend(fabi)), { uid: beto }, fabi))).toBe('account-suspended');
    expect((await doc(`accounts/${beto}`))!['status']).toBe('suspended');
  });
});

describe('carrera con la suspensión · Ápices', () => {
  it('createApice: quien crea, suspendida a último momento, no crea ningún ápice ni cobra cupo', async () => {
    expect(await codeOf(handleCreateApice(racing(suspend(ana)), { ...VALID, name: 'Huerta' }, ana))).toBe('account-suspended');
    expect(await size('apices')).toBe(0);
  });
});
