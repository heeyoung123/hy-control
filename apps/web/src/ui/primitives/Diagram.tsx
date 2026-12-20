import type { CSSProperties } from 'react';
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type Node,
  type Edge,
  type NodeTypes,
  type EdgeTypes,
} from '@xyflow/react';
import '@xyflow/react/style.css';
import type { Tone } from '../tone';

const hidden: CSSProperties = { opacity: 0, width: 1, height: 1, minWidth: 0, minHeight: 0, border: 0 };
export const DiagramPort = ({
  direction,
  side = 'vertical',
  id,
}: {
  direction: 'source' | 'target';
  side?: 'vertical' | 'horizontal';
  id?: string;
}) => (
  <Handle
    type={direction}
    position={
      side === 'horizontal'
        ? direction === 'source'
          ? Position.Right
          : Position.Left
        : direction === 'source'
          ? Position.Bottom
          : Position.Top
    }
    id={id}
    style={hidden}
    isConnectable={false}
  />
);

const flowTheme = {
  '--xy-background-color': 'transparent',
  '--xy-edge-label-background-color': 'var(--color-paper)',
  '--xy-minimap-background-color': 'var(--color-panel)',
  '--xy-minimap-mask-background-color': 'var(--color-map-mask)',
  '--xy-controls-button-background-color': 'var(--color-panel)',
  '--xy-controls-button-background-color-hover': 'var(--color-sunken)',
  '--xy-controls-button-color': 'var(--color-ink-muted)',
  '--xy-controls-button-border-color': 'var(--color-line)',
} as CSSProperties;

export const DiagramCanvas = ({
  nodes,
  edges,
  nodeTypes,
  edgeTypes,
}: {
  nodes: Node[];
  edges: Edge[];
  nodeTypes: NodeTypes;
  edgeTypes: EdgeTypes;
}) => (
  <div
    className="h-[calc(100vh-260px)] min-h-[620px] overflow-hidden rounded-2xl border border-line bg-paper"
    style={flowTheme}
  >
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      forceColorMode="dark"
      fitView
      fitViewOptions={{ padding: 0.12 }}
      minZoom={0.2}
      maxZoom={1.6}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
    >
      <Background gap={22} size={1.2} color="var(--color-line)" />
      <Controls showInteractive={false} position="bottom-left" />
      <MiniMap
        pannable
        zoomable
        position="top-right"
        nodeBorderRadius={8}
        nodeColor={(node) => {
          const tone = (node.data as { tone?: Tone }).tone;
          return tone ? `var(--color-${tone === 'off' ? 'ink-faint' : tone})` : 'var(--color-sunken)';
        }}
      />
    </ReactFlow>
  </div>
);
