import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ShippingService } from './shipping.service';
import { QuoteShippingDto } from './dto/quote-shipping.dto';
import { CartService } from '../cart/cart.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUserPayload } from '../auth/decorators/current-user.decorator';

@ApiTags('Shipping')
@Controller()
export class ShippingController {
  constructor(
    private readonly shippingService: ShippingService,
    private readonly cartService: CartService,
  ) {}

  @Get('pickup-points')
  @ApiOperation({ summary: 'Puntos de retiro de demostración' })
  pickupPoints() {
    return this.shippingService.getPickupPoints();
  }

  @Post('shipping/quotes')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Cotiza el envío (simulado) para el carrito del usuario',
    description:
      'El monto de mercadería y las unidades se toman del carrito en el servidor, no del cliente.',
  })
  async quote(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: QuoteShippingDto,
  ) {
    const { lines, totals } = await this.cartService.getCart(user.id, null);
    const units = lines.reduce((acc, l) => acc + l.quantity, 0);
    return this.shippingService.quoteDelivery(
      dto.postalCode,
      parseFloat(totals.total),
      units,
    );
  }
}
