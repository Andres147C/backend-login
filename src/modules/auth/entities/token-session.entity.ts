import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { Usuario } from '../../usuarios/entities/usuario.entity';

export type TipoCliente = 'web' | 'movil';

@Entity('token_session')
export class TokenSession {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Usuario, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'usuario_id' })
  usuario: Usuario;

  /** Huella SHA-256 del access token (JWT) vigente de esta sesión; nunca el token. */
  @Column({ length: 512 })
  token_string: string;

  /** Fin de la sesión: expiración del JWT (web) o del refresh token (móvil). */
  @Column({ type: 'timestamptz' })
  fecha_expiracion: Date;

  @Column({ type: 'varchar', length: 10, default: 'web' })
  cliente: TipoCliente;

  @Column({ type: 'varchar', length: 100, nullable: true })
  dispositivo: string | null;

  /** SHA-256 del refresh token (solo móvil). */
  @Column({ type: 'varchar', length: 64, nullable: true })
  refresh_hash: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  refresh_expira: Date | null;

  @CreateDateColumn({ name: 'creado_at', type: 'timestamptz' })
  creado_at: Date;
}
