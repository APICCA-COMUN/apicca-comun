// Sin spec (análisis de seguridad del 29-11-2026) · Reparto de escrituras entre la transacción y los lotes, y peor caso de la
// parte acotada de `suspendAccount` calculado desde las constantes de límites.
import { describe, expect, it } from 'vitest';
import { CONSTITUTION_LIMITS } from '../../shared/domain/constitution';
import { splitByBudget, TX_WRITE_LIMIT, type WriteUnit } from './chunkedWrites';
import { AUTHORED_WRITES, STANCE_WRITES } from './withdrawStances';

const unit = (size: number): WriteUnit => ({ size, apply: () => undefined });

describe('chunkedWrites · splitByBudget', () => {
  it('lo que cabe en el presupuesto va dentro; el resto sale en lotes que no parten una unidad', () => {
    const units = [unit(2), unit(2), unit(2), unit(1), unit(2)];
    const { inside, batches } = splitByBudget(units, 5, 4);
    expect(inside.map((u) => u.size)).toEqual([2, 2]);
    expect(batches.map((batch) => batch.map((u) => u.size))).toEqual([[2, 1], [2]]);
    for (const batch of batches) expect(batch.reduce((sum, u) => sum + u.size, 0)).toBeLessThanOrEqual(4);
  });

  it('con presupuesto negativo todo sale en lotes', () => {
    const { inside, batches } = splitByBudget([unit(2), unit(2)], -3, 500);
    expect(inside).toEqual([]);
    expect(batches).toHaveLength(1);
  });
});

describe('suspendAccount · peor caso acotado por constantes', () => {
  it('la cuenta, las posturas y las propuestas propias caben en una transacción con holgura aun con el tope global de propuestas', () => {
    const open = CONSTITUTION_LIMITS.openAmendments;
    const own = CONSTITUTION_LIMITS.openAmendmentsPerAuthor;
    // Quien propone no tiene postura en lo suyo (agreeAmendment y objectAmendment lo rechazan): `own` propuestas con 5 escrituras
    // y el resto con una postura (postura + objeción + evento + contador = 4).
    const worst = 1 + own * AUTHORED_WRITES + (open - own) * STANCE_WRITES;
    expect(worst).toBe(404);
    expect(worst).toBeLessThanOrEqual(TX_WRITE_LIMIT - 50); // 50 de holgura para reservas de subida vigentes
  });
});
