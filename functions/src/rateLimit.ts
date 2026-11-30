// RF-4 (001) · Límite de envíos del formulario público (D-T16 (001)): 5 por hora desde un mismo
// origen y 200 al día en total. El origen se guarda como HMAC de la IP, nunca en claro, y cada
// documento lleva `expiresAt` para que la política TTL de Firestore lo retire sola.
// RF-7 (016): también cobra las cuotas diarias por persona. El cupo de subidas y el tope de lecturas anónimas de
// referencias se retiraron con la imagen (RF-27 (021), D-T6 (021)).
// RF-2 (018), D-2 (018), D-T6 (018): cuota diaria de ediciones (`edit`), compartida entre cinco acciones.
// RF-3 (017), D-T3 (017): las cuotas de escritura se cobran dentro de la transacción que escribe.
import { createHmac } from 'node:crypto';
import type { DocumentSnapshot, Transaction } from 'firebase-admin/firestore';
import { FORUM_LIMITS } from '../../shared/domain/forum';
import { logger } from 'firebase-functions/logger';
import type { ErrorCode } from '../../shared/domain/messages';
import type { Ctx } from './context';
import { ApiError } from './errors';

const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;

export const ENROLLMENT_PER_IP_PER_HOUR = 5;
export const ENROLLMENT_PER_DAY = 200;
export const DAILY_KEY = 'enrollment-total';
/** Sin spec (análisis de seguridad del 29-11-2026), A5: mensaje estable del registro cuando se agota el tope diario global; la alerta de Cloud Logging lo filtra por este texto. */
export const ENROLLMENT_CAP_LOG = 'enrollment-daily-cap-reached';
// Sin spec (análisis de seguridad del 29-11-2026), RF-2 (001), RF-8 (016) · 8.1: `inspectInvitation` y `register` no piden sesión;
// solo tienen tope por origen y por hora. Sin tope global: uno global dejaría a cualquiera bloquear el registro de todas las personas.
export const INSPECT_INVITATION_PER_IP_PER_HOUR = 30;
export const REGISTER_PER_IP_PER_HOUR = 10;

interface Rule {
  key: string;
  limit: number;
  windowMs: number;
  /** Sin spec (análisis de seguridad del 29-11-2026), A5: código con el que falla esta regla si se agota (por omisión `rate-limited`). */
  fullCode?: ErrorCode;
  /** Mensaje de `logger.warn` al agotarse; sin datos personales ni origen. */
  fullLog?: string;
}

/** Contexto con el origen de quien llama y la sal del hash; lo arma la callable (o la prueba). */
export function withOrigin<C extends Ctx>(ctx: C, clientIp: string, ipSalt: string): C {
  return { ...ctx, clientIp, ipSalt };
}

/** El contador tras tomar un cupo de `rule`; lanza `rate-limited` si la ventana abierta ya está llena. */
function nextCounter(snap: DocumentSnapshot | undefined, rule: Rule, now: Date): { count: number; windowStart: Date; expiresAt: Date } {
  const start = snap?.exists ? (snap.get('windowStart') as { toDate(): Date }).toDate() : null;
  const open = start !== null && now.getTime() < start.getTime() + rule.windowMs;
  const count = open ? (snap?.get('count') as number) : 0;
  if (count >= rule.limit) {
    if (rule.fullLog !== undefined) logger.warn(rule.fullLog, { limit: rule.limit });
    throw new ApiError(rule.fullCode ?? 'rate-limited');
  }
  const windowStart = open && start !== null ? start : now;
  return { count: count + 1, windowStart, expiresAt: new Date(windowStart.getTime() + rule.windowMs) };
}

/** Toma un cupo de cada regla en una sola transacción; si alguna está agotada, no consume ninguna. */
async function consume(ctx: Ctx, rules: readonly Rule[]): Promise<void> {
  const now = ctx.now();
  await ctx.db.runTransaction(async (tx) => {
    const refs = rules.map((rule) => ctx.db.doc(`rateLimits/${rule.key}`));
    const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));
    const next = rules.map((rule, i) => nextCounter(snaps[i], rule, now));
    refs.forEach((ref, i) => tx.set(ref, next[i] ?? {}));
  });
}

/** Escritura pendiente del contador: se llama después de las demás lecturas de la transacción. */
export type SlotCharge = () => void;

/**
 * Lee el contador de `rule` dentro de `tx` y lanza `rate-limited` si está agotado; devuelve la escritura que descuenta
 * el cupo. Como Firestore exige leer antes de escribir, la op la llama en su fase de lectura y aplica el cobro junto con
 * sus escrituras: si la transacción falla, el contador no cambia (RF-3 (017), D-T3 (017)).
 */
async function takeSlotInTx(ctx: Ctx, tx: Transaction, rule: Rule): Promise<SlotCharge> {
  const ref = ctx.db.doc(`rateLimits/${rule.key}`);
  const next = nextCounter(await tx.get(ref), rule, ctx.now());
  return () => {
    tx.set(ref, next);
  };
}

/** HMAC de la IP de quien llama; nunca se guarda la IP en claro. Lanza si falta la sal. */
export function originOf(ctx: Ctx): string {
  if (ctx.ipSalt === undefined || ctx.ipSalt === '') throw new Error('Falta la sal del hash de IP (secreto de Functions).');
  return createHmac('sha256', ctx.ipSalt).update(ctx.clientIp ?? 'desconocido').digest('hex');
}

export async function consumeEnrollmentSlot(ctx: Ctx): Promise<void> {
  const origin = originOf(ctx);
  await consume(ctx, [
    { key: `enrollment-ip-${origin}`, limit: ENROLLMENT_PER_IP_PER_HOUR, windowMs: HOUR_MS },
    // Sin spec (análisis de seguridad del 29-11-2026), A5: si se agota el total, la persona no tiene la culpa y Facilitación lo ve en el registro.
    { key: DAILY_KEY, limit: ENROLLMENT_PER_DAY, windowMs: DAY_MS, fullCode: 'enrollment-closed-today', fullLog: ENROLLMENT_CAP_LOG },
  ]);
}

/**
 * Sin spec (análisis de seguridad del 29-11-2026), RF-2 (001): cupo por origen de `inspectInvitation` (30 por hora).
 * Se cobra antes de leer nada, en su propia transacción como el de la inscripción: un intento que falla también cuenta,
 * que es lo que frena a quien prueba tokens al azar.
 */
export async function consumeInspectInvitationSlot(ctx: Ctx): Promise<void> {
  await consume(ctx, [{ key: `inspect-invitation-ip-${originOf(ctx)}`, limit: INSPECT_INVITATION_PER_IP_PER_HOUR, windowMs: HOUR_MS }]);
}

/** Sin spec (análisis de seguridad del 29-11-2026), RF-2 (001), RF-8 (016) · 8.1: cupo por origen de `register` (10 por hora); clave aparte de la anterior. */
export async function consumeRegisterSlot(ctx: Ctx): Promise<void> {
  await consume(ctx, [{ key: `register-ip-${originOf(ctx)}`, limit: REGISTER_PER_IP_PER_HOUR, windowMs: HOUR_MS }]);
}

/** RF-3 (009) · 3.3, RNF-5 (009), RF-3 (017): cupo de 10 hilos nuevos por persona en 24 horas (D-T4 (009)), dentro de `tx`. */
export function takeThreadSlot(ctx: Ctx, tx: Transaction, uid: string): Promise<SlotCharge> {
  return takeSlotInTx(ctx, tx, { key: `forum-thread-${uid}`, limit: FORUM_LIMITS.threadsPerDay, windowMs: DAY_MS });
}

/** RF-7 (016) · 7.1, D-5 (016): topes por persona y por día de cada tipo de escritura. */
/** D-T3 (010): `action` cuenta las Acciones Comunes propuestas; sumarse, retirarse y cambiarlas cuentan como `edit`. */
export const DAILY_QUOTAS = { reply: 50, comment: 50, apice: 10, edit: 100, action: 10, amendment: 5, stance: 50 } as const;

const dailyRule = (kind: keyof typeof DAILY_QUOTAS, uid: string): Rule => ({ key: `daily-${kind}-${uid}`, limit: DAILY_QUOTAS[kind], windowMs: DAY_MS });

/** RF-7 (016) · 7.1, D-T8 (016): toma un cupo diario del tipo dado a la persona (ventana de 24 horas), en su propia transacción. */
export async function consumeDailySlot(ctx: Ctx, kind: keyof typeof DAILY_QUOTAS, uid: string): Promise<void> {
  await consume(ctx, [dailyRule(kind, uid)]);
}

/** RF-3 (017), D-T3 (017): el mismo cupo diario, leído dentro de `tx` y cobrado con la escritura de la op. */
export function takeDailySlot(ctx: Ctx, tx: Transaction, kind: keyof typeof DAILY_QUOTAS, uid: string): Promise<SlotCharge> {
  return takeSlotInTx(ctx, tx, dailyRule(kind, uid));
}
