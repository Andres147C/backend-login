import {
  AutoIncrement,
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
} from 'sequelize-typescript';
import { Usuario } from '../../usuarios/models/usuario.model';

export type TipoCliente = 'web' | 'movil';

// `creado_at` lo llena la base (DEFAULT now()); por eso no se declara.
@Table({ tableName: 'token_session', timestamps: false })
export class TokenSession extends Model {
  @PrimaryKey
  @AutoIncrement
  @Column(DataType.INTEGER)
  declare id: number;

  @ForeignKey(() => Usuario)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare usuario_id: number;

  @BelongsTo(() => Usuario, { onDelete: 'CASCADE' })
  declare usuario: Usuario;

  /** Access token (JWT) vigente de esta sesión. */
  @Column({ type: DataType.STRING(512), allowNull: false })
  declare token_string: string;

  /** Fin de la sesión: expiración del JWT (web) o del refresh token (móvil). */
  @Column({ type: DataType.DATE, allowNull: false })
  declare fecha_expiracion: Date;

  @Column({ type: DataType.STRING(10), allowNull: false, defaultValue: 'web' })
  declare cliente: TipoCliente;

  @Column(DataType.STRING(100))
  declare dispositivo: string | null;

  /** SHA-256 del refresh token (solo móvil). */
  @Column(DataType.STRING(64))
  declare refresh_hash: string | null;

  @Column(DataType.DATE)
  declare refresh_expira: Date | null;
}
