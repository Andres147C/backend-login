import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { SkipThrottle } from '@nestjs/throttler';
import { JwtGuard } from '../auth/guards/jwt.guard';
import { NotificacionesService } from './notificaciones.service';

interface RequestConUsuario extends Request {
  user?: { sub?: number };
}

/** Campanita del panel: cada usuario solo ve y marca sus propias notificaciones. */
@UseGuards(JwtGuard)
@Controller('notificaciones')
export class NotificacionesController {
  constructor(private readonly servicio: NotificacionesService) {}

  // El panel la consulta cada cierto tiempo: no cuenta para el límite por IP.
  @SkipThrottle()
  @Get()
  listar(@Req() req: RequestConUsuario) {
    return this.servicio.listar(req.user!.sub!);
  }

  @Patch('leidas')
  marcarTodas(@Req() req: RequestConUsuario) {
    return this.servicio.marcarTodasLeidas(req.user!.sub!);
  }

  @Patch(':id/leida')
  marcarLeida(
    @Req() req: RequestConUsuario,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.servicio.marcarLeida(req.user!.sub!, id);
  }
}
