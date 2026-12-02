import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: 'lucia@auranoreste.com.ar' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'ClaveSegura123' })
  @IsString()
  @MinLength(1)
  password: string;

  @ApiPropertyOptional({
    default: false,
    description:
      'Extiende la ventana de expiración sujeto a actividad cada 48h',
  })
  @IsOptional()
  @IsBoolean()
  keepSignedIn?: boolean;
}
