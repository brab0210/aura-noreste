import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHealth() {
    return {
      status: 'ok',
      service: 'aura-noreste-api',
      timestamp: new Date().toISOString(),
    };
  }
}
