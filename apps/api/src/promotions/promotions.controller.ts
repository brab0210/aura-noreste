import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { PromotionsService } from './promotions.service';
import { ValidateCouponDto } from './dto/validate-coupon.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUserPayload } from '../auth/decorators/current-user.decorator';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';

@Controller('coupons')
@UseGuards(OptionalJwtAuthGuard)
export class PromotionsController {
  constructor(private readonly promotionsService: PromotionsService) {}

  /** Validación standalone: no chequea monto mínimo (eso se valida en el carrito). */
  @Post('validate')
  @HttpCode(HttpStatus.OK)
  validate(
    @Body() dto: ValidateCouponDto,
    @CurrentUser() user: AuthUserPayload | null,
  ) {
    return this.promotionsService.validateCoupon(dto, user?.id ?? null, null);
  }
}
