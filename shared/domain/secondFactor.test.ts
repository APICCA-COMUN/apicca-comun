// Sin spec (decisión del 29-11-2026): reglas puras del segundo factor TOTP de Facilitación.
import { describe, expect, it } from 'vitest';
import { colombiaTime, FACILITATOR_FACTOR, facilitatorFactorOk, groupSecretKey, isEmulatorProject } from './secondFactor';

describe('shared/domain/secondFactor', () => {
  it('RF-3 (001): el factor de Facilitación es TOTP', () => {
    expect(FACILITATOR_FACTOR).toBe('totp');
  });

  it('RF-3 (001): solo los proyectos que empiezan por «demo-» son de emulador', () => {
    expect(isEmulatorProject('demo-apicca')).toBe(true);
    expect(isEmulatorProject('demo-')).toBe(true);
    expect(isEmulatorProject('apicca-com')).toBe(false);
    expect(isEmulatorProject('apicca-demo')).toBe(false);
    expect(isEmulatorProject('')).toBe(false);
  });

  it('RF-3 (001): en producción solo pasa una sesión que entró con TOTP', () => {
    expect(facilitatorFactorOk({ secondFactor: 'totp', audience: 'apicca-com' })).toBe(true);
    expect(facilitatorFactorOk({ secondFactor: null, audience: 'apicca-com' })).toBe(false);
    expect(facilitatorFactorOk({ secondFactor: undefined, audience: 'apicca-com' })).toBe(false);
    expect(facilitatorFactorOk({ secondFactor: 'phone', audience: 'apicca-com' })).toBe(false);
  });

  it('RF-3 (001): en la demo y las pruebas no se exige el factor', () => {
    expect(facilitatorFactorOk({ secondFactor: null, audience: 'demo-apicca' })).toBe(true);
    expect(facilitatorFactorOk({ secondFactor: 'totp', audience: 'demo-apicca' })).toBe(true);
  });

  it('RF-3 (001): la clave se muestra en grupos de cuatro', () => {
    expect(groupSecretKey('ABCDEFGHIJKLMNOPQR')).toBe('ABCD EFGH IJKL MNOP QR');
    expect(groupSecretKey('ABCD EFGH')).toBe('ABCD EFGH');
    expect(groupSecretKey('')).toBe('');
  });

  it('RF-3 (001): el plazo se dice en hora de Colombia', () => {
    expect(colombiaTime('Sun, 29 Nov 2026 20:04:05 GMT')).toBe('15:04');
    expect(colombiaTime('Mon, 30 Nov 2026 03:00:00 GMT')).toBe('22:00');
    expect(colombiaTime('no es una fecha')).toBeNull();
  });
});
