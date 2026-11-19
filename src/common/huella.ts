import * as crypto from 'crypto';

/** SHA-256 en hexadecimal. */
export const sha256 = (valor: string) =>
  crypto.createHash('sha256').update(valor).digest('hex');

/**
 * Huella del access token que se guarda en token_session.token_string.
 * La tabla nunca guarda el token tal cual: si alguien la copiara, no podría
 * usar esas sesiones (igual que con los tokens de recuperación).
 */
export const huellaToken = (token: string) => sha256(token);
