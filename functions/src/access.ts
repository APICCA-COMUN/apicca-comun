// Quién llama: lee `accounts/{uid}` en cada op, así la suspensión surte efecto de inmediato
// sin esperar a que caduque el token (D-T3 (001), RF-5 (001)).
// Sin spec (análisis de seguridad del 29-11-2026): la lectura de afuera (`requireActor`, `requireFacilitator`) es un rechazo rápido;
// la decisión final de una escritura se toma con `requireActorInTx` / `requireFacilitatorInTx`, que releen la cuenta dentro de la
// transacción y así ven una suspensión que llegó entre el chequeo y el commit. Las cuatro comparten `checkActor`: toda comprobación
// nueva sobre quien actúa (por ejemplo, el segundo factor de Facilitación, que llega desde el contexto) se agrega ahí, una sola vez.
import type { Transaction } from 'firebase-admin/firestore';
import type { AccountDoc } from '../../shared/domain/accounts';
import { facilitatorFactorOk } from '../../shared/domain/secondFactor';
import type { Caller, Ctx } from './context';
import { ApiError } from './errors';

export interface Actor extends AccountDoc {
  uid: string;
}

export interface ActorOptions {
  /** Exige rol de facilitación (mismas comprobaciones y códigos que `requireFacilitator`). */
  facilitator?: boolean;
}

/**
 * Sin spec (análisis de seguridad del 29-11-2026): las comprobaciones de quien actúa, puras y en un solo lugar. `account` es lo
 * leído de `accounts/{uid}` (`undefined` si no existe) y `caller`, la sesión según el token (`ctx.caller`). Sin sesión es
 * `unauthenticated`; sin cuenta, `forbidden`; suspendida, `account-suspended`; una cuenta de Facilitación que no entró con el
 * segundo factor (fuera de los proyectos `demo-`), `second-factor-required`, en toda op y no solo en las de Facilitación, porque
 * hay permisos que dependen del rol (moderar el foro, `canEdit`, `canArchive`, `canManage`); y, en Facilitación, un rol
 * distinto es `forbidden`.
 */
export function checkActor(uid: string | null, account: AccountDoc | undefined, caller: Caller, options: ActorOptions = {}): Actor {
  if (uid === null) throw new ApiError('unauthenticated');
  if (account === undefined) throw new ApiError('forbidden');
  if (account.status !== 'active') throw new ApiError('account-suspended');
  if (account.role === 'facilitator' && !facilitatorFactorOk(caller)) throw new ApiError('second-factor-required');
  if (options.facilitator === true && account.role !== 'facilitator') throw new ApiError('forbidden');
  return { ...account, uid };
}

async function readActor(ctx: Ctx, uid: string | null, options: ActorOptions): Promise<Actor> {
  if (uid === null) return checkActor(uid, undefined, ctx.caller, options);
  const snap = await ctx.db.doc(`accounts/${uid}`).get();
  return checkActor(uid, snap.exists ? (snap.data() as AccountDoc) : undefined, ctx.caller, options);
}

/** Cuenta activa; sin sesión, sin cuenta o suspendida se rechaza con su código. */
export const requireActor = (ctx: Ctx, uid: string | null): Promise<Actor> => readActor(ctx, uid, {});

export const requireFacilitator = (ctx: Ctx, uid: string | null): Promise<Actor> => readActor(ctx, uid, { facilitator: true });

/**
 * Como `requireActor`, pero lee la cuenta dentro de la transacción. Es una lectura: va antes de cualquier escritura de `tx`.
 * Los datos de la cuenta que la op use al escribir (`username`, `role`) deben salir de lo que devuelve.
 */
export async function requireActorInTx(ctx: Ctx, tx: Transaction, uid: string | null, options: ActorOptions = {}): Promise<Actor> {
  if (uid === null) return checkActor(uid, undefined, ctx.caller, options);
  const snap = await tx.get(ctx.db.doc(`accounts/${uid}`));
  return checkActor(uid, snap.exists ? (snap.data() as AccountDoc) : undefined, ctx.caller, options);
}

/** Como `requireFacilitator`, dentro de la transacción. */
export const requireFacilitatorInTx = (ctx: Ctx, tx: Transaction, uid: string | null): Promise<Actor> =>
  requireActorInTx(ctx, tx, uid, { facilitator: true });
