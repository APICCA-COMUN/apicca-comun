// RF-5 (001) · Reactivar una cuenta suspendida. RF-9 (010), D-T6 (010): vuelven sus participaciones y lo que propuso en
// Acciones Comunes. Sin spec (análisis de seguridad del 29-11-2026): al suspenderla sus propuestas abiertas se retiraron y no
// se reabren; solo se desmarcan (`authorSuspended: false`) las que hubieran quedado abiertas y marcadas de antes (RF-14 (004) · 14.7).
// Sin spec (análisis de seguridad del 29-11-2026): todo va en una transacción que relee la cuenta de quien reactiva, así que quien
// fue suspendida entre el chequeo y el commit no reactiva a nadie. Como en `suspendAccount`, lo que no quepa de las 500
// escrituras sale en lotes justo después.
import { requireFacilitator, requireFacilitatorInTx } from '../access';
import { commitBatches, splitByBudget, TX_WRITE_LIMIT, type WriteUnit } from '../chunkedWrites';
import { planActionReactivation } from '../commonActionSuspension';
import type { Ctx } from '../context';
import { ApiError } from '../errors';
import { readTarget } from './accountStatus';

export async function handleReactivateAccount(ctx: Ctx, payload: Record<string, unknown>, uid: string | null): Promise<Record<string, never>> {
  await requireFacilitator(ctx, uid); // rechazo rápido; la decisión final se toma con la cuenta releída en la transacción
  const target = await readTarget(ctx, payload);
  const accountRef = ctx.db.doc(`accounts/${target.uid}`);
  let rest: WriteUnit[][] = [];
  await ctx.db.runTransaction(async (tx) => {
    // Lecturas primero: quien reactiva, la cuenta destino, sus propuestas abiertas y sus Acciones Comunes.
    const actor = await requireFacilitatorInTx(ctx, tx, uid);
    if (!(await tx.get(accountRef)).exists) throw new ApiError('invalid-request');
    const authored = await tx.get(ctx.db.collection('amendments').where('authorUid', '==', target.uid).where('isOpen', '==', true));
    const actions = await planActionReactivation(ctx, tx, target.uid);
    // Sin spec (análisis de seguridad del 29-11-2026): una transacción admite 500 escrituras; lo que no quepa de las Acciones Comunes
    // sale en lotes aparte, tras la cuenta (reactivarla otra vez retoma lo que falte: lo ya devuelto se salta).
    const split = splitByBudget(actions.units, TX_WRITE_LIMIT - 1 - authored.size);
    rest = split.batches;
    tx.update(accountRef, { status: 'active', reactivatedBy: actor.uid, reactivatedAt: ctx.now() });
    // Solo quedan abiertas con la marca las de suspensiones anteriores al retiro: vuelven a contar su acuerdo implícito.
    for (const doc of authored.docs) tx.update(doc.ref, { authorSuspended: false });
    for (const unit of split.inside) unit.apply(tx);
  });
  await commitBatches(ctx.db, rest);
  return {};
}
