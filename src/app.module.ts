import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule } from './modules/auth/auth.module';
import { NotificacionesModule } from './modules/notificaciones/notificaciones.module';
import { AppController } from './app.controller';
import { maxPool, opcionesSsl } from './common/base-datos';
import { AppService } from './app.service';

@Module({
  controllers: [AppController],
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),

    // Rate limiting general (100 peticiones por minuto)
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60000, limit: 100 }],
      // Lo ve el usuario en el login (web y móvil): en español, sin jerga.
      errorMessage:
        'Demasiados intentos. Espera un minuto y vuelve a intentarlo.',
    }),

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        // Esquema administrado por las migraciones del proyecto /database.
        type: 'postgres',
        host: configService.get<string>('DB_HOST'),
        port: configService.get<number>('DB_PORT'),
        username: configService.get<string>('DB_USERNAME'),
        password: configService.get<string>('DB_PASSWORD'),
        database: configService.get<string>('DB_NAME'),
        ssl: opcionesSsl(configService),
        extra: {
          max: maxPool(configService),
          // Suelta las conexiones que no se usan, para no acaparar la base.
          idleTimeoutMillis: 10000,
        },
        entities: [__dirname + '/**/*.entity{.ts,.js}'],
        synchronize: false,
      }),
      inject: [ConfigService],
    }),

    // La configuración del correo (MailerModule) vive dentro de MailModule,
    // que la exporta para que AuthModule pueda usar MailService.
    AuthModule,
    NotificacionesModule,
  ],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
