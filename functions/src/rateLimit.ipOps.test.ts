// Sin spec (análisis de seguridad del 29-11-2026), RF-2 (001), RF-8 (016) · 8.1: cupos por origen de `inspectInvitation` (30 por hora)
// y `register` (10 por hora), sin tope global. Prueba de unidad con un Firestore en memoria: no usa emulador.
import { describe, expect, it } from 'vitest';
import type { Ctx } from './context';
import { ApiError } from './errors';
import {
  INSPECT_INVITATION_PER_IP_PER_HOUR,
  REGISTER_PER_IP_PER_HOUR,
  consumeInspectInvitationSlot,
  consumeRegisterSlot,
  withOrigin,
} from './rateLimit';

/** Lo mínimo de Firestore que usa `consume`: `doc(path)` y `runTransaction` con `get` y `set`. */
function memoryCtx(initial: Date): { ctx: Ctx; store: Map<string, Record<string, unknown>>; setNow(d: Date): void } {
  const store = new Map<string, Record<string, unknown>>();
  let now = initial;
  const snapOf = (path: string) => {
    const data = store.get(path);
    // Firestore devuelve las fechas como Timestamp, con `toDate()`.
    const get = (field: string) => {
      const value = data?.[field];
      return value instanceof Date ? { toDate: () => value } : value;
    };
    return { exists: data !== undefined, get };
  };
  const db = {
    doc: (path: string) => ({ path }),
    runTransaction: async (fn: (tx: unknown) => Promise<void>) => {
      const writes: [string, Record<string, unknown>][] = [];
      await fn({
        get: async (ref: { path: string }) => snapOf(ref.path),
        set: (ref: { path: string }, data: Record<string, unknown>) => writes.push([ref.path, data]),
      });
      writes.forEach(([path, data]) => store.set(path, data));
    },
  };
  const ctx = { db, now: () => new Date(now.getTime()) } as unknown as Ctx;
  return { ctx, store, setNow: (d) => (now = d) };
}

async function codeOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiError) return error.code;
    throw error;
  }
  return undefined;
}

const START = new Date('2026-09-01T15:00:00Z');

describe('rateLimit · inspectInvitation y register por origen', () => {
  it('inspectInvitation: 30 por hora desde un origen pasan y la 31 falla con rate-limited', async () => {
    const { ctx } = memoryCtx(START);
    const from = withOrigin(ctx, '203.0.113.7', 'sal');
    for (let i = 0; i < INSPECT_INVITATION_PER_IP_PER_HOUR; i += 1) await consumeInspectInvitationSlot(from);
    expect(INSPECT_INVITATION_PER_IP_PER_HOUR).toBe(30);
    expect(await codeOf(consumeInspectInvitationSlot(from))).toBe('rate-limited');
  });

  it('register: 10 por hora desde un origen pasan y la 11 falla con rate-limited', async () => {
    const { ctx } = memoryCtx(START);
    const from = withOrigin(ctx, '203.0.113.7', 'sal');
    for (let i = 0; i < REGISTER_PER_IP_PER_HOUR; i += 1) await consumeRegisterSlot(from);
    expect(REGISTER_PER_IP_PER_HOUR).toBe(10);
    expect(await codeOf(consumeRegisterSlot(from))).toBe('rate-limited');
  });

  it('las dos reglas tienen claves distintas: agotar una no toca la otra', async () => {
    const { ctx } = memoryCtx(START);
    const from = withOrigin(ctx, '203.0.113.7', 'sal');
    for (let i = 0; i < REGISTER_PER_IP_PER_HOUR; i += 1) await consumeRegisterSlot(from);
    expect(await codeOf(consumeRegisterSlot(from))).toBe('rate-limited');
    expect(await codeOf(consumeInspectInvitationSlot(from))).toBeUndefined();
  });

  it('otro origen tiene su propio tope y no hay tope global', async () => {
    const { ctx, store } = memoryCtx(START);
    for (let i = 0; i < REGISTER_PER_IP_PER_HOUR; i += 1) await consumeRegisterSlot(withOrigin(ctx, '203.0.113.7', 'sal'));
    expect(await codeOf(consumeRegisterSlot(withOrigin(ctx, '203.0.113.7', 'sal')))).toBe('rate-limited');
    expect(await codeOf(consumeRegisterSlot(withOrigin(ctx, '203.0.113.8', 'sal')))).toBeUndefined();
    // Un solo documento por origen y regla: ningún contador compartido.
    expect([...store.keys()].every((key) => /^rateLimits\/register-ip-[0-9a-f]{64}$/.test(key))).toBe(true);
    expect(store.size).toBe(2);
  });

  it('la clave no contiene la IP en claro, el documento lleva su vencimiento y el intento rechazado no cobra', async () => {
    const { ctx, store } = memoryCtx(START);
    const from = withOrigin(ctx, '203.0.113.7', 'sal');
    for (let i = 0; i < REGISTER_PER_IP_PER_HOUR; i += 1) await consumeRegisterSlot(from);
    await codeOf(consumeRegisterSlot(from));
    const [[key, doc]] = [...store.entries()] as [[string, Record<string, unknown>]];
    expect(key).not.toContain('203.0.113.7');
    expect(doc['count']).toBe(REGISTER_PER_IP_PER_HOUR);
    expect((doc['expiresAt'] as Date).getTime()).toBe(START.getTime() + 3600 * 1000);
  });

  it('pasada la hora la ventana se reinicia', async () => {
    const { ctx, setNow } = memoryCtx(START);
    const from = withOrigin(ctx, '203.0.113.7', 'sal');
    for (let i = 0; i < INSPECT_INVITATION_PER_IP_PER_HOUR; i += 1) await consumeInspectInvitationSlot(from);
    setNow(new Date(START.getTime() + 3600 * 1000));
    expect(await codeOf(consumeInspectInvitationSlot(from))).toBeUndefined();
  });

  it('sin sal de hash falla en lugar de cobrar a un origen común', async () => {
    const { ctx } = memoryCtx(START);
    await expect(consumeRegisterSlot(ctx)).rejects.toThrow(/sal/);
  });
});
