import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

/**
 * Permisos efectivos de un usuario (rol + carrera + delegados), leídos de la
 * vista `v_permisos_efectivos` que crea la migración RolesCarrerasPermisos.
 * Cualquier backend del proyecto puede hacer esta misma consulta.
 */
@Injectable()
export class PermisosService {
  constructor(private readonly dataSource: DataSource) {}

  async codigos(usuarioId: number): Promise<string[]> {
    const filas: { codigo: string }[] = await this.dataSource.query(
      `SELECT DISTINCT "codigo" FROM "v_permisos_efectivos" WHERE "usuario_id" = $1 ORDER BY "codigo"`,
      [usuarioId],
    );
    return filas.map((f) => f.codigo);
  }

  /** Igual que `codigos`, con nombre y módulo (para armar menús y pantallas). */
  async detalle(
    usuarioId: number,
  ): Promise<{ codigo: string; nombre: string; modulo: string }[]> {
    return this.dataSource.query(
      `SELECT p."codigo", p."nombre", p."modulo"
         FROM "permisos" p
        WHERE p."codigo" IN (SELECT "codigo" FROM "v_permisos_efectivos" WHERE "usuario_id" = $1)
        ORDER BY p."modulo", p."id"`,
      [usuarioId],
    );
  }
}
