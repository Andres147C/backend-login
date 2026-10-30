import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Notificacion } from './notificacion.entity';

/** Cuántas notificaciones devuelve la campanita como máximo. */
const LIMITE = 30;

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
      const existe = await this.repo.exists({ where: { id, usuario_id: usuarioId } });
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
}
