// RF-4 (021) · 4.3, D-T17 (021): los radios de la forma redonda del mapa (sistema «APICCA · Mapa» v2).
import { describe, expect, it } from 'vitest';
import { MAP_CELL } from './identity/tokens';
import { discRadius, focusRadius, markRadius, ringRadius } from './mapShape';

describe('mapShape', () => {
  it('RF-4 (021) · 4.3: con R = 46 el disco mide 36,8 y el anillo de foco 41,3', () => {
    expect(MAP_CELL.radius).toBe(46);
    expect(discRadius(46)).toBeCloseTo(36.8, 6);
    expect(focusRadius(46)).toBeCloseTo(41.3, 6);
    expect(markRadius(46)).toBeCloseTo(34.8, 6);
  });

  it('RF-4 (021) · 4.3: el anillo de zona es √3 R + 0,8 R + máx(3, 0,11 R)', () => {
    expect(ringRadius(46)).toBeCloseTo(Math.sqrt(3) * 46 + 36.8 + 5.06, 6);
    // En teléfono (R = 25,5) 0,11 R = 2,8: manda el mínimo de 3 px.
    expect(ringRadius(25.5)).toBeCloseTo(Math.sqrt(3) * 25.5 + 20.4 + 3, 6);
  });

  it('RF-4 (021) · 4.3: los radios se ordenan marca < disco < foco < anillo, en escritorio y en teléfono', () => {
    for (const R of [MAP_CELL.radius, MAP_CELL.radiusPhone]) {
      expect(markRadius(R)).toBeLessThan(discRadius(R));
      expect(discRadius(R)).toBeLessThan(focusRadius(R));
      expect(focusRadius(R)).toBeLessThan(ringRadius(R));
    }
  });
});
