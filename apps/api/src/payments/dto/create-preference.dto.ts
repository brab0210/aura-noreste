import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class CreatePreferenceDto {
  @ApiProperty({
    description: 'Orden pendiente de pago del usuario autenticado',
  })
  @IsUUID()
  orderId: string;
}
