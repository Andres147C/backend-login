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

// `creado_at` lo llena la base (DEFAULT now()); por eso no se declara.
@Table({ tableName: 'tokens_recuperacion', timestamps: false })
export class TokenRecuperacion extends Model {
  @PrimaryKey
  @AutoIncrement
  @Column(DataType.INTEGER)
  declare id: number;

  @ForeignKey(() => Usuario)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare usuario_id: number;

  @BelongsTo(() => Usuario, { onDelete: 'CASCADE' })
  declare usuario: Usuario;

  // Solo se guarda el HASH del token, nunca el token en texto plano
  @Column({ type: DataType.STRING(255), allowNull: false })
  declare token_hash: string;

  @Column({ type: DataType.DATE, allowNull: false })
  declare expira_en: Date;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  declare utilizado: boolean;
}
