import { Controller, Get, Post } from '@nestjs/common';
import { IpService } from './ip.service';

@Controller('ip')
export class IpController {
  constructor(private readonly ip: IpService) {}

  @Get()
  status() {
    return this.ip.get();
  }

  // 가비아에서 고친 뒤 "지금 확인" 버튼
  @Post('check')
  check() {
    return this.ip.check();
  }
}
