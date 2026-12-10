import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { SanitizeText } from '../../common/sanitize';

export class CreateAddressDto {
  @ApiProperty({ example: 'Casa' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  @SanitizeText()
  label: string;

  @ApiProperty({ example: 'Av. Mitre' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  @SanitizeText()
  street: string;

  @ApiProperty({ example: '1450' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  @SanitizeText()
  number: string;

  @ApiPropertyOptional({ example: '4B' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  @SanitizeText()
  apartment?: string;

  @ApiProperty({ example: 'Posadas' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @SanitizeText()
  city: string;

  @ApiProperty({ example: 'Misiones' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @SanitizeText()
  province: string;

  @ApiProperty({ example: '3300' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  postalCode: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateAddressDto extends PartialType(CreateAddressDto) {}
