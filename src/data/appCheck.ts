// Sin spec (decisión del 29-11-2026): cliente de Firebase App Check con reCAPTCHA Enterprise (paso C2 del análisis de
// seguridad del 29-11-2026). La persona lo adoptó aunque contradiga RNF-3 (002), que no admite terceros nuevos en tiempo de
// ejecución, y D-T16 (001), que protege el formulario de solicitudes sin servicios externos. Prepara RF-3 (016) · 3.3, que
// quedó en espera por D-4 (016): el servidor todavía no exige el token (eso es el paso C4).
//
// Es perezoso: nada se carga ni se pide a Google hasta la primera llamada a la callable `api` (`src/data/api.ts`), así que
// quien solo mira el mapa nunca contacta a reCAPTCHA. Si reCAPTCHA no carga (un bloqueador, la red) se registra y la app
// sigue sin App Check. Es el único archivo del sitio que nombra reCAPTCHA y App Check (`tests/tooling/third-party.test.ts`,
// grupo (d)).
import type { FirebaseApp } from 'firebase/app';
import { isEmulatorProject } from '../../shared/domain/secondFactor';
import { firebase, firebaseProjectId, shouldUseEmulators } from './firebase';

/** Enlaces que exigen los términos de reCAPTCHA cuando se oculta su insignia (`AvisoRecaptcha`). */
export const RECAPTCHA_PRIVACY_URL = 'https://policies.google.com/privacy';
export const RECAPTCHA_TERMS_URL = 'https://policies.google.com/terms';

/** Cargador de reCAPTCHA Enterprise, con el `render=explicit` que pide el SDK de App Check para su widget invisible. */
export const RECAPTCHA_ENTERPRISE_SCRIPT = 'https://www.google.com/recaptcha/enterprise.js?render=explicit';

/** Cuánto se espera a que reCAPTCHA esté listo antes de seguir sin App Check. */
export const RECAPTCHA_READY_TIMEOUT_MS = 8000;

export type AppCheckEnv = {
  DEV: boolean;
  VITE_USE_EMULATORS?: string | undefined;
  VITE_APPCHECK_SITE_KEY?: string | undefined;
  VITE_FIREBASE_PROJECT_ID?: string | undefined;
};

/** La clave del sitio si App Check debe activarse: hay clave, no se usan emuladores y el proyecto no es `demo-*`. */
export function appCheckSiteKey(env: AppCheckEnv): string | null {
  const key = env.VITE_APPCHECK_SITE_KEY?.trim();
  if (key === undefined || key === '') return null;
  if (shouldUseEmulators({ DEV: env.DEV, VITE_USE_EMULATORS: env.VITE_USE_EMULATORS ?? '' })) return null;
  if (isEmulatorProject(firebaseProjectId(env))) return null;
  return key;
}

export interface AppCheckDeps {
  env: AppCheckEnv;
  app: () => FirebaseApp;
  /** Carga reCAPTCHA Enterprise y resuelve cuando está listo; rechaza si falla o no llega a tiempo. */
  loadRecaptcha: () => Promise<void>;
  /** Llama a `initializeAppCheck`. */
  activate: (app: FirebaseApp, siteKey: string) => Promise<void>;
  report: (message: string, error: unknown) => void;
}

/**
 * `ensureAppCheck` con sus dependencias: idempotente, el primer llamado decide y los siguientes reciben la misma promesa,
 * que nunca rechaza. No reintenta tras un fallo, para no hacer esperar cada llamada a `api` por un reCAPTCHA bloqueado.
 */
export function createAppCheckStarter(deps: AppCheckDeps): () => Promise<void> {
  let started: Promise<void> | undefined;
  return () => {
    if (started !== undefined) return started;
    const siteKey = appCheckSiteKey(deps.env);
    started =
      siteKey === null
        ? Promise.resolve()
        : (async () => {
            // Primero reCAPTCHA: el SDK espera su `ready` sin plazo, y si nunca llega, cada llamada a `api` quedaría colgada.
            await deps.loadRecaptcha();
            await deps.activate(deps.app(), siteKey);
          })().catch((error: unknown) => deps.report('App Check no se activó; el sitio sigue sin él.', error));
    return started;
  };
}

interface RecaptchaWindow {
  grecaptcha?: { enterprise?: { ready(callback: () => void): void } };
}

/** Agrega el script de reCAPTCHA Enterprise y espera su `ready`, con plazo. El SDK de App Check reutiliza lo cargado. */
function loadRecaptchaEnterprise(): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('reCAPTCHA Enterprise no respondió a tiempo.')), RECAPTCHA_READY_TIMEOUT_MS);
    const fail = (message: string) => {
      clearTimeout(timer);
      reject(new Error(message));
    };
    const script = document.createElement('script');
    script.src = RECAPTCHA_ENTERPRISE_SCRIPT;
    script.async = true;
    script.onerror = () => fail('No se pudo cargar reCAPTCHA Enterprise.');
    script.onload = () => {
      const enterprise = (window as RecaptchaWindow).grecaptcha?.enterprise;
      if (enterprise === undefined) {
        fail('reCAPTCHA Enterprise cargó sin su interfaz.');
        return;
      }
      enterprise.ready(() => {
        clearTimeout(timer);
        resolve();
      });
    };
    document.head.appendChild(script);
  });
}

/** El SDK de App Check va en un trozo aparte: solo se descarga si se activa. */
async function activateAppCheck(app: FirebaseApp, siteKey: string): Promise<void> {
  const { initializeAppCheck, ReCaptchaEnterpriseProvider } = await import('firebase/app-check');
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(siteKey), isTokenAutoRefreshEnabled: true });
}

/** Se llama antes de cada llamada a la callable `api` (`createOpClient`). */
export const ensureAppCheck = createAppCheckStarter({
  env: import.meta.env as AppCheckEnv,
  app: () => firebase().app,
  loadRecaptcha: loadRecaptchaEnterprise,
  activate: activateAppCheck,
  report: (message, error) => console.warn(message, error),
});
