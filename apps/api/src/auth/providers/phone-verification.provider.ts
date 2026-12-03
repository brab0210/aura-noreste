import { Injectable, Logger } from '@nestjs/common';

export const PHONE_VERIFICATION_PROVIDER = 'PHONE_VERIFICATION_PROVIDER';

export interface PhoneVerificationProvider {
  sendOtp(
    phone: string,
    code: string,
  ): Promise<{ delivered: boolean; channel: string }>;
}

@Injectable()
export class MockPhoneVerificationProvider implements PhoneVerificationProvider {
  private readonly logger = new Logger(MockPhoneVerificationProvider.name);

  sendOtp(
    phone: string,
    code: string,
  ): Promise<{ delivered: boolean; channel: string }> {
    // En desarrollo no se envían SMS reales; se registra de forma segura para pruebas.
    this.logger.log(`[MOCK SMS] Enviando OTP ${code} al teléfono ${phone}`);
    return Promise.resolve({ delivered: true, channel: 'mock-sms' });
  }
}
