import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { Usuario } from '../usuarios/entities/usuario.entity';
import { TokenSession, TipoCliente } from './entities/token-session.entity';
import { TokenRecuperacion } from './entities/token-recuperacion.entity';
import { CodigoVerificacion } from './entities/codigo-verificacion.entity';
import { LoginDto } from './dto/login.dto';
import {
  RecuperarDto,
  ResetPasswordDto,
  CambiarClaveDto,
} from './dto/recuperar.dto';
import { MailService } from '../mail/mail.service';
import { PermisosService } from './permisos.service';
import { huellaToken, sha256 } from '../../common/huella';

const MAX_INTENTOS_FALLIDOS = 5;
const DURACION_TOKEN_RECUPERACION_MS = 15 * 60 * 1000; // 15 minutos
const MS_POR_DIA = 24 * 60 * 60 * 1000;
const DURACION_CODIGO_MS = 15 * 60 * 1000; // 15 minutos
const ESPERA_REENVIO_MS = 60 * 1000; // un código nuevo cada minuto como máximo
const MAX_INTENTOS_CODIGO = 5;

// Hash bcrypt de relleno: se compara cuando el usuario no existe para que la
// respuesta tarde lo mismo y no revele qué correos están registrados.
const HASH_FALSO = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 10);

/**
 * Una cuenta inactiva puede estarlo por dos motivos:
 *  - bloqueada por intentos fallidos (intentos_fallidos >= MAX): el propio
 *    usuario la reactiva recuperando su contraseña.
 *  - desactivada por un administrador/docente: solo ellos la reactivan.
 */
const estaBloqueadaPorIntentos = (usuario: Usuario) =>
  !usuario.activo && usuario.intentos_fallidos >= MAX_INTENTOS_FALLIDOS;

const puedeRecuperar = (usuario: Usuario) =>
  usuario.activo || estaBloqueadaPorIntentos(usuario);

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(Usuario)
    private usuarioRepository: Repository<Usuario>,
    @InjectRepository(TokenSession)
    private tokenRepository: Repository<TokenSession>,
    @InjectRepository(TokenRecuperacion)
    private tokenRecuperacionRepository: Repository<TokenRecuperacion>,
    @InjectRepository(CodigoVerificacion)
    private codigoRepository: Repository<CodigoVerificacion>,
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
        ? {
            id: usuario.carrera.id,
            codigo: usuario.carrera.codigo,
            nombre: usuario.carrera.nombre,
          }
        : null,
      permisos: await this.permisosService.codigos(usuario.id),
      permisos_detalle: await this.permisosService.detalle(usuario.id),
      debe_cambiar_clave: usuario.debeCambiarClave,
      correo_verificado: !!usuario.correoVerificadoAt,
    };
  }

  /**
   * Perfil actualizado desde la base (no desde el token): si un docente
   * delega o quita un permiso, el menú lo refleja al recargar.
   */
  async perfil(usuarioId: number, cliente: TipoCliente) {
    const usuario = await this.usuarioRepository.findOne({
      where: { id: usuarioId },
    });
    if (!usuario || !usuario.activo)
      throw new UnauthorizedException('Sesión inválida');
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
      const dias = Number(
        this.configService.get<string>('REFRESH_MOVIL_DIAS') ?? 30,
      );
      refresh_token = crypto.randomBytes(48).toString('base64url');
      refreshExpira = new Date(Date.now() + dias * MS_POR_DIA);
    }

    await sesiones.save({
      ...(sesion ? { id: sesion.id } : {}),
      usuario,
      cliente,
      dispositivo,
      // Solo la huella del token: la tabla no guarda tokens utilizables.
      token_string: huellaToken(access_token),
      // La sesión vive lo que dure el refresh token (móvil) o el JWT (web).
      fecha_expiracion: refreshExpira ?? expiraAcceso,
      refresh_hash: refresh_token ? sha256(refresh_token) : null,
      refresh_expira: refreshExpira,
    });

    const segundosHasta = (fecha: Date) =>
      Math.floor((fecha.getTime() - Date.now()) / 1000);
    return {
      access_token,
      token_type: 'Bearer',
      expires_in: segundosHasta(expiraAcceso),
      ...(refresh_token && refreshExpira
        ? { refresh_token, refresh_expires_in: segundosHasta(refreshExpira) }
        : {}),
    };
  }

  /** Busca por correo sin distinguir mayúsculas (los correos se guardan en minúsculas). */
  private buscarPorCorreo(correo: string) {
    return this.usuarioRepository
      .createQueryBuilder('u')
      .leftJoinAndSelect('u.rol', 'rol')
      .leftJoinAndSelect('u.carrera', 'carrera')
      .where('LOWER(u.correo) = :correo', {
        correo: correo.trim().toLowerCase(),
      })
      .getOne();
  }

  async login(loginDto: LoginDto) {
    const usuario = await this.buscarPorCorreo(loginDto.correo);

    const passwordValido = await bcrypt.compare(
      loginDto.password,
      usuario?.password_hash ?? HASH_FALSO,
    );

    if (!usuario) throw new UnauthorizedException('Credenciales inválidas');

    if (!usuario.activo) {
      // El estado de la cuenta solo se revela a quien conoce la contraseña.
      if (!passwordValido)
        throw new UnauthorizedException('Credenciales inválidas');
      throw new UnauthorizedException(
        estaBloqueadaPorIntentos(usuario)
          ? 'Cuenta bloqueada por múltiples intentos fallidos. Recupera tu contraseña para reactivarla.'
          : 'Cuenta desactivada. Contacta a un administrador o docente.',
      );
    }

    if (!passwordValido) {
      // Incremento atómico: dos intentos simultáneos cuentan como dos.
      await this.usuarioRepository.increment(
        { id: usuario.id },
        'intentos_fallidos',
        1,
      );
      await this.usuarioRepository
        .createQueryBuilder()
        .update(Usuario)
        .set({ activo: false })
        .where('id = :id AND intentos_fallidos >= :max', {
          id: usuario.id,
          max: MAX_INTENTOS_FALLIDOS,
        })
        .execute();
      const actual = await this.usuarioRepository.findOne({
        where: { id: usuario.id },
      });
      throw new UnauthorizedException(
        actual?.activo === false
          ? 'Cuenta bloqueada por múltiples intentos fallidos. Recupera tu contraseña para reactivarla.'
          : 'Credenciales inválidas',
      );
    }

    if (usuario.intentos_fallidos !== 0) {
      await this.usuarioRepository.update(
        { id: usuario.id },
        { intentos_fallidos: 0 },
      );
    }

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
      await manager.query(
        'SELECT 1 FROM "usuarios" WHERE "id" = $1 FOR UPDATE',
        [usuario.id],
      );
      const sesiones = manager.getRepository(TokenSession);
      await sesiones.delete({ usuario: { id: usuario.id }, cliente });
      return this.emitirSesion(
        usuario,
        cliente,
        loginDto.dispositivo ?? null,
        undefined,
        sesiones,
      );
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

    if (
      !sesion ||
      !sesion.refresh_expira ||
      sesion.refresh_expira < new Date()
    ) {
      if (sesion) await this.tokenRepository.delete({ id: sesion.id });
      throw new UnauthorizedException(
        'Sesión expirada, inicia sesión nuevamente',
      );
    }

    if (!sesion.usuario.activo) {
      await this.tokenRepository.delete({ id: sesion.id });
      throw new UnauthorizedException('Cuenta desactivada');
    }

    // Se vuelve a leer el usuario, así un cambio de rol se refleja al renovar.
    return this.emitirSesion(
      sesion.usuario,
      sesion.cliente,
      sesion.dispositivo,
      sesion,
    );
  }

  async logout(tokenRecibido: string) {
    const tokenLimpio = tokenRecibido
      ? tokenRecibido.replace('Bearer ', '').trim()
      : '';
    if (tokenLimpio) {
      await this.tokenRepository.delete({
        token_string: huellaToken(tokenLimpio),
      });
    }
    return { success: true };
  }

  async solicitarRecuperacion(recuperarDto: RecuperarDto) {
    const usuario = await this.buscarPorCorreo(recuperarDto.correo);

    // Por seguridad, no revelamos si el correo existe o no en el sistema:
    // misma respuesta y el correo se envía en segundo plano (si falla, solo
    // queda en el log; no cambia la respuesta ni su duración).
    // Las cuentas bloqueadas por intentos fallidos también pueden recuperar
    // su contraseña (es la forma de reactivarlas).
    if (usuario && puedeRecuperar(usuario)) {
      await this.tokenRecuperacionRepository.delete({
        usuario: { id: usuario.id },
      });

      const token = crypto.randomBytes(32).toString('hex');

      await this.tokenRecuperacionRepository.save({
        usuario,
        token_hash: sha256(token),
        expira_en: new Date(Date.now() + DURACION_TOKEN_RECUPERACION_MS),
        utilizado: false,
      });

      void this.mailService
        .enviarRecuperacion(usuario.correo, token, usuario.nombres)
        .catch(() => undefined); // MailService ya registra el error.
    }

    return {
      success: true,
      message:
        'Si el correo está registrado, recibirás un enlace de recuperación en unos minutos.',
    };
  }

  async verificarTokenRecuperacion(token: string) {
    const tokenRec = await this.tokenRecuperacionRepository.findOne({
      where: { token_hash: sha256(token), utilizado: false },
    });

    if (!tokenRec) throw new BadRequestException('Token inválido');

    if (tokenRec.expira_en < new Date()) {
      await this.tokenRecuperacionRepository.delete(tokenRec.id);
      throw new BadRequestException('El enlace ha expirado');
    }

    return { valido: true };
  }

  async resetPassword(resetDto: ResetPasswordDto) {
    const tokenRec = await this.tokenRecuperacionRepository.findOne({
      where: { token_hash: sha256(resetDto.token), utilizado: false },
      relations: ['usuario'],
    });

    if (!tokenRec) throw new BadRequestException('Token inválido');

    if (tokenRec.expira_en < new Date()) {
      await this.tokenRecuperacionRepository.delete(tokenRec.id);
      throw new BadRequestException(
        'El enlace ha expirado, solicita uno nuevo',
      );
    }

    const usuario = tokenRec.usuario;
    // Si un administrador desactivó la cuenta después de pedir el enlace, la
    // recuperación no la reactiva.
    if (!puedeRecuperar(usuario)) {
      await this.tokenRecuperacionRepository.delete(tokenRec.id);
      throw new BadRequestException(
        'Cuenta desactivada. Contacta a un administrador o docente.',
      );
    }

    usuario.password_hash = await bcrypt.hash(resetDto.newPassword, 10);
    usuario.activo = true;
    usuario.intentos_fallidos = 0;
    usuario.debeCambiarClave = false;
    // El enlace llegó a su correo: también prueba que el correo es suyo.
    usuario.correoVerificadoAt ??= new Date();

    await this.dataSource.transaction(async (manager) => {
      await manager.save(usuario);
      await manager.delete(TokenRecuperacion, { id: tokenRec.id });
      // Cerramos cualquier sesión activa por seguridad.
      await manager.delete(TokenSession, { usuario: { id: usuario.id } });
    });

    return { success: true, message: 'Contraseña actualizada correctamente' };
  }

  /**
   * Cambio de contraseña estando autenticado (primer ingreso o desde el
   * perfil). Exige la contraseña actual y cierra las demás sesiones.
   */
  async cambiarClave(
    usuarioId: number,
    tokenActual: string,
    dto: CambiarClaveDto,
  ) {
    const usuario = await this.usuarioRepository.findOne({
      where: { id: usuarioId },
    });
    if (!usuario) throw new NotFoundException('Usuario no encontrado');
    // Una cuenta desactivada o bloqueada no se reactiva desde aquí.
    if (!usuario.activo) throw new UnauthorizedException('Cuenta desactivada');

    if (!(await bcrypt.compare(dto.claveActual, usuario.password_hash))) {
      throw new BadRequestException('La contraseña actual no es correcta');
    }
    if (dto.claveActual === dto.nuevaClave) {
      throw new BadRequestException(
        'La nueva contraseña debe ser distinta de la actual',
      );
    }

    // Primer ingreso con el correo sin verificar: la contraseña temporal (la
    // cédula) no basta; hace falta el código que llegó a su correo.
    const pideCodigo = usuario.debeCambiarClave && !usuario.correoVerificadoAt;
    const codigo = pideCodigo
      ? await this.comprobarCodigo(usuario, dto.codigo)
      : null;

    usuario.password_hash = await bcrypt.hash(dto.nuevaClave, 10);
    usuario.intentos_fallidos = 0;
    usuario.debeCambiarClave = false;
    if (codigo) usuario.correoVerificadoAt = new Date();

    await this.dataSource.transaction(async (manager) => {
      await manager.save(usuario);
      if (codigo) await manager.delete(CodigoVerificacion, { id: codigo.id });
      // Se mantiene solo la sesión desde la que se cambió la clave.
      await manager.delete(TokenSession, {
        usuario: { id: usuario.id },
        token_string: Not(huellaToken(tokenActual)),
      });
    });

    return { success: true, message: 'Contraseña actualizada con éxito' };
  }

  // ------------------------------------------- verificación del correo

  /**
   * Envía un código de 6 dígitos al correo del usuario autenticado. Solo
   * aplica en el primer ingreso (contraseña temporal) con el correo sin
   * verificar; reemplaza el código anterior.
   */
  async enviarCodigoVerificacion(usuarioId: number) {
    const usuario = await this.usuarioRepository.findOne({
      where: { id: usuarioId },
    });
    if (!usuario || !usuario.activo)
      throw new UnauthorizedException('Sesión inválida');
    if (usuario.correoVerificadoAt) {
      return { verificado: true, correo: usuario.correo };
    }
    if (!usuario.debeCambiarClave) {
      throw new BadRequestException(
        'El código solo se pide en el primer ingreso',
      );
    }

    const anterior = await this.codigoRepository.findOne({
      where: { usuario: { id: usuario.id } },
    });
    if (anterior) {
      const espera =
        anterior.creado_at.getTime() + ESPERA_REENVIO_MS - Date.now();
      if (espera > 0) {
        throw new BadRequestException(
          `Espera ${Math.ceil(espera / 1000)} segundos para pedir otro código`,
        );
      }
      await this.codigoRepository.delete(anterior.id);
    }

    const codigo = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
    const guardado = await this.codigoRepository.save({
      usuario,
      correo: usuario.correo,
      codigo_hash: sha256(`${usuario.id}:${codigo}`),
      expira_en: new Date(Date.now() + DURACION_CODIGO_MS),
      intentos: 0,
    });

    try {
      await this.mailService.enviarCodigoVerificacion(
        usuario.correo,
        codigo,
        usuario.nombres,
      );
    } catch {
      // Sin correo no hay forma de verificar: se borra para poder reintentar.
      await this.codigoRepository.delete(guardado.id);
      throw new ServiceUnavailableException(
        'No se pudo enviar el correo con el código. Intenta de nuevo en unos minutos.',
      );
    }

    return {
      verificado: false,
      correo: usuario.correo,
      expira_en: guardado.expira_en,
    };
  }

  /** Valida el código del primer ingreso; cuenta los intentos fallidos. */
  private async comprobarCodigo(usuario: Usuario, codigo?: string) {
    if (!codigo) {
      throw new BadRequestException(
        'Escribe el código que enviamos a tu correo',
      );
    }
    const guardado = await this.codigoRepository.findOne({
      where: { usuario: { id: usuario.id } },
    });
    if (!guardado || guardado.correo !== usuario.correo) {
      throw new BadRequestException('No hay un código vigente: pide uno nuevo');
    }
    if (guardado.expira_en < new Date()) {
      await this.codigoRepository.delete(guardado.id);
      throw new BadRequestException('El código venció: pide uno nuevo');
    }
    if (guardado.intentos >= MAX_INTENTOS_CODIGO) {
      await this.codigoRepository.delete(guardado.id);
      throw new BadRequestException(
        'Demasiados intentos con este código: pide uno nuevo',
      );
    }
    if (guardado.codigo_hash !== sha256(`${usuario.id}:${codigo}`)) {
      await this.codigoRepository.increment({ id: guardado.id }, 'intentos', 1);
      const quedan = MAX_INTENTOS_CODIGO - guardado.intentos - 1;
      throw new BadRequestException(
        quedan > 0
          ? `Código incorrecto. Te quedan ${quedan} intentos.`
          : 'Código incorrecto. Pide un código nuevo.',
      );
    }
    return guardado;
  }
}
