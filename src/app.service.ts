import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHealth() {
    return {
      status: 'ok',
      service: 'backend-login',
      timestamp: new Date().toISOString(),
    };
  }
}
