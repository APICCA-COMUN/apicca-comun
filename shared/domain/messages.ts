// Códigos de error tipificados de las ops y su mensaje en español con tildes (RNF-1 (001)).
// El servidor devuelve el código y la interfaz muestra el mensaje: nadie escribe el texto
// de un error en otro lugar. Cada hito agrega aquí los códigos de sus ops.

export const MESSAGES = {
  // Puerta común de las ops (D-T2 (001), RNF-5 (001)).
  'invalid-request': 'La solicitud no tiene la forma esperada.',
  'unknown-op': 'Esa operación no existe.',
  'payload-too-large': 'La solicitud es demasiado grande.',
  // Acceso (RF-5 (001)).
  unauthenticated: 'Inicia sesión para continuar.',
  'account-suspended': 'Tu cuenta está suspendida. Escribe a quien facilita el espacio para retomarla.',
  forbidden: 'No tienes permiso para hacer esto.',
  // Sin spec (decisión del 29-11-2026): la sesión de Facilitación no entró con el código TOTP (`shared/domain/secondFactor.ts`).
  'second-factor-required': 'Para usar Facilitación, entra con el código de tu aplicación de autenticación.',
  // Invitaciones (RF-1 (001), RF-2 (001)).
  'account-exists': 'Ese correo ya tiene una cuenta.',
  'invitation-not-found': 'Este enlace de invitación no es válido.',
  'invitation-expired': 'Este enlace de invitación venció. Pide que te envíen uno nuevo.',
  'invitation-cancelled': 'Esta invitación fue anulada. Pide que te envíen una nueva.',
  'invitation-used': 'Esta invitación ya se usó. Si es tu cuenta, inicia sesión.',
  'enrollment-expired': 'Esta solicitud caducó. Quien la envió puede volver a pedir su ingreso.',
  'enrollment-resolved': 'Otra persona de Facilitación ya resolvió esta solicitud.', // D-3 (018)
  'invitation-not-cancellable': 'Una invitación ya aceptada no se puede anular.',
  // Registro (RF-2 (001)).
  'password-too-short': 'La contraseña debe tener al menos 8 caracteres.',
  'name-invalid': 'El nombre debe tener entre 1 y 80 caracteres.',
  'username-invalid': 'El nombre de usuario debe tener de 3 a 24 caracteres: letras sin tilde, números o guion bajo, con al menos una letra.',
  'username-taken': 'Ese nombre de usuario ya está en uso.',
  'username-reserved': 'Ese nombre de usuario está reservado.',
  // Solicitudes de inscripción (RF-4 (001)).
  'email-invalid': 'Escribe un correo electrónico válido.',
  'message-too-long': 'El mensaje admite hasta 2.000 caracteres.',
  'consent-required': 'Para enviar la solicitud debes aceptar el tratamiento de datos.',
  'rate-limited': 'Hiciste demasiados intentos. Vuelve a intentarlo más tarde.',
  // Sin spec (análisis de seguridad del 29-11-2026), A5: se agotó el tope diario de solicitudes de todo el sitio; no es culpa de quien escribe.
  'enrollment-closed-today': 'Hoy llegaron muchas solicitudes. Vuelve a intentarlo mañana.',
  'reason-required': 'Escribe el motivo del descarte.',
  // Suspensión (RF-5 (001)).
  'cannot-suspend-facilitator': 'No se puede suspender a otra persona que facilita.',
  'cannot-suspend-self': 'No puedes suspender tu propia cuenta.',
  // Ficha del ápice (RF-6 (001), RF-7 (001)).
  'field-required': 'Falta un dato obligatorio de la ficha.',
  'text-too-long': 'Un texto de la ficha excede su límite.',
  'control-characters': 'El texto contiene caracteres de control que no se admiten.',
  'axes-duplicated': 'Los ejes no pueden repetirse.',
  'axis-unknown': 'Uno de los ejes elegidos no existe.',
  // Ubicación (RF-9 (001)).
  'coordinates-invalid': 'Las coordenadas no existen o están fuera de rango: la latitud va de −90 a 90 y la longitud de −180 a 180.',
  // Edición (RF-10 (001), RF-14 (001)).
  'apice-archived': 'El ápice está archivado y no se puede modificar.',
  // Constitución y propuestas de cambio (RF-1 (004), RF-4 (004), RF-6 (004), RF-8 (004), RF-10 (004), RF-11 (004),
  // RF-12 (004), RF-16 (004)).
  'constitution-open': 'La constitución ya está abierta: sus secciones solo cambian por una propuesta aprobada.',
  'constitution-not-open': 'La constitución todavía no está abierta: las propuestas llegan con la apertura.',
  'constitution-already-open': 'La constitución ya se abrió y no se puede volver a abrir ni cerrar.',
  'section-not-found': 'Esa sección no existe.',
  'section-retired': 'Esa sección ya no está vigente.',
  'amendment-not-found': 'Esa propuesta no existe.',
  'comment-not-found': 'Ese comentario no existe.',
  'amendment-closed': 'La propuesta ya cerró: no admite acuerdos, objeciones, revisiones ni comentarios.',
  'amendment-unchanged': 'La propuesta deja la sección igual a la vigente. Cambia el título o el texto.',
  'amendment-limit': 'Se alcanzó el máximo de 100 propuestas abiertas a la vez. Espera a que cierre alguna.',
  'amendment-author-limit': 'Ya tienes 3 propuestas abiertas. Retira una o espera a que cierre alguna para abrir otra.',
  'not-amendment-author': 'Solo quien abrió la propuesta puede revisarla o retirarla.',
  'own-amendment': 'Tu acuerdo con tu propia propuesta ya cuenta: no puedes acordarla ni objetarla.',
  'agree-with-objection': 'Tienes una objeción abierta: retírala o dala por resuelta antes de acordar.',
  'object-with-agreement': 'Tienes un acuerdo vigente: revócalo antes de objetar.',
  'objection-already-open': 'Ya tienes una objeción abierta en esta propuesta.',
  // Foro (RF-3 (009), RF-4 (009), RF-5 (009), RF-6 (009)).
  'thread-not-found': 'Ese hilo no existe.',
  'thread-archived': 'Ese hilo está archivado: ya no admite respuestas.',
  'message-not-found': 'Ese mensaje no existe.',
  'text-empty': 'Falta un texto obligatorio: no puede quedar vacío ni con solo espacios.',
  // Acciones Comunes (RF-1 (010) a RF-4 (010), RF-7 (010)); textos propuestos en §4 del plan de la 021.
  'action-not-found': 'Esa Acción Común no existe.',
  'action-closed': 'Esa Acción Común está cerrada o archivada: no admite nuevas participaciones.',
  'action-apices-min': 'Una Acción Común une al menos 3 Ápices que puedas ver.',
  'action-apices-max': 'Una Acción Común une como máximo 10 Ápices.',
  'action-limit': 'Ya tienes 20 Acciones Comunes abiertas. Cierra o archiva alguna para proponer otra.',
  'author-cannot-leave': 'Quien propuso la Acción Común no puede retirarse mientras esté abierta: puede cerrarla o archivarla.',
  'not-action-author': 'Solo quien propuso la Acción Común puede cambiarla.',
  'action-archived': 'La Acción Común está archivada y no se puede modificar.',
} as const;

export type ErrorCode = keyof typeof MESSAGES;

export const ERROR_CODES = Object.keys(MESSAGES) as ErrorCode[];

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && Object.hasOwn(MESSAGES, value);
}

export function messageFor(code: ErrorCode): string {
  return MESSAGES[code];
}
