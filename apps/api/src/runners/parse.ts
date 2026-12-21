// 집 서버의 GitHub Actions runner(push 하면 배포해 주는 일꾼) 상태. 순수 함수 (logic.test.ts)
// GitHub 토큰 없이 서버에 남는 runner 로그만 읽는다

export interface RunnerJob {
  job: string;
  startedAt: number;
  /** 아직 도는 중이면 null */
  endedAt: number | null;
  /** Succeeded, Failed, Canceled. runner 가 도중에 꺼졌으면 'Lost' */
  result: string | null;
}

export interface Runner {
  name: string;
  /** owner/repo */
  repo: string | null;
  /** Runner.Listener 프로세스가 떠 있나 (죽으면 push 해도 배포가 조용히 안 됨) */
  alive: boolean;
  /** 최근 것부터 */
  jobs: RunnerJob[];
}

// _diag/Runner_*.log 줄 예:
// [2026-12-18 09:05:56Z INFO Terminal] WRITE LINE: 2026-12-18 09:05:56Z: Running job: deploy
// [2026-12-18 09:06:27Z INFO Terminal] WRITE LINE: 2026-12-18 09:06:27Z: Job deploy completed with result: Succeeded
const LINE = /(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})Z: (?:Running job: (.+)|Job (.+) completed with result: (\w+))\s*$/;

export function parseRunnerLog(text: string): RunnerJob[] {
  const jobs: RunnerJob[] = [];
  for (const line of text.split('\n')) {
    const m = LINE.exec(line);
    if (!m) continue;
    const at = Date.parse(`${m[1].replace(' ', 'T')}Z`);
    if (m[2]) {
      // 끝 줄 없이 새 일이 시작됐으면 앞의 것은 runner 가 꺼지며 잃어버린 것
      for (const j of jobs) if (j.endedAt == null) Object.assign(j, { endedAt: at, result: 'Lost' });
      jobs.push({ job: m[2], startedAt: at, endedAt: null, result: null });
    } else {
      const open = jobs.findLast((j) => j.job === m[3] && j.endedAt == null);
      if (open) Object.assign(open, { endedAt: at, result: m[4] });
    }
  }
  return jobs.reverse();
}

/** .runner 의 gitHubUrl → owner/repo */
export const repoOf = (url: string | undefined) => url?.match(/github\.com\/([^/]+\/[^/]+?)\/?$/)?.[1] ?? null;
