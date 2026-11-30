// RF-9 (010), D-T6 (010) · Lo que la suspensión cambia en las Acciones Comunes, sin borrar nada: las participaciones de la
// persona pasan a `suspended` y dejan de contar, y lo que propuso sale de la lista (`authorSuspended`, `isListed`). Reactivar
// lo deshace (los dos dentro de una transacción). Las lecturas van antes que las escrituras, como pide la transacción de `suspendAccount`.
// Sin spec (análisis de seguridad del 29-11-2026): `commonActions/{id}` es público y trae `participantUids`; si la suspensión dejara
// el uid en la lista, cualquier visitante deduciría quién está suspendido (las reglas ya ocultan `participants/{uid}`). Por eso
// suspender saca el uid de la lista (`arrayRemove`) y reactivar lo devuelve (`arrayUnion`). Como la lista ya no sirve para
// encontrar las participaciones de una cuenta suspendida, se buscan por `participants` (consulta de grupo por `uid`, con su
// excepción de índice en `firestore.indexes.json`, generada desde `shared/domain/indexes.ts`).
import { FieldValue, type DocumentReference, type Query, type QuerySnapshot, type Transaction } from 'firebase-admin/firestore';
import { isListed, type CommonActionDoc } from '../../shared/domain/commonActions';
import type { WriteUnit } from './chunkedWrites';
import type { Ctx } from './context';

export interface ActionSuspensionPlan {
  /**
   * Una unidad por Acción Común afectada: su participación (si cambia) y su propio documento, que no se parten entre lotes. Sin tope:
   * una cuenta puede sumarse a muchas Acciones Comunes, así que quien llama reparte las unidades entre su transacción o lote y
   * lotes posteriores con `splitByBudget` (Sin spec, análisis de seguridad del 29-11-2026).
   */
  units: WriteUnit[];
}

interface Reader {
  query(query: Query): Promise<QuerySnapshot>;
}

async function plan(ctx: Ctx, uid: string, suspended: boolean, read: Reader): Promise<ActionSuspensionPlan> {
  const actions = ctx.db.collection('commonActions');
  // Sin spec (análisis de seguridad del 29-11-2026): consulta de grupo por `participants.uid`; solo cuentan las de una Acción Común.
  const joined = await read.query(ctx.db.collectionGroup('participants').where('uid', '==', uid));
  const authored = await read.query(actions.where('authorUid', '==', uid));
  const changes = new Map<string, { participant: DocumentReference | null; fields: Record<string, unknown> }>();
  const change = (path: string) => changes.get(path) ?? changes.set(path, { participant: null, fields: {} }).get(path)!;
  for (const entry of joined.docs) {
    const action = entry.ref.parent.parent;
    if (action === null || action.parent.id !== 'commonActions' || entry.get('suspended') === suspended) continue;
    const found = change(action.path);
    found.participant = entry.ref;
    found.fields['participantCount'] = FieldValue.increment(suspended ? -1 : 1);
    found.fields['participantUids'] = suspended ? FieldValue.arrayRemove(uid) : FieldValue.arrayUnion(uid);
  }
  for (const doc of authored.docs) {
    const data = doc.data() as CommonActionDoc;
    Object.assign(change(doc.ref.path).fields, { authorSuspended: suspended, isListed: isListed({ ...data, authorSuspended: suspended }) });
  }
  const units = [...changes].map(([path, { participant, fields }]): WriteUnit => ({
    size: participant === null ? 1 : 2,
    apply(writer) {
      if (participant !== null) writer.update(participant, { suspended });
      writer.update(ctx.db.doc(path), fields);
    },
  }));
  return { units };
}

/** Dentro de la transacción de `suspendAccount`. */
export const planActionSuspension = (ctx: Ctx, tx: Transaction, uid: string): Promise<ActionSuspensionPlan> =>
  plan(ctx, uid, true, { query: (query) => tx.get(query) });

/** Dentro de la transacción de `reactivateAccount` (Sin spec, análisis de seguridad del 29-11-2026: antes iba en un lote fuera de transacción). */
export const planActionReactivation = (ctx: Ctx, tx: Transaction, uid: string): Promise<ActionSuspensionPlan> =>
  plan(ctx, uid, false, { query: (query) => tx.get(query) });
