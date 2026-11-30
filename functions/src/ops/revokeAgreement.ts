// RF-11 (004) · 11.1, 11.3, RF-12 (004) · 12.6, RNF-1 (004), D-T4 (004) · Revocar el acuerdo con una propuesta abierta.
// Sin acuerdo vigente no hace nada; quien propuso no tiene documento de postura y no revoca.
import { canTransitionAgreement, type AgreementState } from '../../../shared/domain/constitution';
import { requireActorInTx } from '../access';
import type { Ctx } from '../context';
import { ApiError } from '../errors';
import { readOpenAmendment, recordEvent } from '../amendmentStore';
import { takeDailySlot } from '../rateLimit';
import { readId } from './apiceInput';

export async function handleRevokeAgreement(ctx: Ctx, payload: Record<string, unknown>, uid: string | null): Promise<Record<string, never>> {
  if (uid === null) throw new ApiError('unauthenticated');
  const amendmentId = readId({ id: payload['amendmentId'] });
  await ctx.db.runTransaction(async (tx) => {
    // Sin spec (análisis de seguridad del 29-11-2026): la cuenta pasa por `checkActor` (cuenta, suspensión y segundo factor).
    const actor = await requireActorInTx(ctx, tx, uid);
    const open = await readOpenAmendment(ctx, tx, amendmentId);
    if (open.amendment.authorUid === uid) throw new ApiError('own-amendment');
    const stanceRef = open.ref.collection('stances').doc(uid);
    const stance = await tx.get(stanceRef);
    const from = (stance.get('agreement') as AgreementState | undefined) ?? 'none';
    if (from !== 'active' || !canTransitionAgreement(from, 'revoked')) return;
    // Sin spec (análisis de seguridad del 29-11-2026): cuota diaria `stance`, cobrada solo si la op escribe.
    const charge = await takeDailySlot(ctx, tx, 'stance', uid);
    charge();
    tx.update(stanceRef, { agreement: 'revoked' });
    recordEvent(ctx, tx, open, { kind: 'agreement-revoked', actor: { uid, username: actor.username } });
  });
  return {};
}
