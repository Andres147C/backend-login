import {
  Injectable,
  UnauthorizedException,
  ExecutionContext,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Request } from 'express';
import { TokenSession } from '../entities/token-session.entity';
import { huellaToken } from '../../../common/huella';

@Injectable()
export class JwtGuard extends AuthGuard('jwt') {
  constructor(
    @InjectRepository(TokenSession)
    private tokenRepository: Repository<TokenSession>,
  ) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    await super.canActivate(context);
    const request = context.switchToHttp().getRequest<Request>();
    const token = request.headers.authorization?.split(' ')[1];
    if (!token) throw new UnauthorizedException('Token inválido o expirado');

    const sesion = await this.tokenRepository.findOne({
      where: { token_string: huellaToken(token) },
      relations: ['usuario'],
    });
    if (!sesion) {
      throw new UnauthorizedException(
        'Sesión cerrada, inicie sesión nuevamente',
      );
    }
    if (sesion.fecha_expiracion < new Date()) {
      await this.tokenRepository.delete({ id: sesion.id });
      throw new UnauthorizedException(
        'Sesión expirada, inicie sesión nuevamente',
      );
    }
    // Una cuenta desactivada o bloqueada pierde la sesión de inmediato.
    if (!sesion.usuario?.activo) {
      await this.tokenRepository.delete({ id: sesion.id });
      throw new UnauthorizedException('Cuenta desactivada');
    }

    return true;
  }

  handleRequest<TUser = unknown>(err: unknown, user: unknown): TUser {
    if (err || !user)
      throw new UnauthorizedException('Token inválido o expirado');
    return user as TUser;
  }
}
