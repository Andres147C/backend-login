import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Notificacion } from './notificacion.entity';
import { NotificacionesController } from './notificaciones.controller';
import { NotificacionesServicioController } from './notificaciones-servicio.controller';
import { ClaveServicioGuard } from './clave-servicio.guard';
import { NotificacionesService } from './notificaciones.service';

@Module({
  // AuthModule exporta JwtGuard y el repositorio de sesiones que usa.
  imports: [AuthModule, TypeOrmModule.forFeature([Notificacion])],
  controllers: [NotificacionesController, NotificacionesServicioController],
  providers: [NotificacionesService, ClaveServicioGuard],
})
export class NotificacionesModule {}
