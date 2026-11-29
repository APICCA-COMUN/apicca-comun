// T-3.1 a T-3.3 (004) · Reglas de la constitución común: estado, secciones, registro, documentos y propuestas.
// Lectura según plan §5.9 (004); ninguna escritura de cliente (RNF-3 (004), D-T15 (004)).
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LIMITS } from '../../shared/domain/limits';
import { createTestEnvironment } from './setup';

let env: RulesTestEnvironment;
type Firestore = ReturnType<ReturnType<RulesTestEnvironment['unauthenticatedContext']>['firestore']>;

const account = (role: string, status: string) => ({
  email: 'x@ejemplo.org',
  name: 'N',
  username: 'x',
  role,
  status,
});

const visitor = (): Firestore => env.unauthenticatedContext().firestore();
const active = (): Firestore => env.authenticatedContext('ana').firestore();
const other = (): Firestore => env.authenticatedContext('beto').firestore();
const suspended = (): Firestore => env.authenticatedContext('susi').firestore();
const facilitator = (): Firestore => env.authenticatedContext('fabi').firestore();
const suspendedFacilitator = (): Firestore => env.authenticatedContext('fede').firestore();

const SEEDED = {
  'constitution/state': { isOpen: true, order: ['s1', 's2'], logSeq: 1 },
  'constitutionSections/s1': { title: 'Uno', text: 'T', isRetired: false },
  'constitutionSections/s2': { title: 'Dos', text: 'T', isRetired: true },
  'constitutionSections/s1/private/meta': { version: 1, proposedByUid: 'ana', proposedByUsername: 'ana' },
  'constitutionSections/s1/versions/1': { title: 'Uno', text: 'T', kind: 'initial' },
  'constitutionLog/1': { seq: 1, kind: 'opened', byUid: 'fabi', byUsername: 'fabi' },
  'constitutionDocuments/d1': { title: 'Doc', text: 'T', isArchived: false, version: 1 },
  'constitutionDocuments/d2': { title: 'Viejo', text: 'T', isArchived: true, version: 1 },
  'constitutionDocuments/d1/versions/1': { title: 'Doc', text: 'T', version: 1 },
  'constitutionDocuments/d2/versions/1': { title: 'Viejo', text: 'T', version: 1 },
  'amendments/a1': { kind: 'change', sectionId: 's1', isOpen: true, authorUid: 'ana' },
  'amendments/a1/revisions/1': { title: 'Uno', text: 'T' },
  'amendments/a1/comments/c1': { text: 'Hola', authorUid: 'ana', archived: false, createdAt: 1 },
  'amendments/a1/comments/c1/versions/1': { text: 'Hol' },
  'amendments/a1/comments/c2': { text: 'Dato personal', authorUid: 'ana', archived: true, createdAt: 2 },
  'amendments/a1/comments/c2/versions/1': { text: 'Dato personal' },
  'amendments/a1/comments/c3': { text: 'Otro dato', authorUid: 'beto', archived: true, createdAt: 3 },
  'amendments/a1/comments/c3/versions/1': { text: 'Otro dato' },
  'amendments/a1/stances/ana': { agreement: 'active' },
  'amendments/a1/objections/o1': { uid: 'fabi', status: 'open' },
  'amendments/a1/events/1': { kind: 'opened' },
  'amendmentSlots/s:s1': { amendmentId: 'a1' },
} as const;

// Los comentarios archivados (y sus versiones) tienen su propia regla: solo su autora y Facilitación activa.
const ARCHIVED_COMMENT_PATHS = Object.keys(SEEDED).filter((path) => /^amendments\/a1\/comments\/c[23]/.test(path));
const AMENDMENT_PATHS = Object.keys(SEEDED).filter((path) => path.startsWith('amendments/') && !ARCHIVED_COMMENT_PATHS.includes(path));

beforeAll(async () => {
  env = await createTestEnvironment();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'accounts/fabi'), account('facilitator', 'active'));
    await setDoc(doc(db, 'accounts/fede'), account('facilitator', 'suspended'));
    await setDoc(doc(db, 'accounts/ana'), account('member', 'active'));
    await setDoc(doc(db, 'accounts/beto'), account('member', 'active'));
    await setDoc(doc(db, 'accounts/susi'), account('member', 'suspended'));
    for (const [path, data] of Object.entries(SEEDED)) await setDoc(doc(db, path), data);
  });
});

afterAll(async () => {
  await env.cleanup();
});

async function canRead(db: Firestore, path: string, can: boolean): Promise<void> {
  if (can) await assertSucceeds(getDoc(doc(db, path)));
  else await assertFails(getDoc(doc(db, path)));
}

describe('firestore.rules · estado y secciones (004)', () => {
  it('RF-1 (004) · 1.2: cualquiera lee el estado de la constitución, también un visitante', async () => {
    for (const db of [visitor(), suspended(), active(), facilitator()]) await canRead(db, 'constitution/state', true);
  });

  it('RF-2 (004) · 2.3: el visitante lee las secciones vigentes y no las retiradas; la cuenta activa, todas', async () => {
    await canRead(visitor(), 'constitutionSections/s1', true);
    await canRead(visitor(), 'constitutionSections/s2', false);
    await assertSucceeds(getDocs(query(collection(visitor(), 'constitutionSections'), where('isRetired', '==', false))));
    await assertFails(getDocs(collection(visitor(), 'constitutionSections')));
    await canRead(active(), 'constitutionSections/s2', true);
    await canRead(facilitator(), 'constitutionSections/s2', true);
  });

  it('RF-2 (004) · 2.4: la autoría (private) y las versiones solo las leen cuentas activas', async () => {
    for (const path of ['constitutionSections/s1/private/meta', 'constitutionSections/s1/versions/1']) {
      await canRead(visitor(), path, false);
      await canRead(suspended(), path, false);
      await canRead(suspendedFacilitator(), path, false);
      await canRead(active(), path, true);
      await canRead(facilitator(), path, true);
    }
  });
});

describe('firestore.rules · registro y documentos (004)', () => {
  it('RF-3 (004) · 3.1: el registro de cambios lo leen solo cuentas activas', async () => {
    await canRead(visitor(), 'constitutionLog/1', false);
    await canRead(suspended(), 'constitutionLog/1', false);
    await canRead(active(), 'constitutionLog/1', true);
  });

  it('RF-5 (004) · 5.2: el visitante lee documentos no archivados; los archivados, solo un facilitador activo', async () => {
    await canRead(visitor(), 'constitutionDocuments/d1', true);
    await assertSucceeds(getDocs(query(collection(visitor(), 'constitutionDocuments'), where('isArchived', '==', false))));
    for (const db of [visitor(), suspended(), active(), suspendedFacilitator()]) {
      await canRead(db, 'constitutionDocuments/d2', false);
    }
    await canRead(facilitator(), 'constitutionDocuments/d2', true);
    await assertSucceeds(getDocs(query(collection(facilitator(), 'constitutionDocuments'), where('isArchived', '==', true))));
    await assertFails(getDocs(query(collection(active(), 'constitutionDocuments'), where('isArchived', '==', true))));
  });

  it('RF-5 (004) · 5.4: el historial de un documento lo leen solo cuentas activas', async () => {
    await canRead(visitor(), 'constitutionDocuments/d1/versions/1', false);
    await canRead(suspended(), 'constitutionDocuments/d1/versions/1', false);
    await canRead(active(), 'constitutionDocuments/d1/versions/1', true);
  });

  it('Sin spec (análisis de seguridad del 29-11-2026), RF-5 (004) · 5.2: las versiones de un documento archivado solo las lee un facilitador activo', async () => {
    for (const db of [visitor(), suspended(), active(), suspendedFacilitator()]) {
      await canRead(db, 'constitutionDocuments/d2/versions/1', false);
      await assertFails(getDocs(collection(db, 'constitutionDocuments/d2/versions')));
    }
    await canRead(facilitator(), 'constitutionDocuments/d2/versions/1', true);
    await assertSucceeds(getDocs(query(collection(facilitator(), 'constitutionDocuments/d2/versions'), orderBy('version', 'desc'))));
  });

  it('Sin spec (análisis de seguridad del 29-11-2026), RF-5 (004) · 5.4: las versiones de un documento no archivado siguen para toda cuenta activa', async () => {
    await assertSucceeds(getDocs(query(collection(active(), 'constitutionDocuments/d1/versions'), orderBy('version', 'desc'))));
    await assertSucceeds(getDocs(query(collection(facilitator(), 'constitutionDocuments/d1/versions'), orderBy('version', 'desc'))));
  });
});

describe('firestore.rules · propuestas (004)', () => {
  it('RF-9 (004) · 9.4: la propuesta y toda su deliberación las leen solo cuentas activas', async () => {
    for (const path of AMENDMENT_PATHS) {
      await canRead(visitor(), path, false);
      await canRead(suspended(), path, false);
      await canRead(suspendedFacilitator(), path, false);
      await canRead(active(), path, true);
      await canRead(facilitator(), path, true);
    }
  });

  it('Sin spec (análisis de seguridad del 29-11-2026), RF-9 (004) · 9.2: un comentario archivado y sus versiones solo los leen su autora y un facilitador activo', async () => {
    for (const path of ARCHIVED_COMMENT_PATHS) {
      await canRead(visitor(), path, false);
      await canRead(suspended(), path, false);
      await canRead(suspendedFacilitator(), path, false);
      await canRead(facilitator(), path, true);
    }
    for (const path of ['amendments/a1/comments/c2', 'amendments/a1/comments/c2/versions/1']) {
      await canRead(active(), path, true); // ana es la autora de c2
      await canRead(other(), path, false);
    }
    for (const path of ['amendments/a1/comments/c3', 'amendments/a1/comments/c3/versions/1']) {
      await canRead(active(), path, false); // ana no es la autora de c3
    }
  });

  it('Sin spec (análisis de seguridad del 29-11-2026), RF-9 (004) · 9.2: la consulta del cliente (archived == false, por createdAt) la permite una cuenta activa y la sin filtro no', async () => {
    const comments = (db: Firestore) => collection(db, 'amendments/a1/comments');
    const visible = (db: Firestore) => getDocs(query(comments(db), where('archived', '==', false), orderBy('createdAt', 'asc')));
    await assertSucceeds(visible(active()));
    await assertSucceeds(visible(other()));
    await assertSucceeds(visible(facilitator()));
    await assertFails(visible(visitor()));
    await assertFails(visible(suspended()));
    // Sin filtro, una cuenta activa corriente pediría los archivados de otras personas: la consulta entera falla.
    await assertFails(getDocs(query(comments(active()), orderBy('createdAt', 'asc'))));
    await assertFails(getDocs(query(comments(active()), where('archived', '==', true))));
    // Facilitación pide todos, también los archivados.
    await assertSucceeds(getDocs(query(comments(facilitator()), orderBy('createdAt', 'asc'))));
    // La autora puede pedir solo los suyos archivados.
    await assertSucceeds(getDocs(query(comments(active()), where('authorUid', '==', 'ana'), where('archived', '==', true))));
  });

  it('Sin spec (análisis de seguridad del 29-11-2026), RF-9 (004) · 9.2: la autora consulta sus comentarios archivados (authorUid == uid, archived == true, por createdAt) y otra cuenta no puede consultar con el uid ajeno', async () => {
    const own = (db: Firestore, uid: string) =>
      getDocs(query(collection(db, 'amendments/a1/comments'), where('authorUid', '==', uid), where('archived', '==', true), orderBy('createdAt', 'asc')));
    const found = await assertSucceeds(own(active(), 'ana'));
    expect(found.docs.map((d) => d.id)).toEqual(['c2']);
    // beto pide los de ana (c2 es de ana y está archivado): la regla no se lo permite y la consulta entera falla.
    await assertFails(own(other(), 'ana'));
    await assertFails(own(active(), 'beto'));
    // Cada cuenta puede pedir los suyos.
    await assertSucceeds(own(other(), 'beto'));
    await assertFails(own(visitor(), 'ana'));
    await assertFails(own(suspended(), 'susi'));
  });

  it('Sin spec (análisis de seguridad del 29-11-2026), RF-10 (004) · 10.1: la consulta acotada de objeciones (openedAt descendente, con tope) la permite una cuenta activa y no un visitante', async () => {
    const objections = (db: Firestore) => getDocs(query(collection(db, 'amendments/a1/objections'), orderBy('openedAt', 'desc'), limit(LIMITS.objectionsRead)));
    await assertSucceeds(objections(active()));
    await assertSucceeds(objections(facilitator()));
    await assertFails(objections(visitor()));
    await assertFails(objections(suspended()));
  });

  it('RF-6 (004) · 6.5: las cerraduras de propuesta no las lee nadie desde el cliente', async () => {
    for (const db of [visitor(), suspended(), active(), facilitator()]) await canRead(db, 'amendmentSlots/s:s1', false);
  });
});

describe('firestore.rules · sin escrituras de cliente (004)', () => {
  it('RNF-3 (004): nadie crea, edita ni borra nada de la constitución desde el cliente, ni un facilitador', async () => {
    for (const db of [visitor(), suspended(), active(), facilitator()]) {
      for (const path of [...Object.keys(SEEDED), 'amendments/nueva', 'constitutionDocuments/nuevo']) {
        await assertFails(setDoc(doc(db, path), { x: 2 }));
        await assertFails(updateDoc(doc(db, path), { x: 2 }));
        await assertFails(deleteDoc(doc(db, path)));
      }
    }
  });

  it('RNF-1 (004): el registro y las versiones son inmutables: ni editarlos ni borrarlos', async () => {
    for (const path of ['constitutionLog/1', 'constitutionSections/s1/versions/1', 'constitutionDocuments/d1/versions/1']) {
      await assertFails(updateDoc(doc(facilitator(), path), { text: 'otro' }));
      await assertFails(deleteDoc(doc(facilitator(), path)));
    }
  });
});
