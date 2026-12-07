import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Notificacion } from './notificacion.entity';
import {
  EnviarNotificacionDto,
  GrupoUsuariosDto,
} from './dto/enviar-notificacion.dto';

/** Cuántas notificaciones devuelve la campanita como máximo. */
const LIMITE = 30;

/** Listas vacías en lugar de undefined, para pasarlas como arreglos a SQL. */
const grupo = (g?: GrupoUsuariosDto) => ({
  usuarios: g?.usuarios ?? [],
  roles: g?.roles ?? [],
  carreras: g?.carreras ?? [],
  permisos: g?.permisos ?? [],
});

@Injectable()
export class NotificacionesService {
  constructor(
    @InjectRepository(Notificacion)
    private readonly repo: Repository<Notificacion>,
  ) {}

  /** Las más recientes del usuario y cuántas tiene sin leer. */
  async listar(usuarioId: number) {
    const [items, noLeidas] = await Promise.all([
      this.repo.find({
        where: { usuario_id: usuarioId },
        order: { creado_at: 'DESC', id: 'DESC' },
        take: LIMITE,
      }),
      this.repo.count({ where: { usuario_id: usuarioId, leida_at: IsNull() } }),
    ]);
    return { no_leidas: noLeidas, items };
  }

  /** Marca una como leída (solo si es del usuario). */
  async marcarLeida(usuarioId: number, id: number) {
    const resultado = await this.repo.update(
      { id, usuario_id: usuarioId, leida_at: IsNull() },
      { leida_at: new Date() },
    );
    if (!resultado.affected) {
      const existe = await this.repo.exists({
        where: { id, usuario_id: usuarioId },
      });
      if (!existe) throw new NotFoundException('Notificación no encontrada');
    }
    return { ok: true };
  }

  async marcarTodasLeidas(usuarioId: number) {
    await this.repo.update(
      { usuario_id: usuarioId, leida_at: IsNull() },
      { leida_at: new Date() },
    );
    return { ok: true };
  }

  /**
   * Crea el aviso para cada usuario ACTIVO que entre en `destinatarios`
   * (se suman usuarios, roles, carreras y permisos) y no entre en `excluir`.
   * Una sola sentencia: o se crean todas o ninguna.
   */
  async enviar(dto: EnviarNotificacionDto) {
    const para = grupo(dto.destinatarios);
    const todos = dto.destinatarios?.todos === true;
    if (
      !todos &&
      !para.usuarios.length &&
      !para.roles.length &&
      !para.carreras.length &&
      !para.permisos.length
    ) {
      throw new BadRequestException(
        'Indica al menos un destinatario: usuarios, roles, carreras, permisos o todos',
      );
    }
    const sin = grupo(dto.excluir);

    const filas: unknown = await this.repo.query(
      `INSERT INTO notificaciones (usuario_id, modulo, titulo, mensaje, enlace)
       SELECT u.id, $1, $2, $3, $4
         FROM usuarios u
         JOIN roles r         ON r.id = u.rol_id
         LEFT JOIN carreras c ON c.id = u.carrera_id
        WHERE u.activo
          AND (
                $5::boolean
             OR u.id = ANY($6::int[])
             OR r.nombre_rol = ANY($7::text[])
             OR c.codigo = ANY($8::text[])
             OR EXISTS (SELECT 1 FROM v_permisos_efectivos v
                         WHERE v.usuario_id = u.id AND v.codigo = ANY($9::text[]))
          )
          AND NOT (u.id = ANY($10::int[]))
          AND NOT (r.nombre_rol = ANY($11::text[]))
          AND COALESCE(c.codigo, '') <> ALL($12::text[])
          AND NOT EXISTS (SELECT 1 FROM v_permisos_efectivos v
                           WHERE v.usuario_id = u.id AND v.codigo = ANY($13::text[]))
       RETURNING id`,
      [
        dto.modulo,
        dto.titulo,
        dto.mensaje,
        dto.enlace ?? null,
        todos,
        para.usuarios,
        para.roles,
        para.carreras,
        para.permisos,
        sin.usuarios,
        sin.roles,
        sin.carreras,
        sin.permisos,
      ],
    );
    return { enviadas: Array.isArray(filas) ? filas.length : 0 };
  }
}
