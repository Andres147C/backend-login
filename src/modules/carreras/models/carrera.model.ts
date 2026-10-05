import { AutoIncrement, Column, DataType, Model, PrimaryKey, Table } from 'sequelize-typescript';

@Table({ tableName: 'carreras', timestamps: false })
export class Carrera extends Model {
  @PrimaryKey
  @AutoIncrement
  @Column(DataType.INTEGER)
  declare id: number;

  /** AGROPECUARIA | ALIMENTOS */
  @Column({ type: DataType.STRING(30), allowNull: false, unique: true })
  declare codigo: string;

  @Column({ type: DataType.STRING(100), allowNull: false })
  declare nombre: string;

  @Column(DataType.STRING(150))
  declare facultad: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true })
  declare activo: boolean;
}
