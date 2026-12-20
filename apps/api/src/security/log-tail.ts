import { open, stat } from 'node:fs/promises';

/**
 * 계속 자라는 로그 파일을 끝까지 따라 읽는다 (tail -F).
 * 파일이 작아지면(logrotate) 처음부터 다시. 마지막 줄이 덜 써졌으면 다음 번에 이어 붙인다.
 */
export class LogTail {
  private offset = 0;
  private rest = '';
  private ino = 0;

  constructor(private readonly path: string) {}

  /** 처음 부를 때는 파일 전체, 그다음부터는 새로 붙은 줄만 */
  async read(): Promise<string[]> {
    const st = await stat(this.path).catch(() => null);
    if (!st) return [];
    if (st.ino !== this.ino || st.size < this.offset) {
      this.ino = st.ino;
      this.offset = 0;
      this.rest = '';
    }
    if (st.size === this.offset) return [];
    const fh = await open(this.path, 'r');
    try {
      const buf = Buffer.alloc(st.size - this.offset);
      await fh.read(buf, 0, buf.length, this.offset);
      this.offset = st.size;
      const lines = (this.rest + buf.toString('utf8')).split('\n');
      this.rest = lines.pop() ?? '';
      return lines;
    } finally {
      await fh.close();
    }
  }
}
