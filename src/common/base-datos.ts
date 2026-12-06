import { readFileSync } from 'fs';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const logger = new Logger('BaseDatos');

/**
 * SSL hacia la base (DigitalOcean lo exige). DB_SSL=true lo activa; con
 * DB_SSL_CA (ruta al ca-certificate.crt que da DigitalOcean) además se
 * verifica el certificado del servidor, que es lo recomendado.
 */
export function opcionesSsl(config: ConfigService) {
  if (config.get<string>('DB_SSL') !== 'true') return false;
  const rutaCa = config.get<string>('DB_SSL_CA');
  if (rutaCa) {
    return { ca: readFileSync(rutaCa, 'utf8'), rejectUnauthorized: true };
  }
  logger.warn(
    'DB_SSL=true sin DB_SSL_CA: conexión cifrada pero sin verificar el certificado del servidor',
  );
  return { rejectUnauthorized: false };
}

/**
 * Máximo de conexiones del pool (DB_POOL_MAX). La base compartida admite
 * pocas conexiones para los 7 backends: nunca dejar el valor por defecto
 * de TypeORM (10). En el hosting, login usa 2.
 */
export function maxPool(config: ConfigService) {
  const max = Number(config.get<string>('DB_POOL_MAX') ?? 10);
  return Number.isInteger(max) && max > 0 ? max : 10;
}
