// RF-5 (001) · Reactivar una cuenta suspendida. RF-9 (010), D-T6 (010): vuelven sus participaciones y lo que propuso en
// Acciones Comunes. Sin spec (análisis de seguridad del 29-11-2026): al suspenderla sus propuestas abiertas se retiraron y no
// se reabren; solo se desmarcan (`authorSuspended: false`) las que hubieran quedado abiertas y marcadas de antes (RF-14 (004) · 14.7).
import { requireFacilitator } from '../access';
import { commitBatches, splitByBudget, TX_WRITE_LIMIT } from '../chunkedWrites';
import { planActionReactivation } from '../commonActionSuspension';
import type { Ctx } from '../context';
import { readTarget } from './accountStatus';

export async function handleReactivateAccount(ctx: Ctx, payload: Record<string, unknown>, uid: string | null): Promise<Record<string, never>> {
  const actor = await requireFacilitator(ctx, uid);
  const target = await readTarget(ctx, payload);
  const authored = await ctx.db.collection('amendments').where('authorUid', '==', target.uid).where('isOpen', '==', true).get();
  const actions = await planActionReactivation(ctx, target.uid);
  const batch = ctx.db.batch();
  batch.update(ctx.db.doc(`accounts/${target.uid}`), { status: 'active', reactivatedBy: actor.uid, reactivatedAt: ctx.now() });
  // Solo quedan abiertas con la marca las de suspensiones anteriores al retiro: vuelven a contar su acuerdo implícito.
  for (const doc of authored.docs) batch.update(doc.ref, { authorSuspended: false });
  // Sin spec (análisis de seguridad del 29-11-2026): un lote admite 500 escrituras; lo que no quepa de las Acciones Comunes sale en lotes
  // aparte, tras la cuenta (reactivarla otra vez retoma lo que falte: lo ya devuelto se salta).
  const split = splitByBudget(actions.units, TX_WRITE_LIMIT - 1 - authored.size);
  for (const unit of split.inside) unit.apply(batch);
  await batch.commit();
  await commitBatches(ctx.db, split.batches);
  return {};
}
