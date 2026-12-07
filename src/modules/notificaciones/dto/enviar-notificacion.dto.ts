import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

/** Quita espacios y pasa a mayúsculas: 'docente ' → 'DOCENTE'. */
const codigos = ({ value }: { value: unknown }) =>
  Array.isArray(value)
    ? (value as unknown[]).map((v) =>
        typeof v === 'string' ? v.trim().toUpperCase() : v,
      )
    : value;

const recortar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Un grupo de usuarios: por id, rol, carrera o permiso (se suman). */
export class GrupoUsuariosDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsInt({ each: true })
  @IsPositive({ each: true })
  usuarios?: number[];

  /** Nombres de rol, ej. ['DOCENTE', 'ADMINISTRADOR']. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  @Transform(codigos)
  roles?: string[];

  /** Códigos de carrera, ej. ['ALIMENTOS']. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  @Transform(codigos)
  carreras?: string[];

  /** Códigos de permiso, ej. ['POST_DESPACHO']. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  @Transform(codigos)
  permisos?: string[];
}

export class DestinatariosDto extends GrupoUsuariosDto {
  /** true = todos los usuarios activos (avisos generales). */
  @IsOptional()
  @IsBoolean()
  todos?: boolean;
}

/**
 * Aviso que un módulo (agronomía, postcosecha, sanidad, producción...) manda a
 * la campanita del panel. Ver NOTIFICACIONES.md.
 */
export class EnviarNotificacionDto {
  /** Nombre visible del módulo, ej. 'Gestión agronómica'. */
  @Transform(recortar)
  @IsString()
  @IsNotEmpty({ message: 'modulo es requerido' })
  @MaxLength(40, { message: 'modulo no puede superar 40 caracteres' })
  modulo: string;

  @Transform(recortar)
  @IsString()
  @IsNotEmpty({ message: 'titulo es requerido' })
  @MaxLength(120, { message: 'titulo no puede superar 120 caracteres' })
  titulo: string;

  @Transform(recortar)
  @IsString()
  @IsNotEmpty({ message: 'mensaje es requerido' })
  @MaxLength(1000, { message: 'mensaje no puede superar 1000 caracteres' })
  mensaje: string;

  /** Pantalla del panel a la que lleva el aviso: siempre /dashboard/... */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  // Sin «//» en ninguna parte: nada que el navegador pueda leer como otro sitio.
  @Matches(/^\/dashboard(?!.*\/\/)(?:[/?#][^\s\\]*)?$/, {
    message: 'enlace debe ser una ruta del panel que empiece con /dashboard',
  })
  enlace?: string;

  @ValidateNested()
  @Type(() => DestinatariosDto)
  destinatarios: DestinatariosDto;

  /** A quiénes no mandarle, aunque entren en destinatarios. */
  @IsOptional()
  @ValidateNested()
  @Type(() => GrupoUsuariosDto)
  excluir?: GrupoUsuariosDto;
}
