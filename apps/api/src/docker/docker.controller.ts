import { BadRequestException, Controller, Get, Header, Param, Post, Query } from '@nestjs/common';
import { DockerService } from './docker.service';

const ID = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
const ACTIONS = ['start', 'stop', 'restart'] as const;

function checkId(id: string) {
  if (!ID.test(id)) throw new BadRequestException('bad container id');
  return id;
}

@Controller('containers')
export class DockerController {
  constructor(private readonly docker: DockerService) {}

  @Get()
  list() {
    return this.docker.list();
  }

  @Get('stats')
  stats() {
    return this.docker.stats();
  }

  @Post(':id/:action')
  async action(@Param('id') id: string, @Param('action') action: string) {
    if (!ACTIONS.includes(action as any)) throw new BadRequestException('bad action');
    await this.docker.action(checkId(id), action as (typeof ACTIONS)[number]);
    return { ok: true };
  }

  @Get(':id/logs')
  @Header('content-type', 'text/plain; charset=utf-8')
  logs(@Param('id') id: string, @Query('tail') tail?: string) {
    return this.docker.logs(checkId(id), Math.min(Number(tail) || 300, 5000));
  }
}
