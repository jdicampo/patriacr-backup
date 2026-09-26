/** Normaliza un correo para comparar y guardar sin sorpresas de mayúsculas o espacios. */
export const normalizeEmail = (email: string | null | undefined): string =>
  (email ?? "").trim().toLowerCase();
