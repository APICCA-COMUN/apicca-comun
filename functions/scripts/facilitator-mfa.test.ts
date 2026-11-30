// Sin spec (decisión del 29-11-2026): estado y rescate del segundo factor de Facilitación, con un Admin Auth simulado.
import { describe, expect, it, vi } from 'vitest';
import { runFacilitatorMfa, type AuthLike, type UserLike } from './facilitator-mfa';

const FAB: UserLike = {
  uid: 'fab-uid',
  email: 'fabi@ejemplo.org',
  emailVerified: false,
  tokensValidAfterTime: 'Sun, 29 Nov 2026 12:00:00 GMT',
  multiFactor: {
    enrolledFactors: [{ factorId: 'totp', displayName: 'Aplicación de autenticación', enrollmentTime: 'Sun, 29 Nov 2026 15:00:00 GMT' }],
  },
};

function setup(argv: string[], user: UserLike = FAB, answer = true) {
  const auth: AuthLike & { [K in keyof AuthLike]: ReturnType<typeof vi.fn> } = {
    getUser: vi.fn(async () => user),
    getUserByEmail: vi.fn(async () => user),
    updateUser: vi.fn(async () => user),
    revokeRefreshTokens: vi.fn(async () => undefined),
  };
  const confirm = vi.fn(async () => answer);
  const out: string[] = [];
  const run = () => runFacilitatorMfa(argv, { auth, confirm, log: (line) => out.push(line) });
  return { auth, confirm, out, run };
}

describe('facilitator-mfa · argumentos', () => {
  it.each([
    [[]],
    [['--email', 'fabi@ejemplo.org', '--status']],
    [['--project', 'apicca-com', '--status']],
    [['--project', 'apicca-com', '--email', 'fabi@ejemplo.org']],
    [['--project', 'apicca-com', '--email', 'fabi@ejemplo.org', '--uid', 'fab-uid', '--status']],
    [['--project', 'apicca-com', '--email', 'fabi@ejemplo.org', '--status', '--unenroll']],
  ])('RF-3 (001): sin proyecto, cuenta y una sola acción no toca nada (%j)', async (argv) => {
    const t = setup(argv);
    expect(await t.run()).not.toBe(0);
    expect(t.auth.getUser).not.toHaveBeenCalled();
    expect(t.auth.getUserByEmail).not.toHaveBeenCalled();
    expect(t.out.join('\n')).toContain('Uso:');
  });

  it('RF-3 (001): elige la cuenta por correo normalizado o por uid', async () => {
    const byEmail = setup(['--project', 'apicca-com', '--email', ' Fabi@Ejemplo.org ', '--status']);
    await byEmail.run();
    expect(byEmail.auth.getUserByEmail).toHaveBeenCalledWith('fabi@ejemplo.org');
    const byUid = setup(['--project', 'apicca-com', '--uid', 'fab-uid', '--status']);
    await byUid.run();
    expect(byUid.auth.getUser).toHaveBeenCalledWith('fab-uid');
  });
});

describe('facilitator-mfa · --status', () => {
  it('RF-3 (001): dice si el correo está verificado y lista los factores con tipo y fecha, sin escribir nada', async () => {
    const t = setup(['--project', 'apicca-com', '--email', 'fabi@ejemplo.org', '--status']);
    expect(await t.run()).toBe(0);
    const text = t.out.join('\n');
    expect(text).toContain('Correo verificado: no');
    expect(text).toContain('Factores inscritos: 1');
    expect(text).toContain('- totp · «Aplicación de autenticación» · inscrito el Sun, 29 Nov 2026 15:00:00 GMT');
    expect(t.auth.updateUser).not.toHaveBeenCalled();
    expect(t.confirm).not.toHaveBeenCalled();
  });
});

describe('facilitator-mfa · --verify-email', () => {
  it('RF-3 (001): con confirmación marca el correo como verificado', async () => {
    const t = setup(['--project', 'apicca-com', '--email', 'fabi@ejemplo.org', '--verify-email']);
    expect(await t.run()).toBe(0);
    expect(t.confirm).toHaveBeenCalledTimes(1);
    expect(t.auth.updateUser).toHaveBeenCalledWith('fab-uid', { emailVerified: true });
  });

  it('RF-3 (001): sin confirmación no cambia nada', async () => {
    const t = setup(['--project', 'apicca-com', '--email', 'fabi@ejemplo.org', '--verify-email'], FAB, false);
    expect(await t.run()).not.toBe(0);
    expect(t.auth.updateUser).not.toHaveBeenCalled();
  });

  it('RF-3 (001): si ya está verificado no pregunta', async () => {
    const t = setup(['--project', 'apicca-com', '--email', 'fabi@ejemplo.org', '--verify-email'], { ...FAB, emailVerified: true });
    expect(await t.run()).toBe(0);
    expect(t.confirm).not.toHaveBeenCalled();
    expect(t.auth.updateUser).not.toHaveBeenCalled();
  });
});

describe('facilitator-mfa · --unenroll', () => {
  it('RF-3 (001): con confirmación quita todos los factores y después revoca las sesiones', async () => {
    const t = setup(['--project', 'apicca-com', '--uid', 'fab-uid', '--unenroll']);
    expect(await t.run()).toBe(0);
    expect(t.auth.updateUser).toHaveBeenCalledWith('fab-uid', { multiFactor: { enrolledFactors: null } });
    expect(t.auth.revokeRefreshTokens).toHaveBeenCalledWith('fab-uid');
    expect(t.auth.updateUser.mock.invocationCallOrder[0]!).toBeLessThan(t.auth.revokeRefreshTokens.mock.invocationCallOrder[0]!);
  });

  it('RF-3 (001): sin confirmación no quita nada ni cierra sesiones', async () => {
    const t = setup(['--project', 'apicca-com', '--uid', 'fab-uid', '--unenroll'], FAB, false);
    expect(await t.run()).not.toBe(0);
    expect(t.auth.updateUser).not.toHaveBeenCalled();
    expect(t.auth.revokeRefreshTokens).not.toHaveBeenCalled();
  });

  it('RF-3 (001): sin factores inscritos no pregunta ni escribe', async () => {
    const t = setup(['--project', 'apicca-com', '--uid', 'fab-uid', '--unenroll'], { ...FAB, multiFactor: { enrolledFactors: [] } });
    expect(await t.run()).toBe(0);
    expect(t.confirm).not.toHaveBeenCalled();
    expect(t.auth.updateUser).not.toHaveBeenCalled();
  });
});
