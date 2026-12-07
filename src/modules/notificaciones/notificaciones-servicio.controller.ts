import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { ClaveServicioGuard } from './clave-servicio.guard';
import { EnviarNotificacionDto } from './dto/enviar-notificacion.dto';
import { NotificacionesService } from './notificaciones.service';

/**
 * Entrada común para que CUALQUIER módulo del sistema mande avisos a la
 * campanita del panel (menú compartido de frontend-login). La llaman los
 * backends de los módulos, servidor a servidor, con la cabecera
 * X-Clave-Servicio. Guía: NOTIFICACIONES.md.
 */
@UseGuards(ClaveServicioGuard)
@Controller('notificaciones')
export class NotificacionesServicioController {
  constructor(private readonly servicio: NotificacionesService) {}

  // Protegida por clave: los backends suelen salir por la misma IP y no deben
  // gastarse el límite por IP de los usuarios.
  @SkipThrottle()
  @Post('enviar')
  @HttpCode(201)
  enviar(@Body() dto: EnviarNotificacionDto) {
    return this.servicio.enviar(dto);
  }
}
