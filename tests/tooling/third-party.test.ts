// RNF-3 (002), D-T6 (002), D-T11 (002): el sitio compilado no pide nada a terceros. Se compila `dist` en una
// carpeta temporal y se revisan el HTML, el CSS y el JS emitidos: toda URL absoluta debe estar en la lista
// permitida. La extracción y la validación son funciones puras, así que se prueban también con casos sintéticos.
// Sin spec (decisión del 29-11-2026): el grupo (d), App Check con reCAPTCHA Enterprise, es una excepción a RNF-3 (002) y a
// D-T16 (001); sus orígenes solo valen en los trozos que vienen de `src/data/appCheck.ts` o del SDK de App Check.
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { build, type Rollup } from 'vite';

const root = resolve(import.meta.dirname, '../..');

interface Allowed {
  /** Host exacto, o `*.dominio` para el dominio y cualquier subdominio. */
  host: string;
  /** Si está, solo se admiten rutas que empiecen así. */
  path?: string;
  /** Por qué está permitido. */
  why: string;
  /** Grupo (d): la excepción de App Check (Sin spec, decisión del 29-11-2026). */
  group?: 'd';
  /** Si está, solo vale en un trozo del build que contenga alguno de estos módulos (fragmento de su ruta). */
  only?: string[];
}

/** Los dos únicos orígenes de código del grupo (d): el archivo propio y el SDK de App Check. */
const APP_CHECK_FILE = 'src/data/appCheck.ts';
const APP_CHECK_MODULES = [APP_CHECK_FILE, 'node_modules/@firebase/app-check/'];

/**
 * Lista permitida. Cuatro grupos: (a) hosts a los que el sitio sí pide recursos, (b) las APIs de Firebase que ya
 * usa la 001, (c) cadenas del código de las dependencias que NO generan peticiones (espacios de nombres,
 * documentación en mensajes de error, atribución) y (d) la excepción de App Check. Ninguna entrada es un comodín de
 * `googleapis.com` entero: `fonts.googleapis.com`, `fonts.gstatic.com` y similares deben fallar.
 */
export const ALLOWED: Allowed[] = [
  // (a) El propio sitio y el mapa.
  {
    host: '*.apicca.com',
    why: 'dominio propio (og:image absoluta, D-21 (002))',
  },
  {
    host: 'apicca.web.app',
    why: 'sitio de hosting propio (dominio autorizado de Auth)',
  },
  {
    host: '*.firebaseapp.com',
    why: 'authDomain propio de Firebase Auth (apicca-com y el proyecto demo de emuladores)',
  },
  {
    host: '*.tile.openstreetmap.org',
    why: 'teselas del mapa (también `{s}.tile…`); tile.openstreetmap.org entra por el comodín',
  },
  { host: 'tile.openstreetmap.org', why: 'teselas del mapa (D-T13 (002))' },
  // (b) APIs de Firebase, una por una.
  { host: 'firestore.googleapis.com', why: 'Firestore' },
  {
    host: 'identitytoolkit.googleapis.com',
    why: 'Firebase Auth (inicio de sesión)',
  },
  {
    host: 'securetoken.googleapis.com',
    why: 'Firebase Auth (renovar el token)',
  },
  {
    host: 'staging-identitytoolkit.sandbox.googleapis.com',
    why: 'cadena del SDK de Auth para entornos de prueba de Google; no se usa en producción',
  },
  {
    host: 'test-identitytoolkit.sandbox.googleapis.com',
    why: 'cadena del SDK de Auth para entornos de prueba de Google; no se usa en producción',
  },
  {
    host: 'firebasestorage.googleapis.com',
    why: 'Firebase Storage (imágenes)',
  },
  {
    host: 'storage.googleapis.com',
    why: 'Storage: cadena del SDK para URL gs:// y descargas',
  },
  { host: '*.cloudfunctions.net', why: 'callables de Functions (us-central1)' },
  {
    host: 'securetoken.google.com',
    why: 'emisor (iss) de los tokens de Auth: cadena de comparación, no se pide',
  },
  {
    host: 'apis.google.com',
    path: '/js/api.js',
    why: 'cargador gapi del SDK de Auth; solo se activa con ventanas emergentes o reCAPTCHA, que el sitio no usa',
  },
  {
    host: 'www.google.com',
    path: '/recaptcha/',
    why: 'reCAPTCHA del SDK de Auth, que el sitio no usa; desde el 29-11-2026 también el cargador de reCAPTCHA Enterprise de App Check (grupo (d))',
  },
  {
    host: 'www.google.com',
    path: '/images/cleardot.gif',
    why: 'píxel de sondeo del SDK de Auth (iframe gapi); no se pide en el flujo del sitio',
  },
  // (c) Cadenas que no generan peticiones.
  {
    host: 'www.googletagmanager.com',
    path: '/gtag/js',
    why: '@firebase/app 0.16 (firebase 13.4) la nombra en su lista de scripts admitidos por Trusted Types (`ALLOWED_SCRIPT_URLS`), para Analytics; el sitio no usa Analytics ni la carga, y la CSP (`script-src \'self\'`) lo impediría',
  },
  { host: 'manglerojo.org', why: 'enlace del apoyo en el pie (RF-2 (015)); es un enlace, no se pide nada' },
  {
    host: 'schema.org',
    why: 'vocabulario (`@context`) del bloque de datos del sitio en index.html (Sin spec, revisión de SEO del 30-11-2026); es un identificador, no se pide',
  },
  {
    host: 'www.w3.org',
    why: 'espacios de nombres XML/SVG/MathML (`xmlns`), son identificadores, no direcciones',
  },
  {
    host: 'react.dev',
    path: '/errors/',
    why: 'enlace de documentación dentro de mensajes de error de React',
  },
  {
    host: 'firebase.google.com',
    path: '/docs/',
    why: 'enlace de documentación dentro de mensajes de error de Firebase',
  },
  {
    host: 'firebase.google.com',
    path: '/pricing',
    why: 'enlace de documentación dentro de mensajes de error de Firebase',
  },
  {
    host: 'leafletjs.com',
    why: 'enlace de la atribución de Leaflet (texto del control, no se pide)',
  },
  {
    host: 'www.openstreetmap.org',
    path: '/copyright',
    why: 'enlace de la atribución del mapa (texto del control, no se pide)',
  },
  {
    host: 'type.googleapis.com',
    path: '/google.protobuf.',
    why: 'nombre de tipo de protobuf (`@type`), no una dirección',
  },
  // (d) App Check con reCAPTCHA Enterprise; Sin spec (decisión del 29-11-2026); contradice RNF-3 (002) y D-T16 (001).
  // Solo se piden después de la primera llamada a la callable `api` (`ensureAppCheck`). El cargador
  // `www.google.com/recaptcha/enterprise.js` entra por la entrada de reCAPTCHA del grupo (b).
  {
    host: 'content-firebaseappcheck.googleapis.com',
    why: 'API de App Check: cambia el token de reCAPTCHA Enterprise por uno de App Check',
    group: 'd',
    only: APP_CHECK_MODULES,
  },
  {
    host: 'www.gstatic.com',
    path: '/recaptcha/',
    why: 'scripts de reCAPTCHA que carga enterprise.js (no aparece en el build; se lista porque la CSP lo admite)',
    group: 'd',
    only: APP_CHECK_MODULES,
  },
  {
    host: 'recaptcha.google.com',
    path: '/recaptcha/',
    why: 'marco de reCAPTCHA (no aparece en el build; se lista porque la CSP lo admite)',
    group: 'd',
    only: APP_CHECK_MODULES,
  },
  {
    host: 'policies.google.com',
    path: '/privacy',
    why: 'enlace a la Política de privacidad de Google en el aviso de reCAPTCHA (`RecaptchaNotice`); es un enlace, no se pide',
    group: 'd',
    only: [APP_CHECK_FILE],
  },
  {
    host: 'policies.google.com',
    path: '/terms',
    why: 'enlace a las Condiciones del servicio de Google en el aviso de reCAPTCHA; es un enlace, no se pide',
    group: 'd',
    only: [APP_CHECK_FILE],
  },
  {
    host: 'console.firebase.google.com',
    path: '/project/',
    why: 'enlace a la consola en el mensaje del token de depuración del SDK de App Check, que el sitio no usa; no se pide',
    group: 'd',
    only: ['node_modules/@firebase/app-check/'],
  },
];

/** Orígenes de la excepción (d), tal como los fija la decisión del 29-11-2026. */
const GROUP_D = [
  'content-firebaseappcheck.googleapis.com',
  'www.gstatic.com/recaptcha/',
  'recaptcha.google.com/recaptcha/',
  'policies.google.com/privacy',
  'policies.google.com/terms',
  'console.firebase.google.com/project/',
];

export interface FoundUrl {
  raw: string;
  host: string;
  path: string;
}

type Kind = 'html' | 'css' | 'js';

const HOST = '[a-z0-9{}][a-z0-9{}.-]*\\.[a-z]{2,}';
const parse = (raw: string, host: string, path: string): FoundUrl => ({
  raw,
  host: host.toLowerCase(),
  path,
});

/**
 * Las URL absolutas de un texto emitido. En todos: `http(s)://host/ruta`. Protocolo relativo (`//host`) solo donde
 * es una dirección: `src`/`href` del HTML, `url()`/`@import` del CSS y cadenas entrecomilladas del JS (así una
 * expresión regular como `/…//i.test(e)` no cuenta). En el JS, además, los nombres de host de Google sin esquema
 * (`firestore.googleapis.com`): el SDK arma la URL con `"https://" + host`.
 */
export function extractUrls(kind: Kind, text: string): FoundUrl[] {
  const found = new Map<string, FoundUrl>();
  const add = (raw: string, host: string, path: string) => found.set(raw, parse(raw, host, path));
  for (const m of text.matchAll(new RegExp(`https?://(${HOST})(/[^"'\`\\s)<>\\\\]*)?`, 'gi'))) add(m[0], m[1]!, m[2] ?? '');
  const relative: Record<Kind, RegExp> = {
    html: new RegExp(`(?:src|href|srcset|content)\\s*=\\s*["']\\s*//(${HOST})(/[^"'\\s]*)?`, 'gi'),
    css: new RegExp(`(?:url\\(\\s*|@import\\s+)["']?//(${HOST})(/[^"')\\s]*)?`, 'gi'),
    js: new RegExp(`["'\`]//(${HOST})(/[^"'\`\\s)]*)?`, 'gi'),
  };
  for (const m of text.matchAll(relative[kind])) add(m[0], m[1]!, m[2] ?? '');
  if (kind === 'js') {
    const bare = new RegExp(
      `([a-z0-9{}][a-z0-9{}.-]*\\.(?:googleapis\\.com|gstatic\\.com|cloudfunctions\\.net))(/[^"'\`\\s)<>\\\\]*)?`,
      'gi',
    );
    for (const m of text.matchAll(bare)) add(m[0], m[1]!, m[2] ?? '');
  }
  return [...found.values()];
}

const hostMatches = (pattern: string, host: string): boolean =>
  pattern.startsWith('*.') ? host === pattern.slice(2) || host.endsWith(pattern.slice(1)) : host === pattern;

/**
 * Las URL que no están en la lista permitida. `modules` son las rutas de los módulos del trozo donde aparecen: una entrada
 * con `only` solo vale si alguno de ellos casa; sin módulos (HTML, CSS o un texto suelto), nunca.
 */
export function disallowed(urls: FoundUrl[], allowed: Allowed[] = ALLOWED, modules: string[] = []): FoundUrl[] {
  const inScope = (a: Allowed): boolean => a.only === undefined || modules.some((m) => a.only!.some((part) => m.includes(part)));
  return urls.filter(
    ({ host, path }) => !allowed.some((a) => hostMatches(a.host, host) && (a.path === undefined || path.startsWith(a.path)) && inScope(a)),
  );
}

/** Los archivos de `src/` y `shared/` (y `index.html`) que no son pruebas. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'testing' || entry.name === 'node_modules' ? [] : sourceFiles(path);
    return /\.(ts|tsx|css|html)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const outs: string[] = [];
afterAll(() => {
  for (const dir of outs) rmSync(dir, { recursive: true, force: true });
});

describe('sin terceros: extracción y validación', () => {
  it('RNF-3 (002): un HTML que enlaza fonts.googleapis.com no pasa la validación', () => {
    const html = '<link href="https://fonts.googleapis.com/css2?family=Nunito" rel="stylesheet" />';
    expect(disallowed(extractUrls('html', html)).map((u) => u.host)).toEqual(['fonts.googleapis.com']);
  });

  it('RNF-3 (002): fonts.gstatic.com y un @import o url() con protocolo relativo tampoco pasan', () => {
    const css = '@import "//fonts.googleapis.com/css"; a { background: url(https://fonts.gstatic.com/s/x.woff2) }';
    expect(
      disallowed(extractUrls('css', css))
        .map((u) => u.host)
        .sort(),
    ).toEqual(['fonts.googleapis.com', 'fonts.gstatic.com']);
  });

  it('RNF-3 (002): en el JS cuentan las cadenas con host de Google sin esquema', () => {
    expect(disallowed(extractUrls('js', 'const h = "fonts.googleapis.com";')).map((u) => u.host)).toEqual(['fonts.googleapis.com']);
    expect(disallowed(extractUrls('js', 'const h = "firestore.googleapis.com";'))).toEqual([]);
  });

  it('RNF-3 (002): los hosts propios y las teselas de OpenStreetMap pasan', () => {
    const js =
      'a("https://tile.openstreetmap.org/{z}/{x}/{y}.png"); b("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"); c("https://apicca.com/brand/og-image.png")';
    expect(disallowed(extractUrls('js', js))).toEqual([]);
  });

  it('RNF-3 (002): una expresión regular con // no se toma por una URL', () => {
    expect(extractUrls('js', 'if(/^\\d+$|\\/\\/i.test(e))x();/a//i.test(e)')).toEqual([]);
  });
});

describe('sin terceros: la excepción (d), App Check', () => {
  it('Sin spec (decisión del 29-11-2026): el grupo (d) tiene solo los orígenes de App Check y reCAPTCHA, todos acotados', () => {
    const groupD = ALLOWED.filter((a) => a.group === 'd');
    expect(groupD.map((a) => `${a.host}${a.path ?? ''}`)).toEqual(GROUP_D);
    for (const a of groupD) expect(a.only, a.host).toBeDefined();
    for (const a of groupD) expect(a.only!.every((part) => APP_CHECK_MODULES.includes(part)), a.host).toBe(true);
  });

  it('Sin spec (decisión del 29-11-2026): ninguna entrada fuera de (d) admite sus orígenes, ni con un comodín', () => {
    const outside = ALLOWED.filter((a) => a.group !== 'd');
    for (const origin of GROUP_D) {
      const [host, ...rest] = origin.split('/');
      const url: FoundUrl = { raw: `https://${origin}`, host: host!, path: rest.length > 0 ? `/${rest.join('/')}` : '' };
      expect(disallowed([url], outside, APP_CHECK_MODULES), origin).toEqual([url]);
    }
  });

  it('Sin spec (decisión del 29-11-2026): un origen de (d) fuera de los trozos de App Check no pasa', () => {
    const urls = extractUrls('js', 'a("https://content-firebaseappcheck.googleapis.com/v1"); b("https://policies.google.com/privacy")');
    expect([...new Set(disallowed(urls, ALLOWED, [`${root}/src/data/api.ts`]).map((u) => u.host))]).toEqual([
      'content-firebaseappcheck.googleapis.com',
      'policies.google.com',
    ]);
    expect(disallowed(urls, ALLOWED, [`${root}/${APP_CHECK_FILE}`])).toEqual([]);
  });

  it('Sin spec (decisión del 29-11-2026): solo src/data/appCheck.ts importa App Check o nombra reCAPTCHA y sus orígenes', () => {
    const marks = [
      /firebase\/app-check/,
      /www\.google\.com\/recaptcha/,
      /gstatic\.com/,
      /recaptcha\.google\.com/,
      /recaptcha\.net/,
      /firebaseappcheck/,
      /policies\.google\.com/,
      /initializeAppCheck/,
    ];
    const files = [...sourceFiles(resolve(root, 'src')), ...sourceFiles(resolve(root, 'shared')), resolve(root, 'index.html')];
    const found = files
      .filter((file) => marks.some((mark) => mark.test(readFileSync(file, 'utf8'))))
      .map((file) => relative(root, file).split('\\').join('/'));
    expect(found).toEqual([APP_CHECK_FILE]);
  });
});

describe('sin terceros: el build', () => {
  it('RNF-3 (002): el HTML, el CSS y el JS emitidos solo nombran hosts de la lista permitida', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'apicca-third-party-'));
    outs.push(outDir);
    // Vitest fija NODE_ENV=test y React compilaría su versión de desarrollo, con cientos de enlaces de
    // advertencias que el sitio publicado no lleva: se compila con el entorno de producción.
    const savedEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    let result: Awaited<ReturnType<typeof build>>;
    try {
      result = await build({
        root,
        mode: 'production',
        logLevel: 'silent',
        build: { outDir, emptyOutDir: true },
      });
    } finally {
      process.env.NODE_ENV = savedEnv;
    }
    // Los módulos de cada trozo de JS, para acotar el grupo (d) (Sin spec, decisión del 29-11-2026).
    const outputs = (Array.isArray(result) ? result : [result]) as Rollup.RollupOutput[];
    const modulesOf = new Map<string, string[]>();
    for (const item of outputs.flatMap((o) => o.output)) {
      if (item.type === 'chunk') modulesOf.set(item.fileName, item.moduleIds.map((id) => id.split('\\').join('/')));
    }
    const files = (readdirSync(outDir, { recursive: true }) as string[]).map((name) => name.split('\\').join('/'));
    const kinds: [Kind, RegExp][] = [
      ['html', /\.html$/],
      ['css', /\.css$/],
      ['js', /\.js$/],
    ];
    const violations: string[] = [];
    let scanned = 0;
    for (const [kind, pattern] of kinds) {
      for (const name of files.filter((file) => pattern.test(file))) {
        scanned += 1;
        const text = readFileSync(join(outDir, name), 'utf8');
        for (const url of disallowed(extractUrls(kind, text), ALLOWED, modulesOf.get(name) ?? [])) violations.push(`${name}: ${url.raw}`);
      }
    }
    expect(scanned, 'se revisó al menos el HTML, una hoja y un script').toBeGreaterThanOrEqual(3);
    expect(violations).toEqual([]);
    // El SDK de App Check va en su propio trozo, que solo se descarga al activarse (`ensureAppCheck`).
    const appCheckChunks = [...modulesOf].filter(([, ids]) => ids.some((id) => id.includes('node_modules/@firebase/app-check/')));
    expect(appCheckChunks.length, 'un trozo con el SDK de App Check').toBe(1);
    expect(appCheckChunks[0]![1].some((id) => id.includes('/src/')), 'el trozo de App Check no lleva código del sitio').toBe(false);
  }, 180_000);
});
