// Sin spec (decisión del 29-11-2026): la falta del segundo factor de Facilitación viaja como permiso denegado.
import { describe, expect, it } from 'vitest';
import { httpsCodeFor } from './httpsCode';

describe('httpsCodeFor', () => {
  it('RF-3 (001): second-factor-required se traduce a permission-denied, como forbidden', () => {
    expect(httpsCodeFor('second-factor-required')).toBe('permission-denied');
    expect(httpsCodeFor('forbidden')).toBe('permission-denied');
  });
});
