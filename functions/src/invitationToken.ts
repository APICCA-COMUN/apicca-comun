// RF-8 (016) · 8.1 (D-T10 (016)): el servidor guarda solo el hash del token de invitación.
import { createHash } from 'node:crypto';
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore';
import type { Ctx } from './context';

/** SHA-256 en hexadecimal. El token ya tiene 192 bits de azar, así que no hace falta sal ni un hash lento. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Busca la invitación de un token por `tokenHash`. Devuelve `null` si ninguna coincide. La búsqueda por el `token` en claro de las
 * invitaciones anteriores a RF-8 (016) · 1 se retiró (Sin spec, análisis de seguridad del 29-11-2026): ninguna invitación guarda
 * el token en claro.
 */
export async function findInvitationByToken(ctx: Ctx, token: string): Promise<QueryDocumentSnapshot | null> {
  const [byHash] = (await ctx.db.collection('invitations').where('tokenHash', '==', hashToken(token)).limit(1).get()).docs;
  return byHash ?? null;
}
