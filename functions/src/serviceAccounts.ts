// Sin spec (análisis de seguridad del 29-11-2026): cada función corre con su propia cuenta de servicio, con los roles justos,
// en lugar de la cuenta de cómputo por defecto (que tiene `editor`). `api` está expuesta a internet: no puede importar la base
// ni borrar en Storage. Los roles se dan con `gcloud` (ver `docs/operacion.md`, «Cuentas de servicio»). Van con el correo
// completo: el atajo `nombre@` necesita el proyecto al importar y rompe las pruebas.
export const SERVICE_ACCOUNTS = {
  /** `datastore.user`, `firebaseauth.admin` y `secretmanager.secretAccessor` solo sobre `IP_HASH_SALT`. */
  api: 'fn-api@apicca-com.iam.gserviceaccount.com',
  /** `datastore.user`. */
  amendmentCloser: 'fn-propuestas@apicca-com.iam.gserviceaccount.com',
  /** `storage.objectUser` solo sobre el bucket de Storage. */
  storageSweep: 'fn-barrido@apicca-com.iam.gserviceaccount.com',
  /** `datastore.importExportAdmin`; escribe en el bucket de respaldos el agente de servicio de Firestore. */
  firestoreBackup: 'fn-respaldo@apicca-com.iam.gserviceaccount.com',
} as const;
