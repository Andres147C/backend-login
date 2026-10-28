import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { Usuario } from '../../usuarios/entities/usuario.entity';

/**
 * Código de 6 dígitos que se envía al correo en el primer ingreso
 * (sql/verificacion_correo.sql). Un solo código vigente por usuario.
 */
@Entity('codigos_verificacion')
export class CodigoVerificacion {
  @PrimaryGeneratedColumn()
  id: number;

  @OneToOne(() => Usuario, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'usuario_id' })
  usuario: Usuario;

  // Correo al que se envió: si el usuario cambia de correo, el código no sirve.
  @Column({ length: 150 })
  correo: string;

  // Solo se guarda el HASH del código, nunca el código en texto plano.
  @Column({ length: 64 })
  codigo_hash: string;

  @Column({ type: 'timestamptz' })
  expira_en: Date;

  @Column({ default: 0 })
  intentos: number;

  @CreateDateColumn({ name: 'creado_at', type: 'timestamptz' })
  creado_at: Date;
}
