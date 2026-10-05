import { IsEmail, IsString, Matches, MinLength } from 'class-validator';

export class RecuperarDto {
  @IsEmail({}, { message: 'Ingrese un correo electrónico válido' })
  correo: string;
}

export class ResetPasswordDto {
  @IsString()
  token: string;

  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener mínimo 8 caracteres' })
  @Matches(/(?=.*\d)/, {
    message: 'La contraseña debe tener al menos un número',
  })
  @Matches(/(?=.*[A-Z])/, {
    message: 'La contraseña debe tener al menos una mayúscula',
  })
  @Matches(/(?=.*[!@#$%^&*(),.?":{}|<>])/, {
    message: 'La contraseña debe tener al menos un carácter especial',
  })
  newPassword: string;
}

export class CambiarClaveDto {
  @IsString({ message: 'La contraseña actual es requerida' })
  @MinLength(1, { message: 'La contraseña actual es requerida' })
  claveActual: string;

  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener mínimo 8 caracteres' })
  @Matches(/(?=.*\d)/, {
    message: 'La contraseña debe tener al menos un número',
  })
  @Matches(/(?=.*[A-Z])/, {
    message: 'La contraseña debe tener al menos una mayúscula',
  })
  @Matches(/(?=.*[!@#$%^&*(),.?":{}|<>])/, {
    message: 'La contraseña debe tener al menos un carácter especial',
  })
  nuevaClave: string;
}
