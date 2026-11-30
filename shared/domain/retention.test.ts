// Sin spec (decisión del 29-11-2026): retención de datos personales a 30 días.
import { describe, expect, it } from 'vitest';
import { ENROLLMENT_TTL_DAYS } from './enrollment';
import { INVITATION_DAYS } from './invitations';
import { PERSONAL_DATA_RETENTION_DAYS, personalDataPurgeAt } from './retention';

describe('retención de datos personales', () => {
  it('Sin spec (decisión del 29-11-2026): son 30 días, y la fecha de borrado cuenta desde el instante dado', () => {
    expect(PERSONAL_DATA_RETENTION_DAYS).toBe(30);
    expect(personalDataPurgeAt(new Date('2026-09-05T10:00:00Z')).toISOString()).toBe('2026-10-05T10:00:00.000Z');
    expect(personalDataPurgeAt(new Date('2026-12-15T00:00:00Z')).toISOString()).toBe('2027-01-14T00:00:00.000Z');
  });

  it('Sin spec (decisión del 29-11-2026): la espera de una solicitud y la vigencia de una invitación siguen siendo propias (30 días hoy)', () => {
    expect(ENROLLMENT_TTL_DAYS).toBe(30);
    expect(INVITATION_DAYS).toBe(30);
  });
});
