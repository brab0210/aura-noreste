import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Redirect,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PaymentsService } from './payments.service';
import { CreatePreferenceDto } from './dto/create-preference.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUserPayload } from '../auth/decorators/current-user.decorator';

const asString = (value: unknown): string | null =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : null;

@ApiTags('Payments')
@Controller()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('payments/preferences')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Crea la preferencia de Mercado Pago de una orden pendiente',
    description:
      'El monto se toma de la orden en el servidor. Devuelve la URL de checkout a la que redirigir al comprador.',
  })
  createPreference(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CreatePreferenceDto,
  ) {
    return this.paymentsService.createPreference(user, dto.orderId);
  }

  @Post('orders/:id/payment/sync')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Confirma el pago de una orden consultando a Mercado Pago',
    description:
      'Se usa al volver del checkout. No confía en los parámetros de la URL de retorno.',
  })
  sync(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.paymentsService.syncOrderPayment(user, id);
  }

  @Get('payments/return')
  @Redirect()
  @ApiOperation({
    summary: 'Retorno desde Mercado Pago: redirige a la página de resultado',
    description:
      'No cambia estados. El destino sale de la configuración del servidor.',
  })
  paymentReturn(
    @Query('orderId', ParseUUIDPipe) orderId: string,
    @Query('result') result?: string,
  ) {
    return { url: this.paymentsService.resultPageUrl(orderId, result) };
  }

  @Post('payments/webhook')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Notificaciones de Mercado Pago (firmadas)',
    description:
      'Verifica la firma y consulta el pago al proveedor. Idempotente: repetir un evento no duplica efectos.',
  })
  async webhook(
    @Headers('x-signature') signature: string | undefined,
    @Headers('x-request-id') requestId: string | undefined,
    @Query() query: Record<string, unknown>,
    @Body() body: Record<string, unknown> | undefined,
  ) {
    const signedDataId = asString(query['data.id']) ?? undefined;
    this.paymentsService.assertValidSignature({
      signatureHeader: signature,
      requestId,
      dataId: signedDataId,
    });

    const data = body?.['data'] as Record<string, unknown> | undefined;
    await this.paymentsService.handleWebhook({
      type:
        asString(body?.['type']) ??
        asString(query['type']) ??
        asString(query['topic']),
      action: asString(body?.['action']),
      dataId: signedDataId ?? asString(data?.['id']) ?? asString(query['id']),
      requestId: requestId ?? null,
    });
    return { received: true };
  }
}
