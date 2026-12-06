import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

/**
 * Aviso para un usuario (campanita del panel). Lo puede generar cualquier
 * módulo del sistema insertando en la tabla (sql/notificaciones.sql).
 */
@Entity('notificaciones')
export class Notificacion {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  usuario_id: number;

  // Módulo que la generó (ej. «Postcosecha»).
  @Column({ length: 40 })
  modulo: string;

  @Column({ length: 120 })
  titulo: string;

  @Column({ type: 'text' })
  mensaje: string;

  // Ruta del panel a la que lleva (/dashboard/...).
  @Column({ type: 'varchar', length: 200, nullable: true })
  enlace: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  leida_at: Date | null;

  @CreateDateColumn({ name: 'creado_at', type: 'timestamptz' })
  creado_at: Date;
}
