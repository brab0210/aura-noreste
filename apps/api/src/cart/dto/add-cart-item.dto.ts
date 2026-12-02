import { IsUUID, IsInt, Min, Max } from 'class-validator';

export class AddCartItemDto {
  @IsUUID()
  variantId: string;

  @IsInt()
  @Min(1)
  @Max(99)
  quantity: number;
}
