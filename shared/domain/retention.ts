// Sin spec (decisión del 29-11-2026) · Retención de datos personales: lo que guarda un correo o un nombre (solicitudes de
// inscripción e invitaciones) se borra 30 días después de resolverse, aceptarse, cancelarse o vencer. El borrado lo hace la TTL de
// Firestore (`shared/domain/indexes.ts`); los respaldos diarios lo conservan hasta 30 días más (`docs/operacion.md`).

/** Días que se conservan los datos personales de una solicitud o invitación ya cerrada. */
export const PERSONAL_DATA_RETENTION_DAYS = 30;

const DAY_MS = 24 * 3600 * 1000;

/** La fecha en que se borra lo que se cerró (o venció) en `from`. */
export function personalDataPurgeAt(from: Date): Date {
  return new Date(from.getTime() + PERSONAL_DATA_RETENTION_DAYS * DAY_MS);
}
