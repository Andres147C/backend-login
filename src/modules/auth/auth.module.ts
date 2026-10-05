import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { JwtModule, JwtSignOptions } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtGuard } from './guards/jwt.guard';
import { MailModule } from '../mail/mail.module';
import { TokenSession } from './models/token-session.model';
import { TokenRecuperacion } from './models/token-recuperacion.model';
import { Usuario } from '../usuarios/models/usuario.model';
import { Carrera } from '../carreras/models/carrera.model';
import { Rol } from '../roles/models/rol.model';
import { PermisosService } from './permisos.service';
import { PermisosGuard } from './guards/permisos.guard';

@Module({
  imports: [
    PassportModule,
    ConfigModule,
    MailModule,
    SequelizeModule.forFeature([TokenSession, TokenRecuperacion, Usuario, Rol, Carrera]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: {
          // El valor viene de .env como string genérico; @nestjs/jwt espera
          // el tipo literal `StringValue` de la librería `ms` (ej: '24h').
          expiresIn: (configService.get<string>('JWT_EXPIRES_IN') ??
            '24h') as JwtSignOptions['expiresIn'],
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, JwtGuard, PermisosService, PermisosGuard],
  exports: [JwtGuard, PermisosGuard, PermisosService, JwtModule, PassportModule, SequelizeModule],
})
export class AuthModule {}
