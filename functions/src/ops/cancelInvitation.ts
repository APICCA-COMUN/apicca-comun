// RF-1 (001), RF-8 (016) · Anular una invitación pendiente o vencida: su enlace (el hash del token) deja de existir.
import { FieldValue } from 'firebase-admin/firestore';
import { emailKey } from '../../../shared/domain/invitations';
import { personalDataPurgeAt } from '../../../shared/domain/retention';
import { requireFacilitator, requireFacilitatorInTx } from '../access';
import type { Ctx } from '../context';
import { ApiError } from '../errors';
import { readEmail } from './emailPayload';

export async function handleCancelInvitation(ctx: Ctx, payload: Record<string, unknown>, uid: string | null): Promise<Record<string, never>> {
  await requireFacilitator(ctx, uid); // rechazo rápido; la decisión final se toma con la cuenta releída en la transacción
  const ref = ctx.db.doc(`invitations/${await emailKey(readEmail(payload))}`);
  await ctx.db.runTransaction(async (tx) => {
    // Sin spec (análisis de seguridad del 29-11-2026): la cuenta de quien actúa se relee en la transacción, antes de toda escritura.
    const actor = await requireFacilitatorInTx(ctx, tx, uid);
    const snap = await tx.get(ref);
    if (!snap.exists) throw new ApiError('invitation-not-found');
    if (snap.get('status') !== 'pending') throw new ApiError('invitation-not-cancellable');
    // Sin spec (decisión del 29-11-2026): se borra 30 días después de anularse (TTL sobre `purgeAt`).
    tx.update(ref, { status: 'cancelled', tokenHash: FieldValue.delete(), cancelledBy: actor.uid, cancelledAt: ctx.now(), purgeAt: personalDataPurgeAt(ctx.now()) });
  });
  return {};
}
