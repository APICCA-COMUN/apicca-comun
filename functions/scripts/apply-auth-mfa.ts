// RF-3 (001) · Sin spec (decisión del 29-11-2026): activa y comprueba el segundo factor TOTP en Identity Platform.
// Lo ejecuta la persona, con `--project` explícito y tras confirmar el objetivo, igual que un despliegue.
// Mismo patrón que `apply-auth-templates.ts`: plan puro, `--check` que solo compara y confirmación interactiva.
//
// Uso (desde functions/):
//   npm run apply-auth-mfa -- --project apicca-com           muestra lo que cambia y aplica tras confirmar
//   npm run apply-auth-mfa -- --project apicca-com --check   solo compara
// El token sale de GOOGLE_ACCESS_TOKEN o de `gcloud auth print-access-token`.
//
// Ojo: la respuesta de `GET …/config` trae el `signerKey` del hash de contraseñas. Este script nunca la imprime
// entera: de ella solo se lee `subtype` y `mfa`, y la respuesta del PATCH (la configuración completa) se descarta.
import { askInTerminal, option, realHttp, type HttpClient } from './apply-auth-templates';

const BASE = 'https://identitytoolkit.googleapis.com/admin/v2/projects';

/** Proveedor TOTP esperado: activo, con un intervalo de 30 s de tolerancia a cada lado por desfase del reloj. */
export const EXPECTED_PROVIDER_CONFIGS = [{ state: 'ENABLED', totpProviderConfig: { adjacentIntervals: 1 } }];

export interface Deps {
  http: HttpClient;
  confirm(question: string): Promise<boolean>;
  log(line: string): void;
}

export interface MfaPlan {
  getUrl: string;
  url: string;
  updateMask: 'mfa';
  body: { mfa: { state: 'DISABLED'; providerConfigs: typeof EXPECTED_PROVIDER_CONFIGS } };
}

export function buildPlan(project: string): MfaPlan {
  const getUrl = `${BASE}/${encodeURIComponent(project)}/config`;
  return {
    getUrl,
    url: `${getUrl}?updateMask=mfa`,
    updateMask: 'mfa',
    // `mfa.state` sigue en DISABLED a propósito: ese campo gobierna el segundo factor por SMS (`enabledProviders:
    // PHONE_SMS`), que no se usa. TOTP se activa solo con su entrada en `providerConfigs`. Tampoco es MANDATORY:
    // la exigencia a Facilitación la ponen el servidor y las reglas. Si al aplicarlo en producción Identity Platform lo
    // rechaza o no activa TOTP, se ajusta aquí.
    body: { mfa: { state: 'DISABLED', providerConfigs: EXPECTED_PROVIDER_CONFIGS } },
  };
}

/** Lo único que se lee de la configuración: el tipo de proyecto de Auth y el bloque `mfa`. */
export function readMfaConfig(config: Record<string, unknown>): { subtype: string | undefined; mfa: Record<string, unknown> } {
  const subtype = typeof config['subtype'] === 'string' ? config['subtype'] : undefined;
  const raw = config['mfa'];
  const mfa = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return { subtype, mfa };
}

/** JSON con las claves ordenadas, para comparar sin depender del orden en que responde la API. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, inner]) => `${JSON.stringify(key)}:${canonical(inner)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export function providersMatch(mfa: Record<string, unknown>): boolean {
  return canonical(mfa['providerConfigs'] ?? []) === canonical(EXPECTED_PROVIDER_CONFIGS);
}

/** Resumen del bloque `mfa` (no lleva secretos): estado, proveedores de SMS y configuración de proveedores. */
function describeMfa(mfa: Record<string, unknown>): string[] {
  return [
    `    state: ${canonical(mfa['state'] ?? '(sin definir)')}`,
    `    enabledProviders: ${canonical(mfa['enabledProviders'] ?? [])}`,
    `    providerConfigs: ${canonical(mfa['providerConfigs'] ?? [])}`,
  ];
}

export async function runApplyAuthMfa(args: string[], deps: Deps): Promise<number> {
  const { http, confirm, log } = deps;
  const project = option(args, '--project');
  if (!project || project.startsWith('--')) {
    log('Falta --project: indica el proyecto de forma explícita (por ejemplo, --project apicca-com).');
    return 1;
  }
  const plan = buildPlan(project);
  const { subtype, mfa } = readMfaConfig(await http.get(plan.getUrl));
  if (subtype !== 'IDENTITY_PLATFORM') {
    log(`El proyecto ${project} no usa Identity Platform (subtype: ${subtype ?? 'desconocido'}). Actualízalo antes: TOTP solo existe allí.`);
    return 1;
  }
  const same = providersMatch(mfa);

  if (args.includes('--check')) {
    if (same) {
      log(`TOTP en ${project} coincide con el repositorio.`);
      return 0;
    }
    log(`TOTP en ${project} difiere del repositorio en providerConfigs.`);
    log(`    actual:   ${canonical(mfa['providerConfigs'] ?? [])}`);
    log(`    esperado: ${canonical(EXPECTED_PROVIDER_CONFIGS)}`);
    return 1;
  }

  log(`Proyecto: ${project} (Identity Platform)`);
  log(`updateMask: ${plan.updateMask}`);
  log('- mfa actual:');
  for (const line of describeMfa(mfa)) log(line);
  log('- mfa nuevo:');
  for (const line of describeMfa(plan.body.mfa)) log(line);
  if (same) {
    log('providerConfigs ya coincide: no hay nada que aplicar.');
    return 0;
  }
  if (!(await confirm(`¿Activar TOTP en el proyecto ${project}?`))) {
    log('Cancelado: no se hizo ningún cambio.');
    return 1;
  }
  // La respuesta es la configuración completa (con el signerKey): no se imprime ni se guarda.
  await http.patch(plan.url, plan.body);
  log('TOTP activado. Corre de nuevo con --check para comprobarlo.');
  return 0;
}

async function main(args: string[]): Promise<number> {
  const project = option(args, '--project') ?? '';
  return runApplyAuthMfa(args, { http: realHttp(project), log: (line) => console.log(line), confirm: askInTerminal });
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
