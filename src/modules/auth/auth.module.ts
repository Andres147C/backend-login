import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule, JwtSignOptions } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtGuard } from './guards/jwt.guard';
import { MailModule } from '../mail/mail.module';
import { TokenSession } from './entities/token-session.entity';
import { TokenRecuperacion } from './entities/token-recuperacion.entity';
import { CodigoVerificacion } from './entities/codigo-verificacion.entity';
import { Usuario } from '../usuarios/entities/usuario.entity';
import { Carrera } from '../carreras/entities/carrera.entity';
import { PermisosService } from './permisos.service';
import { PermisosGuard } from './guards/permisos.guard';

@Module({
  imports: [
    PassportModule,
    ConfigModule,
    MailModule,
    TypeOrmModule.forFeature([
      TokenSession,
      TokenRecuperacion,
      CodigoVerificacion,
      Usuario,
      Carrera,
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('JWT_SECRET'),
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
  providers: [
    AuthService,
    JwtStrategy,
    JwtGuard,
    PermisosService,
    PermisosGuard,
  ],
  exports: [
    JwtGuard,
    PermisosGuard,
    PermisosService,
    JwtModule,
    PassportModule,
    TypeOrmModule,
  ],
})
export class AuthModule {}
