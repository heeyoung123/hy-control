// 페이지에서는 토큰 이름만 선택하고 실제 스타일은 UI 계층에서 관리.
export const space = {
  none: '0',
  xs: 'var(--spacing-ui-xs)',
  sm: 'var(--spacing-ui-sm)',
  md: 'var(--spacing-ui-md)',
  lg: 'var(--spacing-ui-lg)',
  xl: 'var(--spacing-ui-xl)',
  '2xl': 'var(--spacing-ui-2xl)',
} as const;
export type Space = keyof typeof space;
export const textSize = {
  micro: 'text-micro',
  caption: 'text-caption',
  xs: 'text-xs',
  sm: 'text-sm',
  base: 'text-base',
  lg: 'text-lg',
  xl: 'text-xl',
  stat: 'text-2xl',
  address: 'text-address',
  title: 'text-2xl sm:text-3xl',
} as const;
export type TextSize = keyof typeof textSize;
export const textColor = {
  default: 'text-ink',
  muted: 'text-ink-muted',
  faint: 'text-ink-faint',
  accent: 'text-accent',
  ok: 'text-ok',
  warn: 'text-warn',
  bad: 'text-bad',
  off: 'text-ink-faint',
} as const;
export type TextColor = keyof typeof textColor;
export const columns = {
  one: 'grid-cols-1',
  map: 'grid-cols-1 lg:grid-cols-[2fr_1fr]',
  dashboard: 'grid-cols-1 lg:grid-cols-12',
  sites: 'grid-cols-1 sm:grid-cols-3',
  checks: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
  charts: 'grid-cols-1 md:grid-cols-2',
  stats: 'grid-cols-2 md:grid-cols-5',
  bots: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
} as const;
export const columnSpan = { auto: '', wide: 'lg:col-span-7', narrow: 'lg:col-span-5', full: 'md:col-span-2', all: 'lg:col-span-12' } as const;

export const dataColor = { normal: 'var(--color-chart-normal)', scanner: 'var(--color-chart-scanner)' } as const;
export type DataTone = keyof typeof dataColor;

// 표면·슬롯의 스타일 조합. 업무 컴포넌트는 변형 이름만 선택.
export const frameVariants = {
  plain: '',
  app: 'mx-auto max-w-6xl px-4 pb-16 sm:px-6',
  appHeader: 'pt-8 pb-6 sm:pt-12',
  main: 'mt-2',
  navigation: 'mt-7 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3',
  panel: 'min-w-0 overflow-hidden rounded-panel border bg-panel',
  panelHeader: 'flex flex-wrap items-center gap-2 border-b border-line px-4 py-3.5',
  panelBody: 'p-4',
  code: 'flex items-center gap-2 rounded-md border border-line bg-paper px-3 py-2',
  wide: 'relative left-1/2 w-[calc(100vw-2rem)] max-w-[1680px] -translate-x-1/2',
  diagram: 'h-[calc(100vh-260px)] min-h-[620px] overflow-hidden rounded-2xl border border-line bg-paper',
  endpoint: 'w-[300px] rounded-2xl border bg-panel p-4 shadow-[0_8px_40px_-16px_var(--color-accent)]',
  proxy: 'w-[300px] rounded-2xl border bg-panel shadow-[0_8px_40px_-20px_var(--color-ok)]',
  host: 'size-full rounded-3xl border border-line bg-panel/40 shadow-[inset_0_1px_0_var(--color-highlight)] backdrop-blur-[1px]',
  network: 'size-full rounded-2xl border border-dashed border-ink-faint/40 bg-paper/30',
  container: 'flex flex-col overflow-hidden rounded-xl border bg-panel',
  domainList: 'px-4 py-2',
  proxyHeader: 'flex items-center gap-2 border-b border-line px-4 py-3',
  hostHeader: 'flex h-16 items-center gap-3 border-b border-line/70 px-6',
  networkHeader: 'flex h-10 items-center gap-2 px-4 text-ink-faint',
  nodeHeader: 'flex items-center gap-2 px-3 pt-2.5 pb-2',
  nodeImage: 'truncate px-3',
  nodeTags: 'mt-2.5 flex flex-wrap gap-1 px-3',
  nodeFooter: 'mt-auto space-y-1.5 border-t border-line/70 px-3 py-2.5',
  iconTile: 'grid size-8 place-items-center rounded-lg border border-line bg-paper text-accent',
  statusPill: 'flex items-center gap-1.5 rounded-md bg-paper px-1.5 py-0.5',
  rankingDetail: 'w-20 text-right',
} as const;
export const frameTone = {
  default: 'border-line',
  bad: 'border-bad',
  running: 'border-line shadow-[0_10px_30px_-18px_var(--color-ok)]',
  stopped: 'border-dashed border-line opacity-55',
  alert: 'border-bad shadow-[0_0_32px_-8px_var(--color-bad)]',
} as const;
