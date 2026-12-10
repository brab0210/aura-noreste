import {
  IsOptional,
  IsString,
  MaxLength,
  IsBoolean,
  IsUrl,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { SanitizeText } from '../../common/sanitize';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Lucía' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @SanitizeText()
  firstName?: string;

  @ApiPropertyOptional({ example: 'Fernández' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @SanitizeText()
  lastName?: string;

  @ApiPropertyOptional({ example: '+5493764123456' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ example: 'https://placehold.co/200x200' })
  @IsOptional()
  @IsUrl({ require_tld: false })
  avatarUrl?: string;

  @ApiPropertyOptional({ description: 'Marca el onboarding como completado' })
  @IsOptional()
  @IsBoolean()
  completeOnboarding?: boolean;
}
