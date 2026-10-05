import {
  Injectable,
  UnauthorizedException,
  ExecutionContext,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { InjectModel } from '@nestjs/sequelize';
import { TokenSession } from '../models/token-session.model';

/**
 * Además de validar la firma del JWT, verifica que la sesión siga activa en
 * `token_session` (se borra al cerrar sesión, al desactivar al usuario o al
 * iniciar otra sesión del mismo tipo de cliente).
 */
@Injectable()
export class JwtGuard extends AuthGuard('jwt') {
  constructor(
    @InjectModel(TokenSession)
    private tokenSessionModel: typeof TokenSession,
  ) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    await super.canActivate(context);
    const request = context.switchToHttp().getRequest();
    const token = request.headers.authorization?.split(' ')[1];
    if (!token) throw new UnauthorizedException('Token inválido o expirado');

    const sesion = await this.tokenSessionModel.findOne({
      where: { token_string: token },
    });
    if (!sesion) {
      throw new UnauthorizedException('Sesión cerrada, inicie sesión nuevamente');
    }
    if (sesion.fecha_expiracion < new Date()) {
      await sesion.destroy();
      throw new UnauthorizedException('Sesión expirada, inicie sesión nuevamente');
    }

    return true;
  }

  handleRequest<TUser = unknown>(err: unknown, user: unknown): TUser {
    if (err || !user) throw new UnauthorizedException('Token inválido o expirado');
    return user as TUser;
  }
}
