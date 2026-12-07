import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PermisosService } from '../permisos.service';
import type { JwtPayload } from '../strategies/jwt.strategy';

export const PERMISOS_KEY = 'permisos';

/**
 * Exige que el usuario tenga TODOS los permisos indicados.
 *
 *   @UseGuards(JwtGuard, PermisosGuard)
 *   @RequierePermisos('POST_COSECHA')
 *   registrarCosecha() { ... }
 *
 * Consulta la base en cada petición (no el token), así un permiso quitado
 * deja de funcionar de inmediato.
 */
export const RequierePermisos = (...permisos: string[]) =>
  SetMetadata(PERMISOS_KEY, permisos);

@Injectable()
export class PermisosGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permisosService: PermisosService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requeridos = this.reflector.getAllAndOverride<string[]>(
      PERMISOS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requeridos?.length) return true;

    const { user } = context
      .switchToHttp()
      .getRequest<Request & { user?: JwtPayload }>();
    if (!user)
      throw new ForbiddenException(
        'No tienes permisos para realizar esta acción',
      );
    const tiene = new Set(await this.permisosService.codigos(user.sub));
    if (!requeridos.every((p) => tiene.has(p))) {
      throw new ForbiddenException(
        'No tienes permisos para realizar esta acción',
      );
    }
    return true;
  }
}
