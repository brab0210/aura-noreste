import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Req,
  Res,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { Request, Response } from 'express';
import { CartService } from './cart.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';
import { ApplyCouponDto } from './dto/apply-coupon.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUserPayload } from '../auth/decorators/current-user.decorator';

const GUEST_TOKEN_COOKIE = 'cart_token';
const COOKIE_MAX_AGE = 30 * 24 * 60 * 60 * 1000; // 30 days

@Controller('cart')
@UseGuards(OptionalJwtAuthGuard)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  /** Logged-in users use their cart; guests use an httpOnly cookie token. */
  private resolveContext(
    req: Request,
    res: Response,
    user: AuthUserPayload | null,
  ) {
    const userId = user?.id ?? null;
    let guestToken: string | null = null;

    if (!userId) {
      guestToken =
        (req.cookies as Record<string, string>)?.[GUEST_TOKEN_COOKIE] ?? null;
      if (!guestToken) {
        guestToken = randomUUID();
        res.cookie(GUEST_TOKEN_COOKIE, guestToken, {
          httpOnly: true,
          sameSite: 'lax',
          maxAge: COOKIE_MAX_AGE,
          secure: process.env['NODE_ENV'] === 'production',
        });
      }
    }
    return { userId, guestToken };
  }

  @Get()
  async getCart(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: AuthUserPayload | null,
  ) {
    const { userId, guestToken } = this.resolveContext(req, res, user);
    return this.cartService.getCart(userId, guestToken);
  }

  @Post('items')
  async addItem(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: AuthUserPayload | null,
    @Body() dto: AddCartItemDto,
  ) {
    const { userId, guestToken } = this.resolveContext(req, res, user);
    return this.cartService.addItem(userId, guestToken, dto);
  }

  @Patch('items/:id')
  async updateItem(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: AuthUserPayload | null,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCartItemDto,
  ) {
    const { userId, guestToken } = this.resolveContext(req, res, user);
    return this.cartService.updateItem(userId, guestToken, id, dto);
  }

  @Delete('items/:id')
  @HttpCode(HttpStatus.OK)
  async removeItem(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: AuthUserPayload | null,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const { userId, guestToken } = this.resolveContext(req, res, user);
    return this.cartService.removeItem(userId, guestToken, id);
  }

  @Post('merge')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async mergeCart(@Req() req: Request, @CurrentUser() user: AuthUserPayload) {
    const guestToken =
      (req.cookies as Record<string, string>)?.[GUEST_TOKEN_COOKIE] ?? null;
    if (!guestToken) return this.cartService.getCart(user.id, null);
    return this.cartService.mergeGuestCart(user.id, guestToken);
  }

  @Post('coupon')
  @HttpCode(HttpStatus.OK)
  async applyCoupon(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: AuthUserPayload | null,
    @Body() dto: ApplyCouponDto,
  ) {
    const { userId, guestToken } = this.resolveContext(req, res, user);
    return this.cartService.applyCoupon(userId, guestToken, dto.code);
  }

  @Delete('coupon')
  @HttpCode(HttpStatus.OK)
  async removeCoupon(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: AuthUserPayload | null,
  ) {
    const { userId, guestToken } = this.resolveContext(req, res, user);
    return this.cartService.removeCoupon(userId, guestToken);
  }
}
