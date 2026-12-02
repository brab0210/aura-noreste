import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { CatalogService } from './catalog.service';

@ApiTags('Catalog')
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('categories')
  @ApiOperation({ summary: 'Listar todas las categorías del catálogo' })
  getCategories() {
    return this.catalogService.findAllCategories();
  }

  @Get('products')
  @ApiOperation({
    summary: 'Listar productos activos con sus variantes e imágenes',
  })
  @ApiQuery({
    name: 'category',
    required: false,
    description: 'Slug de la categoría a filtrar',
  })
  getProducts(@Query('category') category?: string) {
    return this.catalogService.findAllProducts(category);
  }

  @Get('products/:slug')
  @ApiOperation({ summary: 'Obtener detalle de producto por slug' })
  getProductBySlug(@Param('slug') slug: string) {
    return this.catalogService.findProductBySlug(slug);
  }

  @Get('exchange-rate')
  @ApiOperation({ summary: 'Obtener última cotización BNA registrada' })
  getExchangeRate() {
    return this.catalogService.getLatestExchangeRate();
  }
}
