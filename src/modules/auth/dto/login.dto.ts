import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { TipoCliente } from '../entities/token-session.entity';

export class LoginDto {
  // El inicio de sesión es solo con correo (ej. e2300625098@live.uleam.edu.ec).
  // Se compara sin distinguir mayúsculas ni espacios alrededor.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @MaxLength(150, { message: 'El correo no puede superar 150 caracteres' })
  @IsEmail({}, { message: 'Ingrese un correo electrónico válido' })
  correo: string;

  @IsString()
  @MinLength(1, { message: 'La contraseña es requerida' })
  password: string;

  // 'web' (por defecto, frontend-login) o 'movil' (apps móviles).
  // Las apps móviles reciben además un refresh_token.
  @IsOptional()
  @IsIn(['web', 'movil'], { message: "cliente debe ser 'web' o 'movil'" })
  cliente?: TipoCliente;

  // Nombre informativo del dispositivo (ej. "Samsung A54"), solo móvil.
  @IsOptional()
  @IsString()
  @MaxLength(100)
  dispositivo?: string;
}

export class RefreshDto {
  @IsString({ message: 'refresh_token es requerido' })
  @IsNotEmpty({ message: 'refresh_token es requerido' })
  refresh_token: string;
}
