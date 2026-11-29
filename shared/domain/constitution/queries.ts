// Consultas de la constitución declaradas como `QueryShape` (D-T14 (004), plan §5.8): de aquí salen las del
// cliente, la del cierre en el servidor y sus índices (`requiredIndexes`). RF-5 (004) · 5.1, RF-7 (004) · 7.1, 7.2.
import type { QueryShape } from '../discovery';
import { LIMITS } from '../limits';

/** Propuestas cerradas por tanda (RF-7 (004) · 7.2). */
export const CLOSED_PAGE_SIZE = 20;
/** Documentos por tanda (RF-5 (004) · 5.1). */
export const DOCUMENTS_PAGE_SIZE = 20;

/** Las abiertas, completas: nunca hay más de `openAmendments` a la vez (D-12 (004)). */
export function openAmendmentsQuery(): QueryShape {
  return {
    collection: 'amendments',
    conditions: [{ field: 'isOpen', op: '==', value: true }],
    orderBy: { field: 'closesAt', direction: 'asc' },
    limit: LIMITS.openAmendments,
  };
}

/** Las cerradas, de la más reciente a la más antigua. */
export function closedAmendmentsQuery(): QueryShape {
  return {
    collection: 'amendments',
    conditions: [{ field: 'isOpen', op: '==', value: false }],
    orderBy: { field: 'closedAt', direction: 'desc' },
    limit: CLOSED_PAGE_SIZE,
  };
}

/**
 * Las vencidas a `now` (milisegundos), sin tope: el servidor las cierra todas (RF-12 (004), D-T5 (004)). Quien
 * ejecuta la consulta convierte `now` al tipo de fecha de `closesAt`.
 */
export function dueAmendmentsQuery(now: number): QueryShape {
  return {
    collection: 'amendments',
    conditions: [
      { field: 'isOpen', op: '==', value: true },
      { field: 'closesAt', op: '<=', value: now },
    ],
    orderBy: { field: 'closesAt', direction: 'asc' },
  };
}

/** Los documentos no archivados o, aparte, los archivados (RF-5 (004) · 5.1, 5.7). */
export function documentsQuery(input: { archived: boolean }): QueryShape {
  return {
    collection: 'constitutionDocuments',
    conditions: [{ field: 'isArchived', op: '==', value: input.archived }],
    orderBy: { field: 'updatedAt', direction: 'desc' },
    limit: DOCUMENTS_PAGE_SIZE,
  };
}

/**
 * Los comentarios de una propuesta, en orden de llegada. Los archivados solo los leen su autora y Facilitación (RF-9 (004) · 9.2):
 * sin moderar se piden los visibles (`archived == false`, índice compuesto con `createdAt`) y, aparte, los propios archivados
 * (`ownArchivedCommentsQuery`); Facilitación los pide todos.
 * Sin spec (análisis de seguridad del 29-11-2026).
 */
export function commentsQuery({ includeArchived }: { includeArchived: boolean }): QueryShape {
  return {
    collection: 'comments',
    conditions: includeArchived ? [] : [{ field: 'archived', op: '==', value: false }],
    orderBy: { field: 'createdAt', direction: 'asc' },
  };
}

/**
 * Los comentarios archivados de su propia autora (RF-9 (004) · 9.2): la regla le deja leerlos, y el cliente de quien no modera los
 * pide aparte, con `authorUid` igual a su `uid`, y los une a los visibles en orden de `createdAt`. Índice compuesto propio.
 * Sin spec (análisis de seguridad del 29-11-2026).
 */
export function ownArchivedCommentsQuery(uid: string): QueryShape {
  return {
    collection: 'comments',
    conditions: [
      { field: 'authorUid', op: '==', value: uid },
      { field: 'archived', op: '==', value: true },
    ],
    orderBy: { field: 'createdAt', direction: 'asc' },
  };
}

/**
 * Las objeciones de una propuesta: las `LIMITS.objectionsRead` más recientes (el cliente las muestra en orden de apertura).
 * Un solo campo de orden y sin condiciones: no pide índice compuesto y no entra en `constitutionQueryShapes`.
 * Sin spec (análisis de seguridad del 29-11-2026), RF-10 (004) · 10.1.
 */
export function objectionsQuery(): QueryShape {
  return {
    collection: 'objections',
    conditions: [],
    orderBy: { field: 'openedAt', direction: 'desc' },
    limit: LIMITS.objectionsRead,
  };
}

/** Todas las formas, para sacar sus índices. */
export function constitutionQueryShapes(): QueryShape[] {
  return [
    openAmendmentsQuery(),
    closedAmendmentsQuery(),
    dueAmendmentsQuery(0),
    documentsQuery({ archived: false }),
    documentsQuery({ archived: true }),
    commentsQuery({ includeArchived: false }),
    ownArchivedCommentsQuery('uid'),
  ];
}
