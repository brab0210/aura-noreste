import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @MaxLength(72)
  currentPassword: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  newPassword: string;
}

export class ChangeEmailDto {
  @ApiProperty({ example: 'nuevo@auranoreste.com.ar' })
  @IsEmail()
  newEmail: string;

  @ApiProperty()
  @IsString()
  @MaxLength(72)
  currentPassword: string;
}
