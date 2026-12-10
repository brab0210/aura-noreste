import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { DeliveryMethod } from '../order.enums';
import { SanitizeText } from '../../common/sanitize';

export class CheckoutAddressDto {
  @ApiProperty({ example: 'Av. Corrientes' })
  @IsString()
  @Length(1, 180)
  @SanitizeText()
  street: string;

  @ApiProperty({ example: '1500' })
  @IsString()
  @Length(1, 30)
  @SanitizeText()
  number: string;

  @ApiPropertyOptional({ example: '2B' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  @SanitizeText()
  apartment?: string;

  @ApiProperty({ example: 'Posadas' })
  @IsString()
  @Length(1, 100)
  @SanitizeText()
  city: string;

  @ApiProperty({ example: 'Misiones' })
  @IsString()
  @Length(1, 100)
  @SanitizeText()
  province: string;

  @ApiProperty({ example: '3300' })
  @Matches(/^[A-Za-z]?\d{4}([A-Za-z]{3})?$/, {
    message: 'Código postal inválido',
  })
  postalCode: string;
}

/**
 * El cliente sólo envía contacto y entrega. Precios, totales, cupón y stock
 * se toman siempre del carrito y el catálogo en el servidor.
 */
export class CheckoutDto {
  @ApiProperty({ enum: DeliveryMethod })
  @IsEnum(DeliveryMethod)
  deliveryMethod: DeliveryMethod;

  @ApiProperty({ example: 'Ana Pérez' })
  @IsString()
  @Length(2, 160)
  @SanitizeText()
  contactName: string;

  @ApiProperty({ example: '+54 3764 123456' })
  @IsString()
  @Length(6, 30)
  contactPhone: string;

  @ApiPropertyOptional({
    description: 'Si se omite se usa el email de la cuenta',
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(180)
  contactEmail?: string;

  @ApiPropertyOptional({ type: CheckoutAddressDto })
  @ValidateIf((o: CheckoutDto) => o.deliveryMethod === DeliveryMethod.DELIVERY)
  @ValidateNested()
  @Type(() => CheckoutAddressDto)
  address?: CheckoutAddressDto;

  @ApiPropertyOptional({ example: 'posadas-centro' })
  @ValidateIf((o: CheckoutDto) => o.deliveryMethod === DeliveryMethod.PICKUP)
  @IsString()
  @Length(1, 40)
  pickupPointId?: string;
}
