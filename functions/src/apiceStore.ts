// RF-12 (001) · Escritura transaccional del ápice y su versión (D-T5 (001)): cada guardado crea `versions/{n}` con el
// contenido completo y sube `version` del ápice en la misma transacción. Las ops reutilizan estas dos funciones.
// RF-5 (021) · 5.1, D-T13 (021): la ubicación publicada lleva la zona H3 del punto guardado.
// RF-2 (018), D-T7 (018): `saveVersion` cobra el cupo de ediciones como última lectura y lo escribe con el resto.
// Sin spec (análisis de seguridad del 29-11-2026): la redacción del historial de ubicación no tiene tope (una versión por
// edición, hasta 100 al día). Lo que cabe va en la transacción; el resto sale en lotes después del commit, con una marca
// `locationRedaction` en el ápice que la deja pendiente hasta el último lote, y cualquier guardado posterior la termina.
import { FieldValue, type QueryDocumentSnapshot, type Transaction } from 'firebase-admin/firestore';
import { commitBatches, splitByBudget, TX_WRITE_LIMIT, type WriteUnit } from './chunkedWrites';
import { writeApiceNotice } from './noticeStore';
import type { ApiceContent, ApiceStatus, Visibility } from '../../shared/domain/apice';
import type { Location, Point, Precision } from '../../shared/domain/location';
import { requireActorInTx } from './access';
import type { Ctx } from './context';
import type { SlotCharge } from './rateLimit';
import { ApiError } from './errors';
import { publishedLocation } from './zone';

/** Lo que guarda cada versión: el contenido de la ficha y su estado. */
export type StoredContent = ApiceContent & { status: ApiceStatus };

/** Qué hace un guardado con la ubicación (RF-9 (001)): el punto exacto solo lo lee el servidor. */
export type LocationChange =
  | { mode: 'keep' }
  | { mode: 'remove' }
  | { mode: 'set'; point: Point; precision: Precision }
  | { mode: 'precision'; precision: Precision };

/** Ubicación nueva de un ápice recién creado. */
export interface NewLocation {
  point: Point;
  precision: Precision;
}

/** Quién guarda: uid y nombre de usuario en el momento del guardado. */
export interface Saver {
  uid: string;
  username: string;
}

/** El ápice tal como lo ve la comprobación de una op, leído dentro de la transacción. */
export interface CurrentApice {
  version: number;
  visibility: Visibility;
  isArchived: boolean;
  authorUid: string;
  content: StoredContent;
  /** Ubicación de pantalla vigente; nunca el punto exacto. */
  location: Location | null;
}

export type SaveVersionResult =
  | { ok: true; version: number }
  | { ok: false; current: { version: number; content: StoredContent } };

export interface SaveVersionInput {
  baseVersion: number;
  content: StoredContent;
  /** Qué pasa con la ubicación; por omisión se conserva. */
  location?: LocationChange;
  saver: Saver;
  kind: 'edit' | 'restore';
  /** Solo con `kind: 'restore'`: la versión que se copia. */
  restoredFromN?: number;
  /** Reglas de la op (cuenta, archivo, permisos); corre dentro de la transacción y puede lanzar `ApiError`. */
  check?: (current: CurrentApice) => void;
  /** Cuenta que debe seguir activa al escribir: se relee dentro de la transacción (RF-5 (001)). */
  requireActiveUid?: string;
  /** Si devuelve `true` con la base vigente, no se crea versión y se responde con la vigente (RF-12 (001)). */
  isNoop?: (current: CurrentApice) => boolean;
  /** Lee el cupo dentro de la transacción (última lectura) y devuelve su cobro; no se llama si hay conflicto o no hay cambios (RF-2 (018), D-T7 (018)). */
  charge?: (tx: Transaction) => Promise<SlotCharge>;
}

/** Ids de documento autogenerados, sin leer el azar fuera del contexto. */
const newId = (ctx: Ctx): string => Buffer.from(ctx.random(15)).toString('base64url');

const EXACT_PATH = (id: string, n: number): string => `apices/${id}/versions/${n}/private/exact`;

const CONTENT_KEYS = ['name', 'description', 'axes', 'needs', 'offers', 'status'] as const;

const pickContent = (data: Record<string, unknown>): StoredContent =>
  Object.fromEntries(CONTENT_KEYS.map((key) => [key, data[key]])) as unknown as StoredContent;

const pointOf = (point: Point): Point => ({ lat: point.lat, lng: point.lng });

/**
 * Crea el ápice privado, no archivado, con su versión 1. `charge` lee el cupo dentro de la transacción y lo cobra con la
 * creación (RF-3 (017), D-T3 (017)).
 */
export async function createApiceDoc(
  ctx: Ctx,
  input: { content: StoredContent; author: Saver; location?: NewLocation; charge?: (tx: Transaction) => Promise<() => void> },
): Promise<{ id: string }> {
  const id = newId(ctx);
  const now = ctx.now();
  const { content, author } = input;
  const location = input.location === undefined ? null : publishedLocation(input.location.point, input.location.precision);
  await ctx.db.runTransaction(async (tx) => {
    const charge = input.charge === undefined ? null : await input.charge(tx);
    charge?.();
    tx.create(ctx.db.doc(`apices/${id}`), {
      ...content,
      visibility: 'private',
      isArchived: false,
      archive: null,
      authorUid: author.uid,
      authorUsername: author.username,
      createdAt: now,
      updatedAt: now,
      lastEditedByUsername: author.username,
      version: 1,
      location,
      hasLocation: location !== null,
      image: null,
      activeReferenceCount: 0,
    });
    tx.create(ctx.db.doc(`apices/${id}/versions/1`), {
      n: 1,
      content,
      location,
      kind: 'create',
      restoredFromN: null,
      savedByUid: author.uid,
      savedByUsername: author.username,
      savedAt: now,
    });
    if (input.location !== undefined) tx.create(ctx.db.doc(EXACT_PATH(id, 1)), pointOf(input.location.point));
  });
  return { id };
}

/**
 * Sin spec (análisis de seguridad del 29-11-2026) · Redacción del historial pendiente, guardada en el ápice
 * (`locationRedaction`). Las versiones con `n < purgeBefore` reciben la purga de quitar la ubicación; las de
 * `purgeBefore <= n < redactBefore`, la redacción a aproximada. Los topes son exclusivos: la versión que los fijó, la vigente
 * en ese momento, nunca entra. Un 0 indica que no hay nada pendiente de ese modo.
 */
export interface LocationRedaction {
  purgeBefore: number;
  redactBefore: number;
}

export const LOCATION_REDACTION_FIELD = 'locationRedaction';

/** Escrituras fijas de un guardado: ápice, punto exacto, versión nueva, aviso y cupo. */
const FIXED_WRITES = 5;

const readRedaction = (data: Record<string, unknown> | undefined): LocationRedaction | null => {
  const raw = data?.[LOCATION_REDACTION_FIELD] as Partial<LocationRedaction> | null | undefined;
  if (raw === null || raw === undefined || typeof raw !== 'object') return null;
  return { purgeBefore: raw.purgeBefore ?? 0, redactBefore: raw.redactBefore ?? 0 };
};

const sameRedaction = (a: LocationRedaction | null, b: LocationRedaction | null): boolean =>
  a !== null && b !== null && a.purgeBefore === b.purgeBefore && a.redactBefore === b.redactBefore;

/**
 * Las escrituras que deja una versión del historial sin lat/lng exactos (RF-2 (016) · 2.2, D-T4 (016)), una unidad por
 * versión. Con `remove`, `docs` son las versiones con ubicación; con `approximate`, las que la mostraban exacta.
 */
function planHistoryRedaction(ctx: Ctx, id: string, docs: QueryDocumentSnapshot[], mode: 'remove' | 'approximate'): WriteUnit[] {
  const units: WriteUnit[] = [];
  for (const doc of docs) {
    const old = doc.get('location') as Location | null;
    if (old === null) continue;
    const exactRef = ctx.db.doc(EXACT_PATH(id, doc.get('n') as number));
    const exact = old.precision === 'exact';
    if (mode === 'remove') {
      // El punto exacto solo se conserva si sigue vigente; la ubicación se purga solo si la mostraba exacta.
      units.push({
        size: exact ? 2 : 1,
        apply: (writer) => {
          writer.delete(exactRef);
          if (exact) writer.update(doc.ref, { location: null, locationPurged: true });
        },
      });
      continue;
    }
    if (!exact) continue;
    const zone = old.zone;
    // Redactar en lugar de borrar: la versión sigue mostrando su zona. Sin zona (versiones anteriores a la spec 021) no hay
    // forma aproximada: se purga, y como una purga futura ya no la encontraría, su punto exacto se borra ahora.
    if (zone !== undefined) {
      units.push({ size: 1, apply: (writer) => writer.update(doc.ref, { location: { lat: zone.lat, lng: zone.lng, precision: 'approximate', zone } }) });
    } else {
      units.push({
        size: 2,
        apply: (writer) => {
          writer.delete(exactRef);
          writer.update(doc.ref, { location: null, locationPurged: true });
        },
      });
    }
  }
  return units;
}

/**
 * Sin spec (análisis de seguridad del 29-11-2026) · Termina la redacción pendiente del historial de `id`, en lotes, y borra la
 * marca si nadie la cambió mientras tanto; si otro guardado la amplió, vuelve a empezar con la nueva. Es idempotente: lo ya
 * redactado deja de aparecer en las consultas o se reescribe igual, así que tras un fallo basta con volver a llamarla.
 */
export async function finishLocationRedaction(ctx: Ctx, id: string): Promise<void> {
  const ref = ctx.db.doc(`apices/${id}`);
  const versions = ref.collection('versions');
  for (let round = 0; round < 5; round += 1) {
    const marker = readRedaction((await ref.get()).data());
    if (marker === null) return;
    // El rango se filtra aquí y no en la consulta: así no hace falta un índice compuesto.
    const inRange = (doc: QueryDocumentSnapshot, from: number, to: number): boolean => {
      const n = doc.get('n') as number;
      return n >= from && n < to;
    };
    const units: WriteUnit[] = [];
    if (marker.purgeBefore > 0) {
      const docs = (await versions.where('location', '!=', null).get()).docs.filter((doc) => inRange(doc, 0, marker.purgeBefore));
      units.push(...planHistoryRedaction(ctx, id, docs, 'remove'));
    }
    if (marker.redactBefore > marker.purgeBefore) {
      const docs = (await versions.where('location.precision', '==', 'exact').get()).docs.filter((doc) =>
        inRange(doc, marker.purgeBefore, marker.redactBefore),
      );
      units.push(...planHistoryRedaction(ctx, id, docs, 'approximate'));
    }
    await commitBatches(ctx.db, splitByBudget(units, 0).batches);
    const cleared = await ctx.db.runTransaction(async (tx) => {
      const fresh = readRedaction((await tx.get(ref)).data());
      if (fresh === null) return true;
      if (!sameRedaction(fresh, marker)) return false;
      tx.update(ref, { [LOCATION_REDACTION_FIELD]: FieldValue.delete() });
      return true;
    });
    if (cleared) return;
  }
}

/**
 * Guarda `content` como la versión siguiente si `baseVersion` sigue siendo la vigente; si no, no escribe y devuelve
 * el contenido vigente (RF-11 (001)). El autor y la fecha de creación nunca se reescriben.
 * Sin spec (análisis de seguridad del 29-11-2026): si al terminar el ápice tiene una redacción pendiente (de este guardado o de
 * uno anterior que falló a mitad), la termina antes de responder, también cuando no hubo cambios o hubo conflicto. Si un lote
 * falla, el error sale, pero la versión ya está guardada: repetir la misma operación (que ya no cambia nada) termina los lotes.
 */
export async function saveVersion(ctx: Ctx, id: string, input: SaveVersionInput): Promise<SaveVersionResult> {
  const { result, pending } = await saveVersionTx(ctx, id, input);
  if (pending) await finishLocationRedaction(ctx, id);
  return result;
}

async function saveVersionTx(ctx: Ctx, id: string, input: SaveVersionInput): Promise<{ result: SaveVersionResult; pending: boolean }> {
  const ref = ctx.db.doc(`apices/${id}`);
  return ctx.db.runTransaction(async (tx): Promise<{ result: SaveVersionResult; pending: boolean }> => {
    const snap = await tx.get(ref);
    // Sin spec (análisis de seguridad del 29-11-2026): la cuenta releída pasa por `checkActor` (suspensión y segundo factor).
    if (input.requireActiveUid !== undefined) await requireActorInTx(ctx, tx, input.requireActiveUid);
    if (!snap.exists) throw new ApiError('invalid-request');
    const data = snap.data() as Record<string, unknown>;
    const current: CurrentApice = {
      version: data['version'] as number,
      visibility: data['visibility'] as Visibility,
      isArchived: data['isArchived'] as boolean,
      authorUid: data['authorUid'] as string,
      content: pickContent(data),
      location: (data['location'] as Location | null | undefined) ?? null,
    };
    input.check?.(current);
    const previous = readRedaction(data);
    if (current.version !== input.baseVersion) {
      return { result: { ok: false, current: { version: current.version, content: current.content } }, pending: previous !== null };
    }
    // Sin cambios no hay versión nueva, pero una redacción pendiente se termina igual (reintento idempotente).
    if (input.isNoop?.(current) === true) return { result: { ok: true, version: current.version }, pending: previous !== null };
    const change = input.location ?? { mode: 'keep' };
    // Lecturas antes de escribir: el punto exacto vigente solo se lee si hay que copiarlo o reinterpretarlo.
    let exact: Point | null = null;
    if (change.mode === 'precision' && current.location === null) throw new ApiError('invalid-request');
    if (current.location !== null && (change.mode === 'keep' || change.mode === 'precision')) {
      const stored = await tx.get(ctx.db.doc(EXACT_PATH(id, current.version)));
      if (!stored.exists) throw new ApiError('invalid-request');
      exact = pointOf(stored.data() as Point);
    }
    // Historial (RF-2 (016) · 2.2, D-T4 (016)). Quitar la ubicación purga los puntos exactos y la ubicación de las versiones que la
    // mostraban exacta; bajarla a aproximada (o fijar una aproximada) las redacta a la forma aproximada de su zona: ninguna conserva lat/lng exactos. Lectura antes
    // de cualquier escritura. Con `keep` no se consulta: sin cambio de ubicación el historial ya cumple la invariante.
    const finalPrecision = change.mode === 'remove' ? null : change.mode === 'set' || change.mode === 'precision' ? change.precision : (current.location?.precision ?? null);
    let history: WriteUnit[] = [];
    if (change.mode === 'remove') {
      history = planHistoryRedaction(ctx, id, (await tx.get(ref.collection('versions').where('location', '!=', null))).docs, 'remove');
    } else if (change.mode !== 'keep' && finalPrecision !== 'exact') {
      history = planHistoryRedaction(ctx, id, (await tx.get(ref.collection('versions').where('location.precision', '==', 'exact'))).docs, 'approximate');
    }
    // Sin spec (análisis de seguridad del 29-11-2026): una transacción admite 500 escrituras y el historial no tiene tope. Las
    // versiones que caben junto a las escrituras fijas se redactan aquí; si sobra alguna, la redacción queda marcada en el ápice
    // hasta la versión nueva (exclusiva) y la terminan los lotes de `finishLocationRedaction`. La marca se suma a la que ya hubiera.
    const split = splitByBudget(history, TX_WRITE_LIMIT - FIXED_WRITES);
    const n = current.version + 1;
    let redaction = previous;
    if (split.batches.length > 0) {
      redaction = {
        purgeBefore: Math.max(previous?.purgeBefore ?? 0, change.mode === 'remove' ? n : 0),
        redactBefore: Math.max(previous?.redactBefore ?? 0, change.mode === 'remove' ? 0 : n),
      };
    }
    let location: Location | null;
    if (change.mode === 'remove') location = null;
    else if (change.mode === 'set') {
      exact = pointOf(change.point);
      location = publishedLocation(exact, change.precision);
    } else if (exact === null) location = null;
    else location = publishedLocation(exact, change.mode === 'precision' ? change.precision : current.location?.precision);
    const applyCharge = input.charge === undefined ? null : await input.charge(tx); // última lectura (D-T7 (018))
    const now = ctx.now();
    applyCharge?.();
    tx.update(ref, {
      ...input.content,
      location,
      hasLocation: location !== null,
      version: n,
      updatedAt: now,
      lastEditedByUsername: input.saver.username,
      ...(redaction !== previous ? { [LOCATION_REDACTION_FIELD]: redaction } : {}),
    });
    // El punto vigente se copia a la versión nueva antes de purgar: la nueva no entra nunca en la redacción.
    if (exact !== null && location !== null) tx.create(ctx.db.doc(EXACT_PATH(id, n)), exact);
    for (const unit of split.inside) unit.apply(tx);
    tx.create(ctx.db.doc(`apices/${id}/versions/${n}`), {
      n,
      content: input.content,
      location,
      kind: input.kind,
      restoredFromN: input.kind === 'restore' ? (input.restoredFromN ?? null) : null,
      savedByUid: input.saver.uid,
      savedByUsername: input.saver.username,
      savedAt: now,
    });
    writeApiceNotice(tx, ctx, {
      type: 'apice-editado',
      apiceId: id,
      apiceName: input.content.name,
      authorUid: current.authorUid,
      actorUid: input.saver.uid,
      actorUsername: input.saver.username,
      at: now,
    });
    return { result: { ok: true, version: n }, pending: redaction !== null };
  });
}
