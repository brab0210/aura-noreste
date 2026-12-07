import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../users/entities/user.entity';
import { AuditInterceptor } from './audit.interceptor';
import { AdminProductsService } from './admin-products.service';
import {
  ImageDto,
  ProductDto,
  ProductQueryDto,
  UpdateProductDto,
  UpdateVariantDto,
  VariantDto,
} from './dto/catalog.dto';
import { MAX_IMAGE_BYTES } from './storage.service';

@ApiTags('Admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@UseInterceptors(AuditInterceptor)
@Controller('admin')
export class AdminProductsController {
  constructor(private readonly products: AdminProductsService) {}

  @Get('products')
  list(@Query() query: ProductQueryDto) {
    return this.products.list(query);
  }

  @Get('products/:id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.get(id);
  }

  @Post('products')
  create(@Body() dto: ProductDto) {
    return this.products.create(dto);
  }

  @Patch('products/:id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.products.update(id, dto);
  }

  @Delete('products/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  archive(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.archive(id);
  }

  @Post('products/:id/variants')
  createVariant(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VariantDto,
  ) {
    return this.products.createVariant(id, dto);
  }

  @Patch('variants/:id')
  updateVariant(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVariantDto,
  ) {
    return this.products.updateVariant(id, dto);
  }

  @Delete('variants/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteVariant(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.deleteVariant(id);
  }

  @Post('products/:id/images')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
    }),
  )
  addImage(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Body() dto: ImageDto,
  ) {
    if (!file) throw new BadRequestException('Falta el archivo');
    return this.products.addImage(id, file.buffer, dto);
  }

  @Patch('images/:id')
  updateImage(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ImageDto) {
    return this.products.updateImage(id, dto);
  }

  @Delete('images/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteImage(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.deleteImage(id);
  }
}
