/**
 * Correos autorizados para entrar al panel de redaccion de PatriaCR.
 *
 * El sitio usa el inicio de sesion de Manus, asi que no se administran
 * contrasenas: basta con que la persona entre con su cuenta de Google usando
 * uno de estos correos y queda promovida a `admin` automaticamente en su
 * primer ingreso. Para retirar el acceso, se quita el correo de esta lista y
 * se baja su fila a `user` en la base de datos.
 */
export const EDITOR_EMAILS = [
  "diegommacr@gmail.com",
  "ntpa0218@gmail.com",
] as const;

/** Normaliza un correo para comparar sin sorpresas de mayusculas o espacios. */
export const normalizeEmail = (email: string | null | undefined): string =>
  (email ?? "").trim().toLowerCase();

/** Indica si el correo pertenece a la lista de editores autorizados. */
export const isEditorEmail = (email: string | null | undefined): boolean => {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  return (EDITOR_EMAILS as readonly string[]).some(
    allowed => allowed.toLowerCase() === normalized
  );
};
