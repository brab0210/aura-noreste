import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { OrdersService } from './orders.service';
import { CheckoutDto } from './dto/checkout.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUserPayload } from '../auth/decorators/current-user.decorator';

const MAX_IDEMPOTENCY_KEY_LENGTH = 80;

@ApiTags('Orders')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post('checkout')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Crea una orden pendiente de pago y reserva el stock',
    description:
      'Totales, descuentos, envío y stock se calculan en el servidor a partir del carrito. ' +
      'Con `Idempotency-Key`, repetir la llamada devuelve la misma orden.',
  })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  checkout(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CheckoutDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    const key = idempotencyKey?.trim() || undefined;
    if (key && key.length > MAX_IDEMPOTENCY_KEY_LENGTH) {
      throw new BadRequestException('Idempotency-Key demasiado larga');
    }
    return this.ordersService.checkout(user, dto, key);
  }

  @Get('checkout/quota')
  @ApiOperation({
    summary: 'Compras de prueba disponibles para el usuario',
    description: 'Para administradores `limit` y `remaining` son null.',
  })
  quota(@CurrentUser() user: AuthUserPayload) {
    return this.ordersService.getPurchaseQuota(user);
  }

  @Get('orders')
  @ApiOperation({ summary: 'Órdenes del usuario autenticado' })
  list(@CurrentUser() user: AuthUserPayload) {
    return this.ordersService.listOrders(user.id);
  }

  @Get('orders/:id')
  @ApiOperation({ summary: 'Detalle de una orden propia' })
  detail(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ordersService.getOrder(user.id, id);
  }

  @Post('orders/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancela una orden pendiente y libera la reserva' })
  cancel(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ordersService.cancelOrder(user.id, id);
  }
}
