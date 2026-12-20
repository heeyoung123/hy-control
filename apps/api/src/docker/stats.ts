// docker stats 응답 → CPU%, 메모리. `docker stats` 명령과 같은 계산.
export interface ContainerStats {
  cpu: number;
  mem: number;
  memLimit: number;
}

export function parseStats(s: any): ContainerStats {
  const cpuDelta = s.cpu_stats.cpu_usage.total_usage - s.precpu_stats.cpu_usage.total_usage;
  const sysDelta = s.cpu_stats.system_cpu_usage - (s.precpu_stats.system_cpu_usage ?? 0);
  const cpus = s.cpu_stats.online_cpus ?? 1;
  const m = s.memory_stats;
  return {
    cpu: sysDelta > 0 && cpuDelta >= 0 ? Math.round((cpuDelta / sysDelta) * cpus * 1000) / 10 : 0,
    // 페이지 캐시(inactive_file)는 빼야 실제 사용량 (cgroup v2: inactive_file, v1: total_inactive_file)
    mem: (m.usage ?? 0) - (m.stats?.inactive_file ?? m.stats?.total_inactive_file ?? 0),
    memLimit: m.limit ?? 0,
  };
}
