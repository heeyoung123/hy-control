import { Controller, Get } from '@nestjs/common';
import { SecurityService } from './security.service';

@Controller('security')
export class SecurityController {
  constructor(private readonly security: SecurityService) {}

  @Get()
  summary() {
    return this.security.summary();
  }
}
