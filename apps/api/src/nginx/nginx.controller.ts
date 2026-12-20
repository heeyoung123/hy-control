import { Controller, Get } from '@nestjs/common';
import { NginxService } from './nginx.service';

@Controller('sites')
export class NginxController {
  constructor(private readonly nginx: NginxService) {}

  @Get()
  sites() {
    return this.nginx.sites();
  }
}
