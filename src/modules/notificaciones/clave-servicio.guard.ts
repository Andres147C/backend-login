import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'crypto';
import type { Request } from 'express';

/** Cabecera con la que los backends de los módulos se identifican. */
export const CABECERA_CLAVE_SERVICIO = 'x-clave-servicio';

const huella = (texto: string) => createHash('sha256').update(texto).digest();

/**
 * Solo deja pasar a los backends del sistema (no a navegadores ni usuarios):
 * exigen la clave compartida NOTIFICACIONES_CLAVE_SERVICIO del .env.
 * Sin esa variable configurada, el envío de notificaciones queda apagado.
 */
@Injectable()
export class ClaveServicioGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const esperada = this.config.get<string>('NOTIFICACIONES_CLAVE_SERVICIO');
    if (!esperada || esperada.length < 24) {
      throw new ServiceUnavailableException(
        'El envío de notificaciones no está configurado en backend-login',
      );
    }
    const recibida = context
      .switchToHttp()
      .getRequest<Request>()
      .header(CABECERA_CLAVE_SERVICIO);
    // Se comparan las huellas (mismo largo) en tiempo constante.
    if (!recibida || !timingSafeEqual(huella(recibida), huella(esperada))) {
      throw new UnauthorizedException('Clave de servicio inválida');
    }
    return true;
  }
}
