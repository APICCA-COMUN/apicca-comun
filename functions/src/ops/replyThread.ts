// RF-4 (009) · 4.1, RNF-2 (009), RF-7 (016) · 7.1 · Responder en un hilo: añade el mensaje y actualiza actividad y número de respuestas.
// `messageCount` cuenta los mensajes del hilo, el de apertura incluido; la interfaz muestra `messageCount - 1` respuestas.
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { requireActor, requireActorInTx } from '../access';
import type { Ctx } from '../context';
import { ApiError } from '../errors';
import { takeDailySlot } from '../rateLimit';
import { readForumMessage, readThreadId } from './forumInput';

export async function handleReplyThread(ctx: Ctx, payload: Record<string, unknown>, uid: string | null): Promise<{ id: string }> {
  await requireActor(ctx, uid); // rechazo rápido; la decisión final se toma con la cuenta releída en la transacción
  const threadId = readThreadId(payload);
  const text = readForumMessage(payload['text']);
  const threadRef = ctx.db.doc(`threads/${threadId}`);
  const messageRef = threadRef.collection('messages').doc();
  await ctx.db.runTransaction(async (tx) => {
    // Sin spec (análisis de seguridad del 29-11-2026): la cuenta se relee en la transacción, antes de toda escritura.
    const actor = await requireActorInTx(ctx, tx, uid);
    const thread = await tx.get(threadRef);
    if (!thread.exists) throw new ApiError('thread-not-found');
    if (thread.get('isArchived') === true) throw new ApiError('thread-archived');
    // RF-7 (016) · 7.1, RF-3 (017): cuota diaria por persona, cobrada con la escritura; una respuesta rechazada no la gasta.
    const charge = await takeDailySlot(ctx, tx, 'reply', actor.uid);
    charge();
    const now = Timestamp.fromDate(ctx.now());
    tx.create(messageRef, { authorUid: actor.uid, authorUsername: actor.username, text, createdAt: now, editedAt: null, isArchived: false });
    tx.update(threadRef, { lastMessageAt: now, messageCount: FieldValue.increment(1) });
  });
  return { id: messageRef.id };
}
