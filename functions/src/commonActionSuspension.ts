// RF-9 (010), D-T6 (010) · Lo que la suspensión cambia en las Acciones Comunes, sin borrar nada: las participaciones de la
// persona pasan a `suspended` y dejan de contar, y lo que propuso sale de la lista (`authorSuspended`, `isListed`). Reactivar
// lo deshace. Las lecturas van antes que las escrituras, como pide la transacción de `suspendAccount`.
import { FieldValue, type DocumentReference, type DocumentSnapshot, type Query, type QuerySnapshot, type Transaction } from 'firebase-admin/firestore';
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
  doc(ref: DocumentReference): Promise<DocumentSnapshot>;
}

async function plan(ctx: Ctx, uid: string, suspended: boolean, read: Reader): Promise<ActionSuspensionPlan> {
  const actions = ctx.db.collection('commonActions');
  const joined = await read.query(actions.where('participantUids', 'array-contains', uid));
  const authored = await read.query(actions.where('authorUid', '==', uid));
  const participants = await Promise.all(joined.docs.map((doc) => read.doc(doc.ref.collection('participants').doc(uid))));
  const changes = new Map<string, { participant: DocumentReference | null; fields: Record<string, unknown> }>();
  const change = (path: string) => changes.get(path) ?? changes.set(path, { participant: null, fields: {} }).get(path)!;
  joined.docs.forEach((doc, index) => {
    const entry = participants[index];
    if (entry === undefined || !entry.exists || entry.get('suspended') === suspended) return;
    const found = change(doc.ref.path);
    found.participant = entry.ref;
    found.fields['participantCount'] = FieldValue.increment(suspended ? -1 : 1);
  });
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
  plan(ctx, uid, true, { query: (query) => tx.get(query), doc: (ref) => tx.get(ref) });

/** Para el lote de `reactivateAccount`. */
export const planActionReactivation = (ctx: Ctx, uid: string): Promise<ActionSuspensionPlan> => plan(ctx, uid, false, { query: (query) => query.get(), doc: (ref) => ref.get() });
