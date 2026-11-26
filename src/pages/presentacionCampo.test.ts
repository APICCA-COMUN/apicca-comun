// Presentación previa al lanzamiento (25-11-2026): la geometría pura del campo de muestra de la portada, en forma redonda
// (sistema «APICCA · Mapa» v2). Se comprueba que es siempre el mismo, que sus 14 zonas de siete celdas (un anillo por zona,
// un punto por celda vacía) contienen los 20 Ápices sin repetir celda, que los radios son los del sistema, que cada eje
// aparece en varios Ápices y que el Arco de cada eje (y el de muestra) se puede dibujar.
import { describe, expect, it } from 'vitest';
import { AXES } from '../../shared/domain/apice';
import { buildArc } from '../../shared/domain/mapArcs';
import { discRadius, ringRadius } from '../../shared/domain/mapShape';
import { CAMPO_R, apicesConEje, campoPresentacion } from './presentacionCampo';

/** Todas las celdas de las zonas: los puntos (celdas vacías) y los Ápices (celdas ocupadas). */
const celdasDe = (campo: ReturnType<typeof campoPresentacion>) => [...campo.puntos, ...campo.apices];

const cerca = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) < 0.5;

describe('campoPresentacion', () => {
  it('es determinista: dos llamadas dan lo mismo', () => {
    expect(campoPresentacion()).toEqual(campoPresentacion());
  });

  it('tiene 14 zonas con su anillo y siete celdas cada una: un punto por celda vacía', () => {
    const campo = campoPresentacion();
    expect(campo.zonas).toHaveLength(14);
    expect(new Set(campo.zonas.map((zona) => zona.key)).size).toBe(14);
    expect(campo.radioAnillo).toBe(ringRadius(CAMPO_R));
    // Siete celdas por zona; los 20 Ápices ocupan 20 y las otras 78 llevan punto.
    expect(campo.apices).toHaveLength(20);
    expect(campo.puntos).toHaveLength(14 * 7 - 20);
    expect(new Set(campo.puntos.map((punto) => punto.key)).size).toBe(campo.puntos.length);
    for (const zona of campo.zonas) {
      const propias = celdasDe(campo).filter((celda) => celda.orden === zona.orden);
      expect(propias.length, zona.key).toBeLessThanOrEqual(7);
      // Cada celda de la zona está en su centro o a una celda de distancia (√3 R), dentro del anillo con su disco.
      for (const celda of propias) {
        const d = Math.hypot(celda.x - zona.x, celda.y - zona.y);
        expect(d <= Math.sqrt(3) * CAMPO_R + 0.5, `${zona.key}: ${d}`).toBe(true);
        expect(d + campo.radioDisco).toBeLessThan(campo.radioAnillo);
      }
    }
  });

  it('el disco del Ápice y el punto siguen las medidas del sistema', () => {
    const campo = campoPresentacion();
    expect(campo.radioDisco).toBe(discRadius(CAMPO_R));
    expect(campo.radioDisco).toBeCloseTo(0.8 * CAMPO_R, 6);
    expect(campo.radioPunto).toBe(2.4);
    // Ningún disco toca a otro (la celda vecina queda a √3 R y los discos suman 1,6 R).
    const { apices } = campo;
    for (let i = 0; i < apices.length; i += 1) {
      for (let j = i + 1; j < apices.length; j += 1) {
        expect(Math.hypot(apices[i]!.x - apices[j]!.x, apices[i]!.y - apices[j]!.y)).toBeGreaterThan(2 * campo.radioDisco);
      }
    }
  });

  it('tiene 20 Ápices con ids distintos, ejes y Etapa', () => {
    const campo = campoPresentacion();
    expect(campo.apices).toHaveLength(20);
    expect(new Set(campo.apices.map((apice) => apice.id)).size).toBe(20);
    for (const apice of campo.apices) {
      expect(apice.axes.length).toBeGreaterThan(0);
      expect(apice.status).toBeTruthy();
    }
  });

  it('ningún par de Ápices cae en la misma celda', () => {
    const { apices } = campoPresentacion();
    for (let i = 0; i < apices.length; i += 1) {
      for (let j = i + 1; j < apices.length; j += 1) {
        expect(cerca(apices[i]!, apices[j]!), `${apices[i]!.id} y ${apices[j]!.id}`).toBe(false);
      }
    }
  });

  it('ningún punto cae bajo un Ápice ni sobre otro punto, y cada Ápice cae dentro del anillo de su zona', () => {
    const campo = campoPresentacion();
    for (const punto of campo.puntos) {
      expect(
        campo.apices.some((apice) => cerca(apice, punto)),
        punto.key,
      ).toBe(false);
    }
    for (let i = 0; i < campo.puntos.length; i += 1) {
      for (let j = i + 1; j < campo.puntos.length; j += 1) {
        expect(cerca(campo.puntos[i]!, campo.puntos[j]!), `${campo.puntos[i]!.key} y ${campo.puntos[j]!.key}`).toBe(false);
      }
    }
    for (const apice of campo.apices) {
      const zona = campo.zonas[apice.orden]!;
      expect(Math.hypot(apice.x - zona.x, apice.y - zona.y) + campo.radioDisco, apice.id).toBeLessThan(campo.radioAnillo);
    }
  });

  it('cada eje está en al menos 3 Ápices', () => {
    const campo = campoPresentacion();
    for (const eje of AXES) expect(apicesConEje(campo, eje).length, eje).toBeGreaterThanOrEqual(3);
  });

  it('`apicesConEje` devuelve solo Ápices con ese eje, en el orden del campo', () => {
    const campo = campoPresentacion();
    for (const eje of AXES) {
      const con = apicesConEje(campo, eje);
      expect(con.every((apice) => apice.axes.includes(eje))).toBe(true);
      expect(con.map((apice) => apice.id)).toEqual(campo.apices.filter((apice) => apice.axes.includes(eje)).map((apice) => apice.id));
    }
  });

  it('la Acción Común inicial usa ids existentes, sin repetir, y une ejes variados', () => {
    const campo = campoPresentacion();
    const ids = new Set(campo.apices.map((apice) => apice.id));
    expect(campo.arcoInicial.length).toBeGreaterThanOrEqual(3);
    expect(new Set(campo.arcoInicial).size).toBe(campo.arcoInicial.length);
    for (const id of campo.arcoInicial) expect(ids.has(id), id).toBe(true);
    const ejes = new Set(campo.arcoInicial.flatMap((id) => campo.apices.find((apice) => apice.id === id)!.axes));
    expect(ejes.size).toBeGreaterThanOrEqual(4);
  });

  it('el lienzo tiene ancho y alto positivos y contiene todos los anillos, los discos y los puntos', () => {
    const campo = campoPresentacion();
    expect(campo.ancho).toBeGreaterThan(0);
    expect(campo.alto).toBeGreaterThan(0);
    for (const zona of campo.zonas) {
      expect(zona.x - campo.radioAnillo, zona.key).toBeGreaterThanOrEqual(0);
      expect(zona.x + campo.radioAnillo, zona.key).toBeLessThanOrEqual(campo.ancho);
      expect(zona.y - campo.radioAnillo, zona.key).toBeGreaterThanOrEqual(0);
      expect(zona.y + campo.radioAnillo, zona.key).toBeLessThanOrEqual(campo.alto);
    }
    for (const apice of campo.apices) {
      expect(apice.x - campo.radioDisco).toBeGreaterThanOrEqual(0);
      expect(apice.x + campo.radioDisco).toBeLessThanOrEqual(campo.ancho);
      expect(apice.y - campo.radioDisco).toBeGreaterThanOrEqual(0);
      expect(apice.y + campo.radioDisco).toBeLessThanOrEqual(campo.alto);
    }
    for (const punto of campo.puntos) {
      expect(punto.x).toBeGreaterThan(0);
      expect(punto.x).toBeLessThan(campo.ancho);
      expect(punto.y).toBeGreaterThan(0);
      expect(punto.y).toBeLessThan(campo.alto);
    }
  });

  it('`buildArc` da un Arco para cada eje y para la Acción Común inicial', () => {
    const campo = campoPresentacion();
    for (const eje of AXES) {
      const arco = buildArc(apicesConEje(campo, eje), CAMPO_R, { apices: campo.apices });
      expect(arco, eje).not.toBeNull();
      expect(arco!.segments.length, eje).toBeGreaterThan(0);
      expect(arco!.discs, eje).toHaveLength(arco!.stops.length);
    }
    const inicial = campo.arcoInicial.map((id) => campo.apices.find((apice) => apice.id === id)!);
    const arco = buildArc(inicial, CAMPO_R, { apices: campo.apices });
    expect(arco).not.toBeNull();
    expect(arco!.segments.length).toBeGreaterThan(0);
  });
});
