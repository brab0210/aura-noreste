import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';

export class CreateAddressDto {
  @ApiProperty({ example: 'Casa' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  label: string;

  @ApiProperty({ example: 'Av. Mitre' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  street: string;

  @ApiProperty({ example: '1450' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  number: string;

  @ApiPropertyOptional({ example: '4B' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  apartment?: string;

  @ApiProperty({ example: 'Posadas' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  city: string;

  @ApiProperty({ example: 'Misiones' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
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
