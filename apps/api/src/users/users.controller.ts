import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MAX_IMAGE_BYTES } from '../admin/storage.service';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUserPayload } from '../auth/decorators/current-user.decorator';
import { UsersService } from './users.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { CreateAddressDto, UpdateAddressDto } from './dto/address.dto';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Obtener perfil del usuario autenticado' })
  getProfile(@CurrentUser() user: AuthUserPayload) {
    return this.usersService.getSafeProfile(user.id);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Actualizar datos de perfil y onboarding' })
  updateProfile(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(user.id, dto);
  }

  @Post('me/avatar')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
    }),
  )
  @ApiOperation({ summary: 'Subir avatar (JPG, PNG o WEBP, hasta 5 MB)' })
  uploadAvatar(
    @CurrentUser() user: AuthUserPayload,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ) {
    if (!file) throw new BadRequestException('Falta el archivo');
    return this.usersService.setAvatar(user.id, file.buffer);
  }

  @Delete('me/avatar')
  @ApiOperation({ summary: 'Quitar avatar' })
  removeAvatar(@CurrentUser() user: AuthUserPayload) {
    return this.usersService.removeAvatar(user.id);
  }

  @Get('me/addresses')
  @ApiOperation({ summary: 'Listar direcciones del usuario' })
  getAddresses(@CurrentUser() user: AuthUserPayload) {
    return this.usersService.getAddresses(user.id);
  }

  @Post('me/addresses')
  @ApiOperation({ summary: 'Agregar una nueva dirección' })
  createAddress(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CreateAddressDto,
  ) {
    return this.usersService.createAddress(user.id, dto);
  }

  @Patch('me/addresses/:id')
  @ApiOperation({ summary: 'Actualizar una dirección existente' })
  updateAddress(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() dto: UpdateAddressDto,
  ) {
    return this.usersService.updateAddress(user.id, id, dto);
  }

  @Delete('me/addresses/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Eliminar una dirección' })
  deleteAddress(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    return this.usersService.deleteAddress(user.id, id);
  }
}
