// TTY 없는 컨테이너 출력(로그, exec)은 [stream(1) 0 0 0 size(4 BE)] 헤더 + payload 반복. stream 1=stdout, 2=stderr.
// TTY 컨테이너는 헤더 없이 원문 그대로.

/** 바이너리 그대로 stdout / stderr 로 나눈다 (pg_dump 처럼 이진 출력용) */
export function demux(buf: Buffer): { stdout: Buffer; stderr: Buffer } {
  const framed = buf.length >= 8 && buf[0] <= 2 && buf[1] === 0 && buf[2] === 0 && buf[3] === 0;
  if (!framed) return { stdout: buf, stderr: Buffer.alloc(0) };
  const out: Buffer[] = [];
  const err: Buffer[] = [];
  for (let i = 0; i + 8 <= buf.length; ) {
    const size = buf.readUInt32BE(i + 4);
    (buf[i] === 2 ? err : out).push(buf.subarray(i + 8, i + 8 + size));
    i += 8 + size;
  }
  return { stdout: Buffer.concat(out), stderr: Buffer.concat(err) };
}

/** 로그 보기용: 두 흐름을 순서대로 이어 붙인 글 */
export function demuxLogs(buf: Buffer): string {
  const framed = buf.length >= 8 && buf[0] <= 2 && buf[1] === 0 && buf[2] === 0 && buf[3] === 0;
  if (!framed) return buf.toString();
  let out = '';
  for (let i = 0; i + 8 <= buf.length; ) {
    const size = buf.readUInt32BE(i + 4);
    out += buf.subarray(i + 8, i + 8 + size).toString();
    i += 8 + size;
  }
  return out;
}
