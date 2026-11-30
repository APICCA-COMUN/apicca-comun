// Contexto de ejecución de las ops: todo lo que cambia entre producción y pruebas entra por aquí
// (la base, Auth, Storage, el reloj y el azar), así que ninguna op lee `Date` ni `crypto`.
import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import type { Storage } from 'firebase-admin/storage';

export interface Ctx {
  db: Firestore;
  auth: Auth;
  storage: Storage;
  now(): Date;
  /** Bytes aleatorios criptográficamente seguros. */
  random(bytes: number): Uint8Array;
  /** IP de quien llama, si la callable la conoce (límite del formulario público, D-T16 (001)). */
  clientIp?: string | undefined;
  /** Sal del hash de IP; secreto de Functions. */
  ipSalt?: string;
  /** Sesión de quien llama, según su token (segundo factor de Facilitación). */
  caller: Caller;
}

/**
 * Sin spec (análisis de seguridad del 29-11-2026): lo que el token de quien llama dice de su sesión. `secondFactor` es
 * `firebase.sign_in_second_factor` (`'totp'` si entró con el código) y `audience`, el `aud`, es decir, el proyecto.
 * `checkActor` lo usa para exigir el segundo factor a Facilitación (`facilitatorFactorOk`). Sin token, `{ null, '' }`,
 * que no queda exento: falla cerrado.
 */
export interface Caller {
  secondFactor: string | null;
  audience: string;
}

/** Sesión sin token: sin segundo factor y sin proyecto, así que Facilitación no pasa. */
export const NO_CALLER: Caller = { secondFactor: null, audience: '' };

/** El `Caller` de un token verificado (`request.auth?.token` de la callable); sin token, `NO_CALLER`. */
export function callerFromToken(token: { aud?: unknown; firebase?: { sign_in_second_factor?: unknown } } | undefined): Caller {
  if (token === undefined) return NO_CALLER;
  const factor = token.firebase?.sign_in_second_factor;
  return { secondFactor: typeof factor === 'string' ? factor : null, audience: typeof token.aud === 'string' ? token.aud : '' };
}
