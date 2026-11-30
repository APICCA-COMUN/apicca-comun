// RF-3 (001) · Acceso a Firebase Auth para entrar y restablecer la contraseña. Las páginas lo piden
// por contexto, así que las pruebas inyectan un doble y no inician Firebase.
// RF-3 (001) · Sin spec (decisión del 29-11-2026): segundo factor TOTP. `signIn` puede pedir un segundo paso con el
// código de la aplicación de autenticación, y Facilitación inscribe su factor con `startTotpEnrollment` y
// `finishTotpEnrollment`. La clave TOTP vive solo en memoria: nunca se registra ni se guarda.
import {
  confirmPasswordReset,
  EmailAuthProvider,
  getMultiFactorResolver,
  multiFactor,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  TotpMultiFactorGenerator,
  verifyPasswordResetCode,
  type MultiFactorError,
  type TotpSecret,
  type User,
} from 'firebase/auth';
import { createContext, useContext } from 'react';
import { isEmulatorProject } from '../../shared/domain/secondFactor';
import { firebase, firebaseProjectId } from './firebase';

/** Resultado de entrar con correo y contraseña: listo, o falta el código de la aplicación de autenticación. */
export type SignInResult =
  | { status: 'done' }
  | {
      status: 'second-factor';
      /** Termina de entrar con el código de seis cifras; falla con el código de Firebase Auth. */
      complete(code: string): Promise<void>;
    };

/** Estado del segundo factor de la sesión actual. */
export interface FactorState {
  /** La cuenta tiene un factor TOTP inscrito. */
  enrolled: boolean;
  /** La sesión actual entró con el código TOTP (`signInSecondFactor` del token). */
  signedInWithTotp: boolean;
  /** Correo de la cuenta, para rotular la clave en la aplicación de autenticación. */
  email: string | null;
}

/** Lo que la interfaz usa de `TotpSecret`; el servicio real entrega el `TotpSecret` de Firebase. */
export interface TotpEnrollmentSecret {
  readonly secretKey: string;
  /** Fecha UTC en texto hasta la que se puede terminar la inscripción. */
  readonly enrollmentCompletionDeadline: string;
  generateQrCodeUrl(accountName?: string, issuer?: string): string;
}

/** Nombre del factor inscrito, tal como lo ve quien administra el proyecto. */
export const TOTP_DISPLAY_NAME = 'Aplicación de autenticación';

export interface AuthService {
  signIn(email: string, password: string): Promise<SignInResult>;
  /** Pide a Auth el correo con el enlace para elegir otra contraseña. */
  sendReset(email: string): Promise<void>;
  /** Comprueba el código del enlace y devuelve el correo de la cuenta. */
  verifyResetCode(code: string): Promise<string>;
  confirmReset(code: string, password: string): Promise<void>;
  /** Se exige el segundo factor a Facilitación: falso en la demo y en las pruebas (proyecto `demo-…`). */
  factorRequired: boolean;
  /** Si la cuenta tiene TOTP inscrito y si la sesión actual entró con él. */
  factorState(): Promise<FactorState>;
  /** Pide de nuevo la contraseña y genera la clave TOTP que se agrega a la aplicación de autenticación. */
  startTotpEnrollment(password: string): Promise<TotpEnrollmentSecret>;
  /** Inscribe el factor con el primer código que da la aplicación. */
  finishTotpEnrollment(secret: TotpEnrollmentSecret, code: string): Promise<void>;
}

function currentUser(): User {
  const user = firebase().auth.currentUser;
  // Mismo código que da Firebase cuando falta la sesión, para que la interfaz lo explique igual.
  if (user === null) throw Object.assign(new Error('Sin sesión'), { code: 'auth/requires-recent-login' });
  return user;
}

export const firebaseAuthService: AuthService = {
  signIn: async (email, password) => {
    const { auth } = firebase();
    try {
      await signInWithEmailAndPassword(auth, email, password);
      return { status: 'done' };
    } catch (error) {
      if (authCode(error) !== 'auth/multi-factor-auth-required') throw error;
      const resolver = getMultiFactorResolver(auth, error as MultiFactorError);
      const hint = resolver.hints.find((candidate) => candidate.factorId === TotpMultiFactorGenerator.FACTOR_ID);
      // Solo se admite TOTP: otro factor (SMS) no tiene cómo completarse aquí.
      if (hint === undefined) throw error;
      return {
        status: 'second-factor',
        complete: async (code) => {
          await resolver.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code));
        },
      };
    }
  },
  sendReset: (email) => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://apicca.web.app';
    return sendPasswordResetEmail(firebase().auth, email, {
      url: `${origin}/accion`,
      handleCodeInApp: true,
    });
  },
  verifyResetCode: (code) => verifyPasswordResetCode(firebase().auth, code),
  confirmReset: (code, password) => confirmPasswordReset(firebase().auth, code, password),
  factorRequired: !isEmulatorProject(firebaseProjectId()),
  factorState: async () => {
    const user = currentUser();
    const enrolled = multiFactor(user).enrolledFactors.some((factor) => factor.factorId === TotpMultiFactorGenerator.FACTOR_ID);
    const token = await user.getIdTokenResult();
    return { enrolled, signedInWithTotp: token.signInSecondFactor === TotpMultiFactorGenerator.FACTOR_ID, email: user.email };
  },
  startTotpEnrollment: async (password) => {
    const user = currentUser();
    // Volver a pedir la contraseña impide que una sesión robada inscriba su propio factor y evita
    // `auth/requires-recent-login` al pedir la sesión de inscripción.
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? '', password));
    const session = await multiFactor(user).getSession();
    return TotpMultiFactorGenerator.generateSecret(session);
  },
  finishTotpEnrollment: async (secret, code) => {
    const assertion = TotpMultiFactorGenerator.assertionForEnrollment(secret as TotpSecret, code);
    await multiFactor(currentUser()).enroll(assertion, TOTP_DISPLAY_NAME);
  },
};

export const AuthServiceContext = createContext<AuthService>(firebaseAuthService);

export function useAuthService(): AuthService {
  return useContext(AuthServiceContext);
}

/** Código de error de Firebase Auth (`auth/...`), si el error lo trae. */
export function authCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
}
