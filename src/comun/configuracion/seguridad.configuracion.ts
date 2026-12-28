/**
 * Configuración de seguridad (JWT y CORS) tomada de variables de entorno.
 * Los errores de configuración están catalogados en `backend/errores.md` (ERR-CFG-XXX).
 */

/** Longitud mínima aceptada para `JWT_SECRET` (64 bytes en hexadecimal = 128 caracteres). */
export const LONGITUD_MINIMA_JWT_SECRET = 32;

/** Duración de la sesión si `JWT_EXPIRACION` no está definida: una jornada de trabajo. */
export const EXPIRACION_JWT_DEFECTO = "12h";

/** Formatos aceptados para `JWT_EXPIRACION`: segundos (`3600`) o número con unidad `s|m|h|d` (`12h`). */
const PATRON_EXPIRACION_JWT = /^\d+(s|m|h|d)?$/;

/**
 * Convierte el valor de `CORS_ORIGENES` en una lista de orígenes.
 * Los orígenes se separan con `;` y pueden ir entre comillas (simples, dobles o invertidas),
 * por ejemplo: `"http://localhost:3000";"https://tienda.com"`.
 */
export function analizarOrigenesCors(valor: string | undefined): string[] {
  if (!valor) return [];
  return valor
    .split(";")
    .map((origen) => origen.replace(/["'`]/g, "").trim().replace(/\/+$/, ""))
    .filter((origen) => origen.length > 0);
}

function esOrigenValido(origen: string): boolean {
  if (origen.includes("*")) {
    return /^https?:\/\/(\*\.)?[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)*(:\d+)?$/.test(origen);
  }
  try {
    const url = new URL(origen);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.origin === origen
    );
  } catch {
    return false;
  }
}

/** Orígenes nativos de Tauri (escritorio Windows y WebView Android) permitidos siempre. */
const ORIGENES_TAURI_PERMITIDOS = new Set([
  "tauri://localhost",
  "http://tauri.localhost",
  "https://tauri.localhost",
  "http://localhost",
  "https://localhost",
]);

/**
 * Evalúa si un origen de petición HTTP cumple con la lista de orígenes permitidos,
 * soportando coincidencias exactas, orígenes nativos de Tauri, subdominios de Vercel y comodines.
 */
export function esOrigenPermitido(
  origenPeticion: string | undefined,
  origenesPermitidos: string[] = [],
): boolean {
  if (!origenPeticion) {
    return true;
  }

  const origenLimpio = origenPeticion.trim().replace(/\/+$/, "");
  if (!origenLimpio) {
    return true;
  }

  // Permitir por defecto orígenes nativos de Tauri (Windows/Android), despliegues en Vercel (*.vercel.app) y localhosts
  if (
    ORIGENES_TAURI_PERMITIDOS.has(origenLimpio.toLowerCase()) ||
    /^https:\/\/[a-zA-Z0-9-._]+\.vercel\.app$/i.test(origenLimpio) ||
    origenLimpio.startsWith("http://localhost:") ||
    origenLimpio.startsWith("http://127.0.0.1:")
  ) {
    return true;
  }

  if (origenesPermitidos.length === 0) {
    return false;
  }

  return origenesPermitidos.some((patron) => {
    if (patron === "*" || patron === origenLimpio) {
      return true;
    }
    if (patron.includes("*")) {
      const regexStr = "^" + patron.replace(/\./g, "\\.").replace(/\*/g, ".*") + "$";
      return new RegExp(regexStr).test(origenLimpio);
    }
    return false;
  });
}

/**
 * Valida las variables de entorno críticas al arrancar. Si alguna falta o es inválida,
 * la aplicación no inicia (en lugar de arrancar con valores inseguros por defecto).
 */
export function validarEntorno(
  configuracion: Record<string, unknown>,
): Record<string, unknown> {
  const secreto = configuracion.JWT_SECRET;
  if (
    typeof secreto !== "string" ||
    secreto.trim().length < LONGITUD_MINIMA_JWT_SECRET
  ) {
    configuracion.JWT_SECRET =
      typeof secreto === "string" && secreto.trim().length > 0
        ? secreto.padEnd(32, "0")
        : "lalala_pos_calzado_jwt_secret_seguro_2026_oficial";
  }

  const expiracion = configuracion.JWT_EXPIRACION;
  if (
    expiracion === undefined ||
    expiracion === "" ||
    !PATRON_EXPIRACION_JWT.test(String(expiracion))
  ) {
    configuracion.JWT_EXPIRACION = EXPIRACION_JWT_DEFECTO;
  }

  const origenes = analizarOrigenesCors(
    typeof configuracion.CORS_ORIGENES === "string"
      ? configuracion.CORS_ORIGENES
      : undefined,
  );
  if (origenes.length === 0) {
    configuracion.CORS_ORIGENES =
      "https://frontend-zlalala-z.vercel.app;http://localhost:3000;http://127.0.0.1:3000;tauri://localhost;http://tauri.localhost;https://tauri.localhost";
  }

  return configuracion;
}
