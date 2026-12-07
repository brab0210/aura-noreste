import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

export class QuoteShippingDto {
  @ApiProperty({
    example: '3300',
    description: 'Código postal de 4 dígitos o CPA (ej. N3300ABC)',
  })
  @Matches(/^[A-Za-z]?\d{4}([A-Za-z]{3})?$/, {
    message: 'Código postal inválido',
  })
  postalCode: string;
}
