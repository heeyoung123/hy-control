import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { api, uptimeText, type SystemInfo } from './api';
import { AppShell } from './ui';
import { Dashboard } from './pages/Dashboard';
import { Containers } from './pages/Containers';
import { Sites } from './pages/Sites';
import { Topology } from './pages/Topology';
import { Status } from './pages/Status';
import { Security } from './pages/Security';
import './index.css';

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchInterval: 10_000, retry: 1 } } });

// ponytail: 화면 전환만 필요해서 라우터 없이 탭 상태로. URL 공유/뒤로가기 필요하면 react-router.
const PAGES = {
  대시보드: Dashboard,
  구조도: Topology,
  서버상태: Status,
  보안: Security,
  컨테이너: Containers,
  도메인: Sites,
};
type PageName = keyof typeof PAGES;
const PAGE_NAMES = Object.keys(PAGES) as PageName[];

const App = () => {
  const [page, setPage] = useState<PageName>('대시보드');
  const { data: sys, isError } = useQuery({
    queryKey: ['system'],
    queryFn: () => api<SystemInfo>('/system'),
    refetchInterval: 5000,
  });
  const Page = PAGES[page];

  return (
    <AppShell
      hostname={sys?.hostname}
      connection={isError ? 'bad' : sys ? 'ok' : 'off'}
      uptime={sys ? uptimeText(sys.uptime) : undefined}
      pages={PAGE_NAMES}
      page={page}
      onPageChange={setPage}
    >
      <Page key={page} />
    </AppShell>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
