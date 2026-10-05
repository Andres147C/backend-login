import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { Usuario } from '../../usuarios/entities/usuario.entity';

@Entity('tokens_recuperacion')
export class TokenRecuperacion {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Usuario, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'usuario_id' })
  usuario: Usuario;

  // Solo se guarda el HASH del token, nunca el token en texto plano
  @Column({ length: 255 })
  token_hash: string;

  @Column({ type: 'timestamptz' })
  expira_en: Date;

  @Column({ default: false })
  utilizado: boolean;

  @CreateDateColumn({ name: 'creado_at', type: 'timestamptz' })
  creado_at: Date;
}
