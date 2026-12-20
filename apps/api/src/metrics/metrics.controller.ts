import { Controller, Get, Query } from '@nestjs/common';
import { MetricsService } from './metrics.service';

@Controller()
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  /** 점검표 11항목 */
  @Get('checks')
  checks() {
    return this.metrics.checks();
  }

  /** 1분 집계 그래프 (7일 보관) */
  @Get('metrics')
  series(@Query('range') range = '1h') {
    return this.metrics.series(range);
  }
}
