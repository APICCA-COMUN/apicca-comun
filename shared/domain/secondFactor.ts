// RF-3 (001) · Sin spec (decisión del 29-11-2026): segundo factor TOTP de las cuentas de Facilitación.
// Regla única de exención: el emulador de Auth no admite TOTP, así que todo proyecto que empieza por `demo-`
// (la demo `demo-apicca` y las pruebas) queda exento. El servidor y el cliente usan la misma regla.

/** Valor de `firebase.sign_in_second_factor` en el token de una sesión que entró con el código TOTP. */
export const FACILITATOR_FACTOR = 'totp';

/** Proyecto de emulador (demo y pruebas): Firebase reserva el prefijo `demo-` para proyectos sin recursos reales. */
export function isEmulatorProject(id: string): boolean {
  return id.startsWith('demo-');
}

/**
 * La sesión cumple el segundo factor que se exige a Facilitación: entró con TOTP o el proyecto es de emulador.
 * `audience` es el `aud` del token, es decir, el proyecto de Firebase.
 */
export function facilitatorFactorOk({ secondFactor, audience }: { secondFactor: string | null | undefined; audience: string }): boolean {
  return secondFactor === FACILITATOR_FACTOR || isEmulatorProject(audience);
}

/** Clave TOTP en grupos de cuatro caracteres, para leerla y copiarla a mano sin perderse. */
export function groupSecretKey(key: string): string {
  const compact = key.replace(/\s+/g, '');
  return (compact.match(/.{1,4}/g) ?? []).join(' ');
}

const COLOMBIA_OFFSET_MS = 5 * 3600 * 1000;

/**
 * Hora de Colombia (UTC−5, sin horario de verano) de una fecha UTC en texto, como `HH:MM`; `null` si no se entiende.
 * Sin `Intl`, igual que `todayInColombia`, para que no dependa de la zona del navegador.
 */
export function colombiaTime(utc: string): string | null {
  const at = Date.parse(utc);
  if (Number.isNaN(at)) return null;
  const shifted = new Date(at - COLOMBIA_OFFSET_MS);
  const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
  return `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`;
}
