import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUserPayload } from '../auth/decorators/current-user.decorator';
import { WishlistService } from './wishlist.service';
import { AddWishlistItemDto } from './dto/add-wishlist-item.dto';

@UseGuards(JwtAuthGuard)
@Controller('wishlist')
export class WishlistController {
  constructor(private readonly wishlistService: WishlistService) {}

  @Get()
  getWishlist(@CurrentUser() user: AuthUserPayload) {
    return this.wishlistService.getWishlist(user.id);
  }

  @Post('items')
  addItem(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: AddWishlistItemDto,
  ) {
    return this.wishlistService.addItem(user.id, dto);
  }

  @Delete('items/:productId')
  @HttpCode(HttpStatus.OK)
  removeItem(
    @CurrentUser() user: AuthUserPayload,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.wishlistService.removeItem(user.id, productId);
  }
}
