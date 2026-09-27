import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { TipoCliente } from '../entities/token-session.entity';

export class LoginDto {
  // Acepta RUC (13 digitos) o cedula (10 digitos), tal como se muestra
  // en el formulario de inicio de sesion.
  @IsString()
  @Matches(/^\d{10}(\d{3})?$/, {
    message: 'Ingrese un RUC (13 dígitos) o cédula (10 dígitos) válido',
  })
  ruc: string;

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
