import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { Usuario } from '../usuarios/entities/usuario.entity';
import { TokenSession, TipoCliente } from './entities/token-session.entity';
import { TokenRecuperacion } from './entities/token-recuperacion.entity';
import { LoginDto } from './dto/login.dto';
import {
  RecuperarDto,
  ResetPasswordDto,
  CambiarClaveDto,
} from './dto/recuperar.dto';
import { MailService } from '../mail/mail.service';
import { PermisosService } from './permisos.service';

const MAX_INTENTOS_FALLIDOS = 5;
const DURACION_TOKEN_RECUPERACION_MS = 15 * 60 * 1000; // 15 minutos
const MS_POR_DIA = 24 * 60 * 60 * 1000;

const sha256 = (valor: string) => crypto.createHash('sha256').update(valor).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(Usuario)
    private usuarioRepository: Repository<Usuario>,
    @InjectRepository(TokenSession)
    private tokenRepository: Repository<TokenSession>,
    @InjectRepository(TokenRecuperacion)
    private tokenRecuperacionRepository: Repository<TokenRecuperacion>,
    private jwtService: JwtService,
    private mailService: MailService,
    private configService: ConfigService,
    private permisosService: PermisosService,
    private dataSource: DataSource,
  ) {}

  /** Datos públicos del usuario (respuesta de login y de /auth/me). */
  private async perfilDe(usuario: Usuario) {
    return {
      id: usuario.id,
      cedula: usuario.cedula,
      nombres: usuario.nombres,
      apellidos: usuario.apellidos,
      correo: usuario.correo,
      telefono: usuario.telefono,
      rol: usuario.rol.nombre_rol,
      carrera: usuario.carrera
        ? { id: usuario.carrera.id, codigo: usuario.carrera.codigo, nombre: usuario.carrera.nombre }
        : null,
      permisos: await this.permisosService.codigos(usuario.id),
      permisos_detalle: await this.permisosService.detalle(usuario.id),
    };
  }

  /**
   * Perfil actualizado desde la base (no desde el token): si un docente
   * delega o quita un permiso, el menú lo refleja al recargar.
   */
  async perfil(usuarioId: number, cliente: TipoCliente) {
    const usuario = await this.usuarioRepository.findOne({ where: { id: usuarioId } });
    if (!usuario || !usuario.activo) throw new UnauthorizedException('Sesión inválida');
    // `sub` se mantiene por compatibilidad con los clientes que ya lo usan.
    return { sub: usuario.id, cliente, ...(await this.perfilDe(usuario)) };
  }

  /**
   * Emite los tokens de una sesión y la guarda en `token_session`.
   *
   *  - web:   solo access_token (JWT_EXPIRES_IN, por defecto 24h).
   *  - movil: access_token corto (JWT_MOVIL_EXPIRES_IN, por defecto 1h) +
   *           refresh_token (REFRESH_MOVIL_DIAS, por defecto 30) para
   *           renovar la sesión sin volver a pedir la contraseña.
   *
   * Si se pasa `sesion`, se actualiza esa misma fila (rotación en /refresh).
   */
  private async emitirSesion(
    usuario: Usuario,
    cliente: TipoCliente,
    dispositivo: string | null,
    sesion?: TokenSession,
    sesiones: Repository<TokenSession> = this.tokenRepository,
  ) {
    const esMovil = cliente === 'movil';
    const payload = {
      sub: usuario.id,
      cedula: usuario.cedula,
      correo: usuario.correo,
      nombres: usuario.nombres,
      apellidos: usuario.apellidos,
      rol: usuario.rol.nombre_rol,
      carrera: usuario.carrera?.codigo ?? null,
      // Los permisos NO van en el token (cambian cuando un docente delega o
      // quita uno): vienen en la respuesta del login y en GET /auth/me.
      cliente,
      // Id único: dos tokens emitidos en el mismo segundo nunca son iguales.
      jti: crypto.randomUUID(),
    };

    const opciones: JwtSignOptions = esMovil
      ? {
          expiresIn: (this.configService.get<string>('JWT_MOVIL_EXPIRES_IN') ??
            '1h') as JwtSignOptions['expiresIn'],
        }
      : {};
    const access_token = this.jwtService.sign(payload, opciones);
    const { exp } = this.jwtService.decode<{ exp: number }>(access_token);
    const expiraAcceso = new Date(exp * 1000);

    let refresh_token: string | undefined;
    let refreshExpira: Date | null = null;
    if (esMovil) {
      const dias = Number(this.configService.get<string>('REFRESH_MOVIL_DIAS') ?? 30);
      refresh_token = crypto.randomBytes(48).toString('base64url');
      refreshExpira = new Date(Date.now() + dias * MS_POR_DIA);
    }

    await sesiones.save({
      ...(sesion ? { id: sesion.id } : {}),
      usuario,
      cliente,
      dispositivo,
      token_string: access_token,
      // La sesión vive lo que dure el refresh token (móvil) o el JWT (web).
      fecha_expiracion: refreshExpira ?? expiraAcceso,
      refresh_hash: refresh_token ? sha256(refresh_token) : null,
      refresh_expira: refreshExpira,
    });

    const segundosHasta = (fecha: Date) => Math.floor((fecha.getTime() - Date.now()) / 1000);
    return {
      access_token,
      token_type: 'Bearer',
      expires_in: segundosHasta(expiraAcceso),
      ...(refresh_token && refreshExpira
        ? { refresh_token, refresh_expires_in: segundosHasta(refreshExpira) }
        : {}),
    };
  }

  /** El formulario pide "RUC" (13 dígitos); internamente se usa la cédula (10). */
  private extraerCedula(ruc: string): string {
    return ruc.length === 13 ? ruc.substring(0, 10) : ruc;
  }

  async login(loginDto: LoginDto) {
    const cedula = this.extraerCedula(loginDto.ruc);

    const usuario = await this.usuarioRepository.findOne({
      where: { cedula },
      relations: ['rol'],
    });

    if (!usuario) throw new UnauthorizedException('Credenciales inválidas');
    if (!usuario.activo) {
      throw new UnauthorizedException(
        'Cuenta desactivada. Contacta a un administrador o recupera tu contraseña.',
      );
    }

    const passwordValido = await bcrypt.compare(
      loginDto.password,
      usuario.password_hash,
    );

    if (!passwordValido) {
      usuario.intentos_fallidos += 1;
      if (usuario.intentos_fallidos >= MAX_INTENTOS_FALLIDOS) {
        usuario.activo = false;
      }
      await this.usuarioRepository.save(usuario);
      throw new UnauthorizedException(
        usuario.activo
          ? 'Credenciales inválidas'
          : 'Cuenta bloqueada por múltiples intentos fallidos. Recupera tu contraseña para reactivarla.',
      );
    }

    usuario.intentos_fallidos = 0;
    await this.usuarioRepository.save(usuario);

    // Una sesión activa por tipo de cliente: entrar desde el celular no
    // cierra la sesión web (y viceversa), pero un segundo login web sí
    // reemplaza al anterior.
    //
    // Se hace en una transacción que bloquea la fila del usuario: si llegan
    // dos logins a la vez (doble toque en la app, efecto ejecutado dos veces),
    // el segundo espera al primero y lo reemplaza, en vez de dejar dos
    // sesiones guardadas.
    const cliente = loginDto.cliente ?? 'web';
    const tokens = await this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT 1 FROM "usuarios" WHERE "id" = $1 FOR UPDATE', [usuario.id]);
      const sesiones = manager.getRepository(TokenSession);
      await sesiones.delete({ usuario: { id: usuario.id }, cliente });
      return this.emitirSesion(usuario, cliente, loginDto.dispositivo ?? null, undefined, sesiones);
    });

    return {
      ...tokens,
      cliente,
      debe_cambiar_clave: usuario.debeCambiarClave,
      usuario: await this.perfilDe(usuario),
    };
  }

  /** Renueva la sesión móvil con el refresh token (rotación: el anterior deja de servir). */
  async refrescar(refreshToken: string) {
    const sesion = await this.tokenRepository.findOne({
      where: { refresh_hash: sha256(refreshToken) },
      relations: ['usuario', 'usuario.rol', 'usuario.carrera'],
    });

    if (!sesion || !sesion.refresh_expira || sesion.refresh_expira < new Date()) {
      if (sesion) await this.tokenRepository.delete({ id: sesion.id });
      throw new UnauthorizedException('Sesión expirada, inicia sesión nuevamente');
    }

    if (!sesion.usuario.activo) {
      await this.tokenRepository.delete({ id: sesion.id });
      throw new UnauthorizedException('Cuenta desactivada');
    }

    // Se vuelve a leer el usuario, así un cambio de rol se refleja al renovar.
    return this.emitirSesion(sesion.usuario, sesion.cliente, sesion.dispositivo, sesion);
  }

  async logout(tokenRecibido: string) {
    const tokenLimpio = tokenRecibido
      ? tokenRecibido.replace('Bearer ', '').trim()
      : '';
    if (tokenLimpio) {
      await this.tokenRepository.delete({ token_string: tokenLimpio });
    }
    return { success: true };
  }

  async solicitarRecuperacion(recuperarDto: RecuperarDto) {
    const usuario = await this.usuarioRepository.findOne({
      where: { correo: recuperarDto.correo },
    });

    // Por seguridad, no revelamos si el correo existe o no en el sistema.
    if (usuario && usuario.activo) {
      await this.tokenRecuperacionRepository.delete({
        usuario: { id: usuario.id },
      });

      const token = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

      await this.tokenRecuperacionRepository.save({
        usuario,
        token_hash: tokenHash,
        expira_en: new Date(Date.now() + DURACION_TOKEN_RECUPERACION_MS),
        utilizado: false,
      });

      await this.mailService.enviarRecuperacion(
        usuario.correo,
        token,
        usuario.nombres,
      );
    }

    return {
      success: true,
      message:
        'Si el correo está registrado, recibirás un enlace de recuperación en unos minutos.',
    };
  }

  async verificarTokenRecuperacion(token: string) {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const tokenRec = await this.tokenRecuperacionRepository.findOne({
      where: { token_hash: tokenHash, utilizado: false },
    });

    if (!tokenRec) throw new BadRequestException('Token inválido');

    if (tokenRec.expira_en < new Date()) {
      await this.tokenRecuperacionRepository.delete(tokenRec.id);
      throw new BadRequestException('El enlace ha expirado');
    }

    return { valido: true };
  }

  async resetPassword(resetDto: ResetPasswordDto) {
    const tokenHash = crypto
      .createHash('sha256')
      .update(resetDto.token)
      .digest('hex');

    const tokenRec = await this.tokenRecuperacionRepository.findOne({
      where: { token_hash: tokenHash, utilizado: false },
      relations: ['usuario'],
    });

    if (!tokenRec) throw new BadRequestException('Token inválido');

    if (tokenRec.expira_en < new Date()) {
      await this.tokenRecuperacionRepository.delete(tokenRec.id);
      throw new BadRequestException('El enlace ha expirado, solicita uno nuevo');
    }

    tokenRec.usuario.password_hash = await bcrypt.hash(
      resetDto.newPassword,
      10,
    );
    tokenRec.usuario.activo = true;
    tokenRec.usuario.intentos_fallidos = 0;
    tokenRec.usuario.debeCambiarClave = false;

    await this.usuarioRepository.save(tokenRec.usuario);
    await this.tokenRecuperacionRepository.delete(tokenRec.id);
    // Cerramos cualquier sesión activa por seguridad.
    await this.tokenRepository.delete({ usuario: { id: tokenRec.usuario.id } });

    return { success: true, message: 'Contraseña actualizada correctamente' };
  }

  async cambiarClave(usuarioId: number, dto: CambiarClaveDto) {
    const usuario = await this.usuarioRepository.findOne({
      where: { id: usuarioId },
    });
    if (!usuario) throw new NotFoundException('Usuario no encontrado');

    usuario.password_hash = await bcrypt.hash(dto.nuevaClave, 10);
    usuario.activo = true;
    usuario.intentos_fallidos = 0;
    usuario.debeCambiarClave = false;

    await this.usuarioRepository.save(usuario);

    return { success: true, message: 'Contraseña actualizada con éxito' };
  }
}
