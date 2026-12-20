import { Injectable } from '@nestjs/common';
import { statfs } from 'node:fs/promises';
import os from 'node:os';
import type { SystemInfo } from '../types';

@Injectable()
export class SystemService {
  // 부르는 쪽마다 따로 재야 서로의 측정 구간을 망치지 않는다 (화면 폴링 vs 1분 집계)
  private lastCpu = new Map<string, os.CpuInfo[]>();

  // 컨테이너 안에서도 os.* 는 호스트 커널 값을 읽는다.
  // ponytail: statfs('/') 는 컨테이너 overlay = docker 가 올라간 루트 디스크. 디스크가 여러 개면 마운트 추가.
  async info(cpuKey = 'ui'): Promise<SystemInfo> {
    const disk = await statfs('/');
    return {
      hostname: process.env.HOST_NAME || os.hostname(),
      local: process.platform !== 'linux',
      uptime: os.uptime(),
      load: os.loadavg(),
      cpus: os.cpus().length,
      cpu: this.cpuPercent(cpuKey),
      mem: { total: os.totalmem(), free: os.freemem() },
      disk: { total: disk.blocks * disk.bsize, free: disk.bavail * disk.bsize },
    };
  }

  // 직전 호출 이후의 CPU 사용률 (폴링 간격 = 측정 구간)
  cpuPercent(key: string) {
    const now = os.cpus();
    const last = this.lastCpu.get(key) ?? now;
    let idle = 0;
    let total = 0;
    now.forEach((cpu, i) => {
      const prev = last[i].times;
      for (const k of Object.keys(cpu.times) as (keyof typeof cpu.times)[]) total += cpu.times[k] - prev[k];
      idle += cpu.times.idle - prev.idle;
    });
    this.lastCpu.set(key, now);
    return total ? Math.round((1 - idle / total) * 100) : 0;
  }
}
