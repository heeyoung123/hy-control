import { useQuery } from '@tanstack/react-query';
import { api, type Container, type ContainerStats, type IpStatus, type Site, type SystemInfo } from '../api';
import { buildTopology } from '../topology';
import { TopologyGraph } from '../components/TopologyGraph';

export const Topology = () => {
  const ip = useQuery({ queryKey: ['ip'], queryFn: () => api<IpStatus>('/ip') });
  const sys = useQuery({ queryKey: ['system'], queryFn: () => api<SystemInfo>('/system'), refetchInterval: 5000 });
  const sites = useQuery({ queryKey: ['sites'], queryFn: () => api<Site[]>('/sites'), refetchInterval: 60_000 });
  const containers = useQuery({
    queryKey: ['containers'],
    queryFn: () => api<Container[]>('/containers'),
    refetchInterval: 5000,
  });
  const stats = useQuery({
    queryKey: ['containerStats'],
    queryFn: () => api<Record<string, ContainerStats>>('/containers/stats'),
  });

  const ready = sites.data && containers.data;
  const { nodes, edges, problems } = ready
    ? buildTopology({ ip: ip.data, sites: sites.data!, containers: containers.data!, stats: stats.data, sys: sys.data })
    : { nodes: [], edges: [], problems: 0 };

  return (
    <TopologyGraph
      nodes={nodes}
      edges={edges}
      problems={problems}
      ready={!!ready}
      error={sites.error ?? containers.error}
    />
  );
};
