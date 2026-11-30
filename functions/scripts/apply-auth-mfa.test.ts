// Sin spec (decisión del 29-11-2026): script que activa TOTP en Identity Platform, sin credenciales ni red.
import { describe, expect, it, vi } from 'vitest';
import { buildPlan, EXPECTED_PROVIDER_CONFIGS, readMfaConfig, runApplyAuthMfa } from './apply-auth-mfa';
import type { HttpClient } from './apply-auth-templates';

const SIGNER_KEY = 'clave-secreta-del-hash';

/** Configuración como la devuelve la API: incluye el hash de contraseñas, que nunca debe imprimirse. */
function config(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: 'projects/apicca-com/config',
    subtype: 'IDENTITY_PLATFORM',
    signIn: { email: { enabled: true, passwordRequired: true }, hashConfig: { algorithm: 'SCRYPT', signerKey: SIGNER_KEY, saltSeparator: 'Bw==' } },
    ...extra,
  };
}

function setup(argv: string[], current: Record<string, unknown> = config(), answer = true) {
  const http: HttpClient & { get: ReturnType<typeof vi.fn>; patch: ReturnType<typeof vi.fn> } = {
    get: vi.fn(async () => current),
    patch: vi.fn(async () => current),
  };
  const confirm = vi.fn(async () => answer);
  const out: string[] = [];
  const run = () => runApplyAuthMfa(argv, { http, confirm, log: (line) => out.push(line) });
  return { http, confirm, out, run };
}

const enabled = { mfa: { state: 'DISABLED', providerConfigs: [{ totpProviderConfig: { adjacentIntervals: 1 }, state: 'ENABLED' }] } };

describe('apply-auth-mfa · plan', () => {
  it('RF-3 (001): escribe solo mfa, con TOTP activo y mfa.state en DISABLED (es el de SMS)', () => {
    const plan = buildPlan('apicca-com');
    expect(plan.getUrl).toBe('https://identitytoolkit.googleapis.com/admin/v2/projects/apicca-com/config');
    expect(plan.url).toBe('https://identitytoolkit.googleapis.com/admin/v2/projects/apicca-com/config?updateMask=mfa');
    expect(plan.body).toEqual({ mfa: { state: 'DISABLED', providerConfigs: [{ state: 'ENABLED', totpProviderConfig: { adjacentIntervals: 1 } }] } });
    expect(plan.body.mfa.providerConfigs).toBe(EXPECTED_PROVIDER_CONFIGS);
  });

  it('RF-3 (001): de la configuración solo extrae subtype y mfa', () => {
    expect(readMfaConfig(config(enabled))).toEqual({ subtype: 'IDENTITY_PLATFORM', mfa: enabled.mfa });
    expect(readMfaConfig({})).toEqual({ subtype: undefined, mfa: {} });
  });
});

describe('apply-auth-mfa · aplicar', () => {
  it('RF-3 (001): sin --project no hace ninguna petición', async () => {
    const t = setup([]);
    expect(await t.run()).not.toBe(0);
    expect(t.http.get).not.toHaveBeenCalled();
    expect(t.out.join('\n')).toContain('--project');
  });

  it('RF-3 (001): se niega a seguir si el proyecto no es de Identity Platform', async () => {
    const t = setup(['--project', 'apicca-com'], config({ subtype: 'FIREBASE_AUTH' }));
    expect(await t.run()).not.toBe(0);
    expect(t.confirm).not.toHaveBeenCalled();
    expect(t.http.patch).not.toHaveBeenCalled();
    expect(t.out.join('\n')).toContain('Identity Platform');
  });

  it('RF-3 (001): muestra el cambio, pide confirmación y aplica el PATCH con updateMask=mfa', async () => {
    const t = setup(['--project', 'apicca-com']);
    expect(await t.run()).toBe(0);
    expect(t.confirm).toHaveBeenCalledTimes(1);
    expect(t.http.patch).toHaveBeenCalledWith(buildPlan('apicca-com').url, buildPlan('apicca-com').body);
  });

  it('RF-3 (001): si no se confirma, no aplica', async () => {
    const t = setup(['--project', 'apicca-com'], config(), false);
    expect(await t.run()).not.toBe(0);
    expect(t.http.patch).not.toHaveBeenCalled();
  });

  it('RF-3 (001): si ya coincide, no pregunta ni escribe', async () => {
    const t = setup(['--project', 'apicca-com'], config(enabled));
    expect(await t.run()).toBe(0);
    expect(t.confirm).not.toHaveBeenCalled();
    expect(t.http.patch).not.toHaveBeenCalled();
  });

  it('RF-3 (001): nunca imprime la configuración completa ni el signerKey', async () => {
    for (const argv of [['--project', 'apicca-com'], ['--project', 'apicca-com', '--check']]) {
      const t = setup(argv);
      await t.run();
      const text = t.out.join('\n');
      expect(text).not.toContain(SIGNER_KEY);
      expect(text).not.toContain('hashConfig');
    }
  });
});

describe('apply-auth-mfa · --check', () => {
  it('RF-3 (001): --check pasa si providerConfigs coincide, sin importar el orden de las claves, y no escribe', async () => {
    const t = setup(['--project', 'apicca-com', '--check'], config(enabled));
    expect(await t.run()).toBe(0);
    expect(t.http.patch).not.toHaveBeenCalled();
    expect(t.confirm).not.toHaveBeenCalled();
  });

  it('RF-3 (001): --check falla si TOTP no está activo o la tolerancia es otra', async () => {
    for (const mfa of [{}, { providerConfigs: [{ state: 'DISABLED', totpProviderConfig: { adjacentIntervals: 1 } }] }, { providerConfigs: [{ state: 'ENABLED', totpProviderConfig: { adjacentIntervals: 5 } }] }]) {
      const t = setup(['--project', 'apicca-com', '--check'], config({ mfa }));
      expect(await t.run()).not.toBe(0);
      expect(t.out.join('\n')).toContain('providerConfigs');
      expect(t.http.patch).not.toHaveBeenCalled();
    }
  });

  it('RF-3 (001): --check también se niega fuera de Identity Platform', async () => {
    const t = setup(['--project', 'apicca-com', '--check'], { ...config(enabled), subtype: undefined });
    expect(await t.run()).not.toBe(0);
  });
});
