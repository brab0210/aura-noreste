import { IsString, IsNotEmpty, Length } from 'class-validator';

export class ValidateCouponDto {
  @IsString()
  @IsNotEmpty()
  @Length(1, 64)
  code: string;
}
