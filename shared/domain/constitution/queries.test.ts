// Consultas declaradas de la constitución (T-2.2 (004), D-T14 (004)).
import { describe, expect, it } from 'vitest';
import { indexForShape } from '../indexes';
import { LIMITS } from '../limits';
import {
  CLOSED_PAGE_SIZE,
  closedAmendmentsQuery,
  commentsQuery,
  constitutionQueryShapes,
  DOCUMENTS_PAGE_SIZE,
  documentsQuery,
  dueAmendmentsQuery,
  objectionsQuery,
  ownArchivedCommentsQuery,
  openAmendmentsQuery,
} from './queries';

describe('constitución · consultas declaradas', () => {
  it('RF-7 (004) · 7.1: las abiertas, completas, de la que cierra antes a la que cierra después', () => {
    expect(openAmendmentsQuery()).toEqual({
      collection: 'amendments',
      conditions: [{ field: 'isOpen', op: '==', value: true }],
      orderBy: { field: 'closesAt', direction: 'asc' },
      limit: LIMITS.openAmendments,
    });
  });

  it('RF-7 (004) · 7.2: las cerradas, de la más reciente a la más antigua, de 20 en 20', () => {
    expect(CLOSED_PAGE_SIZE).toBe(20);
    expect(closedAmendmentsQuery()).toEqual({
      collection: 'amendments',
      conditions: [{ field: 'isOpen', op: '==', value: false }],
      orderBy: { field: 'closedAt', direction: 'desc' },
      limit: 20,
    });
  });

  it('RF-12 (004) · 12.2: las vencidas son las abiertas con cierre en o antes de ahora, sin tope', () => {
    const shape = dueAmendmentsQuery(1_000);
    expect(shape).toEqual({
      collection: 'amendments',
      conditions: [
        { field: 'isOpen', op: '==', value: true },
        { field: 'closesAt', op: '<=', value: 1_000 },
      ],
      orderBy: { field: 'closesAt', direction: 'asc' },
    });
    expect(shape.limit).toBeUndefined();
  });

  it('RF-5 (004) · 5.1: los documentos no archivados, de 20 en 20, del más reciente al más antiguo', () => {
    expect(DOCUMENTS_PAGE_SIZE).toBe(20);
    expect(documentsQuery({ archived: false })).toEqual({
      collection: 'constitutionDocuments',
      conditions: [{ field: 'isArchived', op: '==', value: false }],
      orderBy: { field: 'updatedAt', direction: 'desc' },
      limit: 20,
    });
  });

  it('RF-5 (004) · 5.7: los archivados se piden aparte, con la misma forma', () => {
    expect(documentsQuery({ archived: true }).conditions).toEqual([{ field: 'isArchived', op: '==', value: true }]);
  });

  it('Sin spec (análisis de seguridad del 29-11-2026), RF-9 (004) · 9.2: los comentarios visibles piden archived == false por createdAt; los de Facilitación, todos', () => {
    expect(commentsQuery({ includeArchived: false })).toEqual({
      collection: 'comments',
      conditions: [{ field: 'archived', op: '==', value: false }],
      orderBy: { field: 'createdAt', direction: 'asc' },
    });
    expect(commentsQuery({ includeArchived: true }).conditions).toEqual([]);
  });

  it('Sin spec (análisis de seguridad del 29-11-2026), RF-10 (004) · 10.1: las objeciones se leen con tope, las más recientes primero', () => {
    expect(objectionsQuery()).toEqual({
      collection: 'objections',
      conditions: [],
      orderBy: { field: 'openedAt', direction: 'desc' },
      limit: LIMITS.objectionsRead,
    });
    expect(LIMITS.objectionsRead).toBe(200);
    // Sin condiciones, la ordenan por un solo campo: no pide índice compuesto.
    expect(constitutionQueryShapes().some((shape) => shape.collection === 'objections')).toBe(false);
  });

  it('Sin spec (análisis de seguridad del 29-11-2026), RF-9 (004) · 9.2: quien no modera pide además sus comentarios archivados (authorUid y archived == true, por createdAt) y su índice sale de las formas', () => {
    const shape = ownArchivedCommentsQuery('u1');
    expect(shape).toEqual({
      collection: 'comments',
      conditions: [
        { field: 'authorUid', op: '==', value: 'u1' },
        { field: 'archived', op: '==', value: true },
      ],
      orderBy: { field: 'createdAt', direction: 'asc' },
    });
    const own = constitutionQueryShapes().filter((s) => s.collection === 'comments');
    expect(own).toContainEqual(ownArchivedCommentsQuery('uid'));
    expect(indexForShape(shape).fields).toEqual([
      { fieldPath: 'archived', order: 'ASCENDING' },
      { fieldPath: 'authorUid', order: 'ASCENDING' },
      { fieldPath: 'createdAt', order: 'ASCENDING' },
    ]);
  });
});
