// Sin spec (decisión del 29-11-2026): la callable `api` asegura App Check antes de cada llamada (`ensureAppCheck`).
import { describe, expect, it, vi } from 'vitest';
import { createOpClient, type Callable } from './api';

const order = vi.hoisted(() => [] as string[]);

vi.mock('./appCheck', () => ({ ensureAppCheck: vi.fn(async () => void order.push('appCheck')) }));
vi.mock('./firebase', () => ({ firebase: () => ({ functions: {} }) }));
vi.mock('firebase/functions', () => ({
  httpsCallable: vi.fn(() => async () => {
    order.push('callable');
    return { data: { received: true } };
  }),
}));

describe('api y App Check', () => {
  it('Sin spec (decisión del 29-11-2026): `api` llama a ensureAppCheck antes de la callable, en cada llamada', async () => {
    const { api } = await import('./api');
    const { ensureAppCheck } = await import('./appCheck');
    order.length = 0;
    await api.call('requestEnrollment', { email: 'a@ejemplo.org', name: 'A', message: '', accepted: true, website: '' });
    await api.call('markNoticesSeen', {});
    expect(order).toEqual(['appCheck', 'callable', 'appCheck', 'callable']);
    expect(ensureAppCheck).toHaveBeenCalledTimes(2);
  });

  it('Sin spec (decisión del 29-11-2026): `createOpClient` espera a `before` antes de pedir la callable', async () => {
    const steps: string[] = [];
    let release!: () => void;
    const before = () => new Promise<void>((done) => (release = done)).then(() => void steps.push('before'));
    const callable = vi.fn<Callable>(async () => {
      steps.push('callable');
      return { data: {} };
    });
    const client = createOpClient<{ ping: { in: Record<string, never>; out: unknown } }>(() => callable, before);
    const pending = client.call('ping', {});
    await Promise.resolve();
    expect(callable).not.toHaveBeenCalled();
    release();
    await pending;
    expect(steps).toEqual(['before', 'callable']);
  });
});
