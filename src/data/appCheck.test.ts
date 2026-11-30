// Sin spec (decisión del 29-11-2026): App Check con reCAPTCHA Enterprise, perezoso e idempotente. Contradice RNF-3 (002) y
// D-T16 (001); prepara RF-3 (016) · 3.3, que el servidor todavía no exige.
import type { FirebaseApp } from 'firebase/app';
import { describe, expect, it, vi } from 'vitest';
import { appCheckSiteKey, createAppCheckStarter, ensureAppCheck, type AppCheckDeps, type AppCheckEnv } from './appCheck';

const PROD: AppCheckEnv = { DEV: false, VITE_APPCHECK_SITE_KEY: 'clave-del-sitio', VITE_FIREBASE_PROJECT_ID: 'apicca-com' };
const APP = { name: '[DEFAULT]' } as FirebaseApp;

function starter(env: AppCheckEnv, overrides: Partial<AppCheckDeps> = {}) {
  const deps = {
    env,
    app: vi.fn(() => APP),
    loadRecaptcha: vi.fn(() => Promise.resolve()),
    activate: vi.fn((_app: FirebaseApp, _key: string) => Promise.resolve()),
    report: vi.fn(),
    ...overrides,
  };
  return { deps, ensure: createAppCheckStarter(deps) };
}

describe('appCheckSiteKey', () => {
  it('Sin spec (decisión del 29-11-2026): en producción con clave, la devuelve', () => {
    expect(appCheckSiteKey(PROD)).toBe('clave-del-sitio');
  });

  it('Sin spec (decisión del 29-11-2026): sin clave, o con la clave vacía, no se activa', () => {
    expect(appCheckSiteKey({ ...PROD, VITE_APPCHECK_SITE_KEY: undefined })).toBeNull();
    expect(appCheckSiteKey({ ...PROD, VITE_APPCHECK_SITE_KEY: '  ' })).toBeNull();
  });

  it('Sin spec (decisión del 29-11-2026): con emuladores no se activa, aunque haya clave', () => {
    expect(appCheckSiteKey({ ...PROD, DEV: true, VITE_USE_EMULATORS: 'true' })).toBeNull();
  });

  it('Sin spec (decisión del 29-11-2026): en un proyecto demo- no se activa, ni sin proyecto declarado (demo-apicca)', () => {
    expect(appCheckSiteKey({ ...PROD, VITE_FIREBASE_PROJECT_ID: 'demo-apicca' })).toBeNull();
    expect(appCheckSiteKey({ ...PROD, VITE_FIREBASE_PROJECT_ID: undefined })).toBeNull();
  });
});

describe('createAppCheckStarter', () => {
  it('Sin spec (decisión del 29-11-2026): sin clave no carga reCAPTCHA ni inicia Firebase', async () => {
    const { deps, ensure } = starter({ ...PROD, VITE_APPCHECK_SITE_KEY: undefined });
    await ensure();
    expect(deps.loadRecaptcha).not.toHaveBeenCalled();
    expect(deps.app).not.toHaveBeenCalled();
    expect(deps.activate).not.toHaveBeenCalled();
  });

  it('Sin spec (decisión del 29-11-2026): con emuladores o en demo- no se activa', async () => {
    for (const env of [
      { ...PROD, DEV: true, VITE_USE_EMULATORS: 'true' },
      { ...PROD, VITE_FIREBASE_PROJECT_ID: 'demo-apicca' },
    ]) {
      const { deps, ensure } = starter(env);
      await ensure();
      expect(deps.activate).not.toHaveBeenCalled();
      expect(deps.loadRecaptcha).not.toHaveBeenCalled();
    }
  });

  it('Sin spec (decisión del 29-11-2026): se activa una sola vez, después de cargar reCAPTCHA, con la clave del sitio', async () => {
    const order: string[] = [];
    const { deps, ensure } = starter(PROD, {
      loadRecaptcha: vi.fn(async () => void order.push('recaptcha')),
      activate: vi.fn(async () => void order.push('activar')),
    });
    const first = ensure();
    expect(ensure()).toBe(first);
    await Promise.all([first, ensure(), ensure()]);
    expect(deps.activate).toHaveBeenCalledOnce();
    expect(deps.activate).toHaveBeenCalledWith(APP, 'clave-del-sitio');
    expect(deps.loadRecaptcha).toHaveBeenCalledOnce();
    expect(order).toEqual(['recaptcha', 'activar']);
  });

  it('Sin spec (decisión del 29-11-2026): si reCAPTCHA no carga, lo registra, no rechaza, no activa y no reintenta', async () => {
    const { deps, ensure } = starter(PROD, { loadRecaptcha: vi.fn(() => Promise.reject(new Error('bloqueado'))) });
    await expect(ensure()).resolves.toBeUndefined();
    await expect(ensure()).resolves.toBeUndefined();
    expect(deps.activate).not.toHaveBeenCalled();
    expect(deps.loadRecaptcha).toHaveBeenCalledOnce();
    expect(deps.report).toHaveBeenCalledOnce();
  });

  it('Sin spec (decisión del 29-11-2026): si initializeAppCheck falla, lo registra y no rechaza', async () => {
    const { deps, ensure } = starter(PROD, { activate: vi.fn(() => Promise.reject(new Error('ya iniciado'))) });
    await expect(ensure()).resolves.toBeUndefined();
    expect(deps.report).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ message: 'ya iniciado' }));
  });
});

describe('ensureAppCheck', () => {
  it('Sin spec (decisión del 29-11-2026): en las pruebas (sin clave ni proyecto real) no hace nada', async () => {
    await expect(ensureAppCheck()).resolves.toBeUndefined();
  });
});
