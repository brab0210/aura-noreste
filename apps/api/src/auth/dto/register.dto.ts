import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SanitizeText } from '../../common/sanitize';

export class RegisterDto {
  @ApiProperty({ example: 'lucia@auranoreste.com.ar' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'ClaveSegura123', minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;

  @ApiPropertyOptional({ example: 'Lucía' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @SanitizeText()
  firstName?: string;

  @ApiPropertyOptional({ example: 'Fernández' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @SanitizeText()
  lastName?: string;
}
