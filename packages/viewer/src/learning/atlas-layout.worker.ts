import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationNodeDatum,
} from 'd3-force';

export interface AtlasLayoutInput {
  nodes: Array<{ id: string; group: string }>;
  edges: Array<{ from_id: string; to_id: string }>;
}
export interface AtlasPoint {
  id: string;
  x: number;
  y: number;
}
interface LayoutNode extends SimulationNodeDatum {
  id: string;
  targetX: number;
  targetY: number;
}

// Work happens off the main thread. Input order and d3's seeded random source keep
// the map stable between visits. Textbook grouping is spatial, never a new edge.
self.onmessage = (event: MessageEvent<AtlasLayoutInput>) => {
  try {
    const { nodes: input, edges } = event.data;
    const groups = new Map<string, typeof input>();
    for (const node of input) {
      const group = groups.get(node.group) || [];
      group.push(node);
      groups.set(node.group, group);
    }
    const columns = Math.max(1, Math.ceil(Math.sqrt(groups.size * 1.6)));
    const spacing = Math.max(
      380,
      Math.sqrt(
        Math.max(1, ...[...groups.values()].map((group) => group.length)),
      ) * 34,
    );
    const nodes: LayoutNode[] = [];
    [...groups.values()].forEach((group, groupIndex) => {
      const targetX = (groupIndex % columns) * spacing;
      const targetY = Math.floor(groupIndex / columns) * spacing * 0.85;
      group.forEach((node, index) => {
        const angle = index * 2.399963229728653;
        const radius = Math.sqrt(index + 1) * 18;
        nodes.push({
          id: node.id,
          targetX,
          targetY,
          x: targetX + Math.cos(angle) * radius,
          y: targetY + Math.sin(angle) * radius,
        });
      });
    });
    const links = edges.map((edge) => ({
      source: edge.from_id,
      target: edge.to_id,
    }));
    const simulation = forceSimulation(nodes)
      .stop()
      .force('charge', forceManyBody().strength(-80).distanceMax(380))
      .force(
        'link',
        forceLink<LayoutNode, (typeof links)[number]>(links)
          .id((node) => node.id)
          .distance(48)
          .strength(0.25),
      )
      .force('collide', forceCollide(13))
      .force('x', forceX<LayoutNode>((node) => node.targetX).strength(0.025))
      .force('y', forceY<LayoutNode>((node) => node.targetY).strength(0.025));
    simulation.tick(200);
    self.postMessage({
      points: nodes.map((node) => ({
        id: node.id,
        x: node.x || 0,
        y: node.y || 0,
      })),
    });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : '图谱布局失败',
    });
  }
};
