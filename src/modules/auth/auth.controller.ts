import {
  Controller,
  Post,
  Body,
  UseGuards,
  Req,
  Get,
  Param,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto, RefreshDto } from './dto/login.dto';
import {
  RecuperarDto,
  ResetPasswordDto,
  CambiarClaveDto,
} from './dto/recuperar.dto';
import { JwtGuard } from './guards/jwt.guard';

interface RequestConUsuario extends Request {
  user?: {
    sub?: number;
    cedula?: string;
    correo?: string;
    nombres?: string;
    apellidos?: string;
    rol?: string;
    cliente?: string;
  };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('login')
  login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  // Solo apps móviles: canjea el refresh_token por tokens nuevos.
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('refresh')
  refrescar(@Body() dto: RefreshDto) {
    return this.authService.refrescar(dto.refresh_token);
  }

  // Sin límite por IP: los demás backends del sistema (ej. backend-estudiantes)
  // validan aquí cada petición de sus usuarios desde una misma IP. Igual exige
  // un token válido.
  @SkipThrottle()
  @UseGuards(JwtGuard)
  @Get('me')
  perfil(@Req() req: RequestConUsuario) {
    // Perfil, carrera y permisos actuales (leídos de la base, no del token).
    return this.authService.perfil(
      req.user!.sub!,
      req.user?.cliente === 'movil' ? 'movil' : 'web',
    );
  }

  @UseGuards(JwtGuard)
  @Post('logout')
  async logout(@Req() req: Request) {
    const authHeader = req.headers['authorization'] as string;
    return this.authService.logout(authHeader);
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('recuperar')
  solicitarRecuperacion(@Body() recuperarDto: RecuperarDto) {
    return this.authService.solicitarRecuperacion(recuperarDto);
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Get('verificar-token/:token')
  verificarToken(@Param('token') token: string) {
    return this.authService.verificarTokenRecuperacion(token);
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('reset-password')
  resetPassword(@Body() resetDto: ResetPasswordDto) {
    return this.authService.resetPassword(resetDto);
  }

  // Primer ingreso: envía el código de verificación al correo del usuario.
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @UseGuards(JwtGuard)
  @Post('verificacion/enviar')
  enviarCodigoVerificacion(@Req() req: RequestConUsuario) {
    const usuarioId = req.user?.sub;
    if (!usuarioId) {
      throw new UnauthorizedException('No se pudo identificar al usuario');
    }
    return this.authService.enviarCodigoVerificacion(usuarioId);
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @UseGuards(JwtGuard)
  @Post('cambiar-clave')
  async cambiarClave(
    @Req() req: RequestConUsuario,
    @Body() dto: CambiarClaveDto,
  ) {
    const usuarioId = req.user?.sub;
    const token = req.headers.authorization?.split(' ')[1];
    if (!usuarioId || !token) {
      throw new UnauthorizedException('No se pudo identificar al usuario');
    }
    return this.authService.cambiarClave(usuarioId, token, dto);
  }
}
