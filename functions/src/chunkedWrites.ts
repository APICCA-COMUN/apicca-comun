// Sin spec (análisis de seguridad del 29-11-2026) · Reparto de escrituras sin tope entre una transacción (o lote) y lotes
// posteriores. Una transacción o un lote admite 500 escrituras; lo que no tiene tope (las Acciones Comunes de una cuenta) se
// divide en unidades que no se parten (una Acción Común y su participación) y lo que no cabe sale en lotes aparte.
import type { DocumentReference, Firestore } from 'firebase-admin/firestore';

/** Escrituras que admite una transacción o un lote de Firestore. */
export const TX_WRITE_LIMIT = 500;
/** Tamaño de cada lote posterior: por debajo del tope, con holgura. */
export const BATCH_WRITE_LIMIT = 400;

/** Una transacción o un lote: los dos actualizan y borran documentos. */
export interface Writer {
  update(ref: DocumentReference, data: Record<string, unknown>): unknown;
  delete(ref: DocumentReference): unknown;
}

/** Escrituras que deben ir juntas (`size` de ellas). */
export interface WriteUnit {
  size: number;
  apply(writer: Writer): void;
}

/**
 * Las primeras unidades que caben en `budget` escrituras van `inside` (a la transacción o al primer lote); el resto se reparte en
 * lotes de hasta `batchLimit` escrituras, sin partir ninguna unidad. Un presupuesto negativo manda todo a los lotes.
 */
export function splitByBudget(units: WriteUnit[], budget: number, batchLimit = BATCH_WRITE_LIMIT): { inside: WriteUnit[]; batches: WriteUnit[][] } {
  const inside: WriteUnit[] = [];
  let used = 0;
  let index = 0;
  while (index < units.length && used + units[index]!.size <= budget) {
    used += units[index]!.size;
    inside.push(units[index]!);
    index += 1;
  }
  const batches: WriteUnit[][] = [];
  let current: WriteUnit[] = [];
  let size = 0;
  for (const unit of units.slice(index)) {
    if (current.length > 0 && size + unit.size > batchLimit) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(unit);
    size += unit.size;
  }
  if (current.length > 0) batches.push(current);
  return { inside, batches };
}

/** Escribe cada grupo en su propio lote, uno tras otro. */
export async function commitBatches(db: Firestore, batches: WriteUnit[][]): Promise<void> {
  for (const units of batches) {
    const batch = db.batch();
    for (const unit of units) unit.apply(batch);
    await batch.commit();
  }
}
