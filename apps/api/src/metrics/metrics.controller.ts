import { Controller, Get, Query } from '@nestjs/common';
import { MetricsService } from './metrics.service';

@Controller()
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  /** 점검표 15항목 */
  @Get('checks')
  checks() {
    return this.metrics.checks();
  }

  /** 사이트별 가동률 24시간·7일·30일 */
  @Get('uptime')
  uptime() {
    return this.metrics.uptime();
  }

  /** 1분 집계 그래프 (7일 보관) */
  @Get('metrics')
  series(@Query('range') range = '1h') {
    return this.metrics.series(range);
  }
}
