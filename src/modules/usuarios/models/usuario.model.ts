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
import { Rol } from '../../roles/models/rol.model';
import { Carrera } from '../../carreras/models/carrera.model';

@Table({ tableName: 'usuarios', timestamps: false })
export class Usuario extends Model {
  @PrimaryKey
  @AutoIncrement
  @Column(DataType.INTEGER)
  declare id: number;

  @ForeignKey(() => Rol)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare rol_id: number;

  @BelongsTo(() => Rol)
  declare rol: Rol;

  // Solo estudiantes (AGROPECUARIA | ALIMENTOS); null para admin/docente.
  @ForeignKey(() => Carrera)
  @Column(DataType.INTEGER)
  declare carrera_id: number | null;

  @BelongsTo(() => Carrera)
  declare carrera: Carrera | null;

  @Column({ type: DataType.STRING(10), unique: true })
  declare cedula: string;

  @Column({ type: DataType.STRING(100), allowNull: false })
  declare nombres: string;

  @Column({ type: DataType.STRING(100), allowNull: false })
  declare apellidos: string;

  @Column(DataType.STRING(20))
  declare telefono: string;

  @Column({ type: DataType.STRING(150), allowNull: false, unique: true })
  declare correo: string;

  @Column({ type: DataType.STRING(255), allowNull: false })
  declare password_hash: string;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true })
  declare activo: boolean;

  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 })
  declare intentos_fallidos: number;

  // Marca si el usuario debe cambiar su clave en el proximo ingreso
  // (util para claves temporales creadas por un administrador).
  @Column({ field: 'debe_cambiar_clave', type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  declare debeCambiarClave: boolean;

  // Quién registró al usuario (admin o docente).
  @Column({ field: 'creado_por', type: DataType.INTEGER })
  declare creadoPor: number | null;
}
