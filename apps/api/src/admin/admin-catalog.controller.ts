import {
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
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../users/entities/user.entity';
import { AuditInterceptor } from './audit.interceptor';
import { AdminCatalogService } from './admin-catalog.service';
import { AdminPromotionsService } from './admin-promotions.service';
import {
  BrandDto,
  CategoryDto,
  ColorDto,
  SizeDto,
  UpdateCategoryDto,
  UpdateColorDto,
  UpdateSizeDto,
} from './dto/catalog.dto';
import {
  CouponDto,
  PromotionDto,
  UpdateCouponDto,
  UpdatePromotionDto,
} from './dto/promotions.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@UseInterceptors(AuditInterceptor)
@Controller('admin')
export class AdminCatalogController {
  constructor(
    private readonly catalog: AdminCatalogService,
    private readonly promotions: AdminPromotionsService,
  ) {}

  @Get('categories')
  listCategories() {
    return this.catalog.listCategories();
  }

  @Post('categories')
  createCategory(@Body() dto: CategoryDto) {
    return this.catalog.createCategory(dto);
  }

  @Patch('categories/:id')
  updateCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.catalog.updateCategory(id, dto);
  }

  @Delete('categories/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteCategory(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.deleteCategory(id);
  }

  @Get('brands')
  listBrands() {
    return this.catalog.listBrands();
  }

  @Post('brands')
  createBrand(@Body() dto: BrandDto) {
    return this.catalog.createBrand(dto);
  }

  @Patch('brands/:id')
  updateBrand(@Param('id', ParseUUIDPipe) id: string, @Body() dto: BrandDto) {
    return this.catalog.updateBrand(id, dto);
  }

  @Delete('brands/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteBrand(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.deleteBrand(id);
  }

  @Get('colors')
  listColors() {
    return this.catalog.listColors();
  }

  @Post('colors')
  createColor(@Body() dto: ColorDto) {
    return this.catalog.createColor(dto);
  }

  @Patch('colors/:id')
  updateColor(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateColorDto,
  ) {
    return this.catalog.updateColor(id, dto);
  }

  @Delete('colors/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteColor(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.deleteColor(id);
  }

  @Get('sizes')
  listSizes() {
    return this.catalog.listSizes();
  }

  @Post('sizes')
  createSize(@Body() dto: SizeDto) {
    return this.catalog.createSize(dto);
  }

  @Patch('sizes/:id')
  updateSize(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSizeDto,
  ) {
    return this.catalog.updateSize(id, dto);
  }

  @Delete('sizes/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteSize(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.deleteSize(id);
  }

  @Get('coupons')
  listCoupons() {
    return this.promotions.listCoupons();
  }

  @Post('coupons')
  createCoupon(@Body() dto: CouponDto) {
    return this.promotions.createCoupon(dto);
  }

  @Patch('coupons/:id')
  updateCoupon(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCouponDto,
  ) {
    return this.promotions.updateCoupon(id, dto);
  }

  @Delete('coupons/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteCoupon(@Param('id', ParseUUIDPipe) id: string) {
    return this.promotions.deleteCoupon(id);
  }

  @Get('promotions')
  listPromotions() {
    return this.promotions.listPromotions();
  }

  @Post('promotions')
  createPromotion(@Body() dto: PromotionDto) {
    return this.promotions.createPromotion(dto);
  }

  @Patch('promotions/:id')
  updatePromotion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePromotionDto,
  ) {
    return this.promotions.updatePromotion(id, dto);
  }

  @Delete('promotions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deletePromotion(@Param('id', ParseUUIDPipe) id: string) {
    return this.promotions.deletePromotion(id);
  }
}
