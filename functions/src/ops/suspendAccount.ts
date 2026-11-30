// RF-5 (001) · Suspender una cuenta: surte efecto de inmediato (D-T3 (001)); su nombre de usuario y contenido se conservan.
// RF-14 (004) · 14.1, 14.7, RNF-1 (004), D-T9 (004) · En la misma transacción se retiran sus acuerdos y objeciones abiertas
// y se retiran sus propuestas abiertas (Sin spec, análisis de seguridad del 29-11-2026: antes solo se marcaban con
// `authorSuspended` y su lugar quedaba tomado sin que nadie pudiera cerrarlas). RF-7 (016) · 7.3, RF-4 (017): sus reservas de subida se
// borran en esa misma transacción, así que no sobreviven al cambio de estado. RF-9 (010), D-T6 (010): sus participaciones en
// Acciones Comunes se ocultan y lo que propuso sale de la lista, sin borrar nada.
// Sin spec (análisis de seguridad del 29-11-2026): una transacción admite 500 escrituras. Cuenta, posturas, propuestas propias y
// reservas están acotadas (404 en el peor caso, de `LIMITS`) y van siempre en la transacción; las Acciones Comunes no tienen
// tope, así que entran en lo que quede de las 500 y el resto sale en lotes justo después, ya con la cuenta suspendida.
// Si un lote falla, la cuenta queda suspendida y se vuelve a suspender: lo ya aplicado se salta (`suspended` ya está puesto).
import { canSuspend } from '../../../shared/domain/access';
import { requireFacilitator, requireFacilitatorInTx } from '../access';
import { commitBatches, splitByBudget, TX_WRITE_LIMIT, type WriteUnit } from '../chunkedWrites';
import { planActionSuspension } from '../commonActionSuspension';
import type { Ctx } from '../context';
import { ApiError } from '../errors';
import { applyStanceWithdrawals, planStanceWithdrawals } from '../withdrawStances';
import { readTarget } from './accountStatus';

export async function handleSuspendAccount(ctx: Ctx, payload: Record<string, unknown>, uid: string | null): Promise<Record<string, never>> {
  const quick = await requireFacilitator(ctx, uid); // rechazo rápido; la decisión final se toma con la cuenta releída en la transacción
  const target = await readTarget(ctx, payload);
  const permission = canSuspend({ uid: quick.uid, role: quick.role }, { uid: target.uid, role: target.account.role });
  if (!permission.ok) throw new ApiError(permission.code);
  const accountRef = ctx.db.doc(`accounts/${target.uid}`);
  let rest: WriteUnit[][] = [];
  await ctx.db.runTransaction(async (tx) => {
    // Lecturas primero: quien suspende (Sin spec, análisis de seguridad del 29-11-2026: si la suspendieron entre el chequeo y el commit,
    // no suspende), la cuenta (su estado y rol pueden haber cambiado) y las posturas (D-T9 (004)).
    const actor = await requireFacilitatorInTx(ctx, tx, uid);
    const fresh = await tx.get(accountRef);
    if (!fresh.exists) throw new ApiError('invalid-request');
    const recheck = canSuspend({ uid: actor.uid, role: actor.role }, { uid: target.uid, role: fresh.get('role') });
    if (!recheck.ok) throw new ApiError(recheck.code);
    const plan = await planStanceWithdrawals(ctx, tx, target.uid, fresh.get('username') as string);
    // Las reglas de Storage no leen el estado de la cuenta: sin reservas, una cuenta suspendida ya no sube. Son como mucho
    // 30 por día (RF-7 (016) · 7.3), lejos del tope de 500 escrituras por transacción.
    const reservations = await tx.get(ctx.db.collection('uploadReservations').where('uid', '==', target.uid));
    const actions = await planActionSuspension(ctx, tx, target.uid);
    // La cuenta (1), las posturas y propuestas propias y las reservas; a las Acciones Comunes les queda el resto de las 500.
    const split = splitByBudget(actions.units, TX_WRITE_LIMIT - 1 - plan.writeCount - reservations.size);
    rest = split.batches;
    tx.update(accountRef, { status: 'suspended', suspendedBy: actor.uid, suspendedAt: ctx.now() });
    applyStanceWithdrawals(ctx, tx, plan, { uid: actor.uid, username: actor.username });
    for (const doc of reservations.docs) tx.delete(doc.ref);
    for (const unit of split.inside) unit.apply(tx);
  });
  await ctx.auth.revokeRefreshTokens(target.uid);
  await commitBatches(ctx.db, rest);
  return {};
}
