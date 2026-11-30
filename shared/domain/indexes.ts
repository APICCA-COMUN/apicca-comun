// Índices compuestos de Firestore derivados de `listQueryShape` (RF-21 (001), D-T17 (001)).
// El archivo `firestore.indexes.json` se genera con `npm run gen-indexes`; nunca se edita a mano.
import { APICE_STATUSES, AXES } from './apice';
import { commonActionQueryShapes } from './commonActions/queries';
import { constitutionQueryShapes } from './constitution/queries';
import { forumQueryShapes } from './forum/queries';
import { listQueryShape, type ListAudience, type QueryShape } from './discovery';

export interface IndexField {
  fieldPath: string;
  order?: 'ASCENDING' | 'DESCENDING';
  arrayConfig?: 'CONTAINS';
}

export interface IndexDef {
  collectionGroup: string;
  queryScope: 'COLLECTION';
  fields: IndexField[];
}

/** Un índice de campo único dentro de una excepción (`fieldOverrides`). */
export interface FieldOverrideIndex {
  order?: 'ASCENDING' | 'DESCENDING';
  arrayConfig?: 'CONTAINS';
  queryScope: 'COLLECTION' | 'COLLECTION_GROUP';
}

export interface FieldOverride {
  collectionGroup: string;
  fieldPath: string;
  ttl?: true;
  indexes: FieldOverrideIndex[];
}

export interface IndexFile {
  indexes: IndexDef[];
  fieldOverrides: FieldOverride[];
}

/** Colecciones cuyos documentos caducan solos por `expiresAt` (RNF-7 (001), plan §4.4). */
// Sin spec (análisis de seguridad del 29-11-2026): `proposals` y `generationDays` salen de la lista; la generación de imágenes se
// retiró (RF-27 (021)) y ya nadie las escribe.
export const TTL_COLLECTIONS = [
  'rateLimits',
  'enrollmentRequests', // RF-8 (016) · 8.3, D-T12 (016)
  'uploadReservations', // RF-7 (016) · 7.3, D-T9 (016)
  'invitations', // Sin spec (decisión del 29-11-2026): se borran 30 días después de aceptarse, cancelarse o vencer (por `purgeAt`)
] as const;

/**
 * Campo de caducidad de cada colección TTL; por omisión, `expiresAt`. Las invitaciones usan `purgeAt` porque su `expiresAt` dice
 * cuándo «vence» la invitación, no cuándo se borra (Sin spec, decisión del 29-11-2026).
 */
export const TTL_FIELDS: Readonly<Partial<Record<(typeof TTL_COLLECTIONS)[number], string>>> = { invitations: 'purgeAt' };

/** Política TTL de Firestore sin índices de campo único: nadie consulta por el campo de caducidad. */
export const ttlOverrides = (): FieldOverride[] =>
  TTL_COLLECTIONS.map((collectionGroup) => ({ collectionGroup, fieldPath: TTL_FIELDS[collectionGroup] ?? 'expiresAt', ttl: true, indexes: [] }));

/**
 * Excepciones de índice de campo único con alcance de grupo de colecciones. Firestore indexa por omisión solo con alcance
 * `COLLECTION`; una consulta `collectionGroup(...)` por un campo pide habilitar `COLLECTION_GROUP`. Como una excepción reemplaza los
 * índices por omisión del campo, se repiten los de alcance `COLLECTION`.
 * Sin spec (análisis de seguridad del 29-11-2026): `participants.uid`, para hallar las participaciones de una cuenta al
 * suspenderla o reactivarla (`functions/src/commonActionSuspension.ts`).
 */
export const GROUP_FIELD_INDEXES: readonly { collectionGroup: string; fieldPath: string }[] = [{ collectionGroup: 'participants', fieldPath: 'uid' }];

export const groupFieldOverrides = (): FieldOverride[] =>
  GROUP_FIELD_INDEXES.map(({ collectionGroup, fieldPath }) => ({
    collectionGroup,
    fieldPath,
    indexes: [
      { order: 'ASCENDING', queryScope: 'COLLECTION' },
      { order: 'DESCENDING', queryScope: 'COLLECTION' },
      { arrayConfig: 'CONTAINS', queryScope: 'COLLECTION' },
      { order: 'ASCENDING', queryScope: 'COLLECTION_GROUP' },
    ],
  }));

const AUDIENCES: readonly ListAudience[] = ['visitor', 'member', 'archived-own', 'archived-all', 'mine'];

/**
 * Igualdades (en orden alfabético), luego el arreglo, los rangos sobre otro campo y por último el orden de la
 * consulta. La colección sale de la forma (D-T14 (004)).
 */
export function indexForShape(shape: QueryShape): IndexDef {
  const equalities = shape.conditions
    .filter((condition) => condition.op === '==')
    .map((condition) => condition.field)
    .sort();
  const arrays = shape.conditions.filter((condition) => condition.op === 'array-contains-any' || condition.op === 'array-contains');
  const ranges = [
    ...new Set(
      shape.conditions
        .filter((condition) => condition.op === '<=' && condition.field !== shape.orderBy.field)
        .map((condition) => condition.field),
    ),
  ];
  return {
    collectionGroup: shape.collection,
    queryScope: 'COLLECTION',
    fields: [
      ...equalities.map((fieldPath): IndexField => ({ fieldPath, order: 'ASCENDING' })),
      ...arrays.map((condition): IndexField => ({ fieldPath: condition.field, arrayConfig: 'CONTAINS' })),
      ...ranges.map((fieldPath): IndexField => ({ fieldPath, order: 'ASCENDING' })),
      { fieldPath: shape.orderBy.field, order: shape.orderBy.direction === 'desc' ? 'DESCENDING' : 'ASCENDING' },
    ],
  };
}

const keyOf = (index: IndexDef): string => JSON.stringify(index);

/** Todos los índices distintos que piden la lista, el mapa y la constitución, en orden estable. */
export function requiredIndexes(): IndexDef[] {
  const found = new Map<string, IndexDef>();
  const axisChoices = [[], [AXES[0]], [...AXES]];
  for (const audience of AUDIENCES) {
    for (const axes of axisChoices) {
      for (const status of [null, ...APICE_STATUSES]) {
        for (const map of [false, true]) {
          const shape = listQueryShape({ audience, filters: { axes, status }, uid: 'uid', map });
          const index = indexForShape(shape);
          found.set(keyOf(index), index);
        }
      }
    }
  }
  // Las consultas de la constitución (D-T14 (004)).
  for (const shape of constitutionQueryShapes()) {
    const index = indexForShape(shape);
    found.set(keyOf(index), index);
  }
  // Las consultas del foro (RF-1 (009), RF-2 (009)).
  for (const shape of forumQueryShapes()) {
    const index = indexForShape(shape);
    found.set(keyOf(index), index);
  }
  // Las Acciones Comunes: la lista y «Lo mío» (D-T5 (010)).
  for (const shape of commonActionQueryShapes()) {
    const index = indexForShape(shape);
    found.set(keyOf(index), index);
  }
  return [...found.values()].sort((a, b) => keyOf(a).localeCompare(keyOf(b)));
}

/** Los índices requeridos que el archivo no declara. */
export function missingIndexes(file: IndexFile, required: readonly IndexDef[]): IndexDef[] {
  const declared = new Set(file.indexes.map(keyOf));
  return required.filter((index) => !declared.has(keyOf(index)));
}

export function serializeIndexes(indexes: readonly IndexDef[]): string {
  const file: IndexFile = { indexes: [...indexes], fieldOverrides: [...ttlOverrides(), ...groupFieldOverrides()] };
  return `${JSON.stringify(file, null, 2)}\n`;
}
