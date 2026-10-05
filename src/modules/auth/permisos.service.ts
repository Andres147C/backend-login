import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

/**
 * Permisos efectivos de un usuario (rol + carrera + delegados), leídos de la
 * vista `v_permisos_efectivos` que crea la migración RolesCarrerasPermisos.
 * Cualquier backend del proyecto puede hacer esta misma consulta.
 */
@Injectable()
export class PermisosService {
  constructor(@InjectConnection() private readonly sequelize: Sequelize) {}

  async codigos(usuarioId: number): Promise<string[]> {
    const filas = await this.sequelize.query<{ codigo: string }>(
      `SELECT DISTINCT "codigo" FROM "v_permisos_efectivos" WHERE "usuario_id" = :usuarioId ORDER BY "codigo"`,
      { replacements: { usuarioId }, type: QueryTypes.SELECT },
    );
    return filas.map((f) => f.codigo);
  }

  /** Igual que `codigos`, con nombre y módulo (para armar menús y pantallas). */
  async detalle(usuarioId: number): Promise<{ codigo: string; nombre: string; modulo: string }[]> {
    return this.sequelize.query<{ codigo: string; nombre: string; modulo: string }>(
      `SELECT p."codigo", p."nombre", p."modulo"
         FROM "permisos" p
        WHERE p."codigo" IN (SELECT "codigo" FROM "v_permisos_efectivos" WHERE "usuario_id" = :usuarioId)
        ORDER BY p."modulo", p."id"`,
      { replacements: { usuarioId }, type: QueryTypes.SELECT },
    );
  }
}
