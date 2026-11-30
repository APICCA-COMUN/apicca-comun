// RF-3 (001) · Sin spec (decisión del 29-11-2026): estado y rescate del segundo factor de una cuenta (Facilitación).
// Lo ejecuta quien administra el proyecto, con credenciales de aplicación, igual que `bootstrap-facilitator.ts`.
// Es la salida si la facilitadora pierde el dispositivo: no hay códigos de respaldo.
//
// Uso (desde functions/), con --email o --uid:
//   npm run facilitator-mfa -- --project apicca-com --email a@b.org --status         correo verificado y factores
//   npm run facilitator-mfa -- --project apicca-com --email a@b.org --verify-email   marca el correo como verificado
//   npm run facilitator-mfa -- --project apicca-com --email a@b.org --unenroll       quita los factores y cierra sesiones
// Nunca imprime secretos: de cada factor solo muestra el tipo, el nombre y la fecha de inscripción.
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type UpdateRequest } from 'firebase-admin/auth';
import { normalizeEmail } from '../../shared/domain/limits';
import { askInTerminal, option } from './apply-auth-templates';

/** Lo que el script lee de un usuario de Auth (un `UserRecord` lo cumple). */
export interface UserLike {
  uid: string;
  email?: string;
  emailVerified: boolean;
  tokensValidAfterTime?: string;
  multiFactor?: { enrolledFactors: Array<{ factorId: string; displayName?: string; enrollmentTime?: string }> };
}

/** Lo que el script usa de Admin Auth. */
export interface AuthLike {
  getUser(uid: string): Promise<UserLike>;
  getUserByEmail(email: string): Promise<UserLike>;
  updateUser(uid: string, properties: UpdateRequest): Promise<unknown>;
  revokeRefreshTokens(uid: string): Promise<void>;
}

export interface Deps {
  auth: AuthLike;
  confirm(question: string): Promise<boolean>;
  log(line: string): void;
}

const ACTIONS = ['--status', '--verify-email', '--unenroll'] as const;

const USAGE =
  'Uso: --project <proyecto> (--email <correo> | --uid <uid>) y una acción: --status, --verify-email o --unenroll.';

function factorLines(user: UserLike): string[] {
  const factors = user.multiFactor?.enrolledFactors ?? [];
  if (factors.length === 0) return ['Factores inscritos: ninguno'];
  return [
    `Factores inscritos: ${factors.length}`,
    ...factors.map(
      (factor) => `- ${factor.factorId} · «${factor.displayName ?? 'sin nombre'}» · inscrito el ${factor.enrollmentTime ?? 'fecha desconocida'}`,
    ),
  ];
}

export async function runFacilitatorMfa(args: string[], deps: Deps): Promise<number> {
  const { auth, confirm, log } = deps;
  const project = option(args, '--project');
  const email = option(args, '--email');
  const uid = option(args, '--uid');
  const actions = ACTIONS.filter((flag) => args.includes(flag));
  const bad = (value: string | undefined) => value === undefined || value === '' || value.startsWith('--');
  if (bad(project) || (bad(email) && bad(uid)) || (!bad(email) && !bad(uid)) || actions.length !== 1) {
    log(USAGE);
    return 1;
  }
  const action = actions[0]!;
  const user = bad(uid) ? await auth.getUserByEmail(normalizeEmail(email!)) : await auth.getUser(uid!);
  const who = `${user.email ?? '(sin correo)'} (${user.uid})`;

  if (action === '--status') {
    log(`Proyecto: ${project}`);
    log(`Cuenta: ${who}`);
    log(`Correo verificado: ${user.emailVerified ? 'sí' : 'no'}`);
    for (const line of factorLines(user)) log(line);
    if (user.tokensValidAfterTime !== undefined) log(`Sesiones válidas desde: ${user.tokensValidAfterTime}`);
    return 0;
  }

  if (action === '--verify-email') {
    if (user.emailVerified) {
      log(`El correo de ${who} ya está verificado: no hay nada que hacer.`);
      return 0;
    }
    if (!(await confirm(`¿Marcar como verificado el correo de ${who} en el proyecto ${project}?`))) {
      log('Cancelado: no se hizo ningún cambio.');
      return 1;
    }
    await auth.updateUser(user.uid, { emailVerified: true });
    log(`Correo de ${who} marcado como verificado.`);
    return 0;
  }

  // --unenroll
  for (const line of factorLines(user)) log(line);
  if ((user.multiFactor?.enrolledFactors ?? []).length === 0) {
    log(`${who} no tiene factores inscritos: no hay nada que quitar.`);
    return 0;
  }
  const question =
    `¿Quitar todos los factores de ${who} en el proyecto ${project} y cerrar sus sesiones? ` +
    'Podrá entrar solo con la contraseña e inscribir un factor nuevo; mientras tanto, el servidor le niega Facilitación.';
  if (!(await confirm(question))) {
    log('Cancelado: no se hizo ningún cambio.');
    return 1;
  }
  await auth.updateUser(user.uid, { multiFactor: { enrolledFactors: null } });
  // Las sesiones abiertas con el factor viejo dejan de servir al renovar el token.
  await auth.revokeRefreshTokens(user.uid);
  log(`Factores quitados y sesiones cerradas para ${who}. Que entre con su contraseña e inscriba de nuevo su aplicación.`);
  return 0;
}

async function main(args: string[]): Promise<number> {
  const projectId = option(args, '--project');
  if (!projectId || projectId.startsWith('--')) {
    console.error(USAGE);
    return 1;
  }
  const app = getApps()[0] ?? initializeApp({ projectId });
  return runFacilitatorMfa(args, { auth: getAuth(app), log: (line) => console.log(line), confirm: askInTerminal });
}

if (typeof require !== 'undefined' && require.main === module) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    },
  );
}
