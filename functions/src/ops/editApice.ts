// RF-2 (018), D-T6 (018), D-T7 (018): cobra una unidad del cupo diario de ediciones.
// RF-10 (001), RF-9 (001), RF-1 (016) · Editar el contenido y el estado de un ápice con `baseVersion` (D-T5 (001)): versión nueva, conflicto o sin cambios.
import { canEdit, canSetLocation } from '../../../shared/domain/access';
import { requiresLocationAuthority } from '../../../shared/domain/location';
import { isNoopEdit } from '../../../shared/domain/versions';
import { requireActor, type Actor } from '../access';
import { saveVersion, type CurrentApice, type LocationChange, type SaveVersionResult, type StoredContent } from '../apiceStore';
import type { Ctx } from '../context';
import { ApiError } from '../errors';
import { takeDailySlot } from '../rateLimit';
import { readContent, readId, readInteger, readLocationChange } from './apiceInput';

export type EditResult =
  | { ok: true; version: number }
  | { ok: false; conflict: true; current: { version: number; content: StoredContent } };

export const toEditResult = (result: SaveVersionResult): EditResult =>
  result.ok ? result : { ok: false, conflict: true, current: result.current };

/**
 * Archivado y permisos, dentro de la transacción (RF-10 (001), RF-14 (001)). Fijar una ubicación, volverla exacta o
 * quitarla es solo de la autora o de Facilitación (RF-1 (016), D-T2 (016); quitarla, Sin spec (decisión del 29-11-2026)).
 */
export const checkEditable =
  (actor: Actor, change: LocationChange = { mode: 'keep' }) =>
  (current: CurrentApice): void => {
    if (current.isArchived) throw new ApiError('apice-archived');
    const viewer = { uid: actor.uid, role: actor.role, status: actor.status };
    if (!canEdit(viewer, current)) throw new ApiError('forbidden');
    if (requiresLocationAuthority(current.location?.precision ?? null, change) && !canSetLocation(viewer, current)) {
      throw new ApiError('forbidden');
    }
  };

/** Si el cambio de ubicación no cambia nada con la ubicación vigente (RF-9 (001)). */
export const isLocationNoop = (current: CurrentApice, change: LocationChange): boolean => {
  if (change.mode === 'keep') return true;
  if (change.mode === 'remove') return current.location === null;
  if (change.mode === 'precision') return current.location?.precision === change.precision;
  return false;
};

export async function handleEditApice(ctx: Ctx, payload: Record<string, unknown>, uid: string | null): Promise<EditResult> {
  const actor = await requireActor(ctx, uid);
  const id = readId(payload);
  const baseVersion = readInteger(payload, 'baseVersion');
  const content = readContent(payload['content']);
  // La interfaz manda `location` junto a `content`; se admite también dentro de él.
  const location = readLocationChange(payload['location'] ?? (payload['content'] as Record<string, unknown>)['location']);
  const checkEdit = checkEditable(actor, location);
  const result = await saveVersion(ctx, id, {
    baseVersion,
    content,
    location,
    saver: { uid: actor.uid, username: actor.username },
    kind: 'edit',
    requireActiveUid: actor.uid,
    check: checkEdit,
    charge: (tx) => takeDailySlot(ctx, tx, 'edit', actor.uid),
    isNoop: (current) => isNoopEdit(current.content, content) && isLocationNoop(current, location),
  });
  return toEditResult(result);
}
