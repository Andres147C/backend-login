import { AutoIncrement, Column, DataType, Model, PrimaryKey, Table } from 'sequelize-typescript';

@Table({ tableName: 'roles', timestamps: false })
export class Rol extends Model {
  @PrimaryKey
  @AutoIncrement
  @Column(DataType.INTEGER)
  declare id: number;

  /** ADMINISTRADOR | DOCENTE | ESTUDIANTE */
  @Column({ type: DataType.STRING(50), allowNull: false, unique: true })
  declare nombre_rol: string;
}
