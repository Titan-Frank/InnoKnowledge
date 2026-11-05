import { useEffect, useRef, useState } from 'react';
import { Graph } from '@antv/g6';
import type { LearningNetwork } from '@okm/types';

type Size = { width: number; height: number };
type Snapshot = Size & { zoom: number; position: [number, number]; nodes: Record<string, [number, number]> };
const snapshots = new Map<string, Snapshot>();
const motion = { duration: 260, easing: 'ease-out' };

export default function NetworkCanvas({ data, scope, onSelect }: { data: LearningNetwork; scope: string; onSelect: (id: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const callback = useRef(onSelect); callback.current = onSelect;
  const graphRef = useRef<Graph | null>(null);
  const rendered = useRef(false);
  const ids = useRef<string[]>([]);
  const drawnKey = useRef('');
  const drawnSize = useRef<Size>({ width: 1, height: 1 });
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const key = `${scope}:${data.center.id}:${data.neighborhood?.hops || 1}`;

  function remember(graph: Graph) {
    if (!rendered.current || !drawnKey.current) return;
    const positions: Snapshot['nodes'] = {};
    for (const id of ids.current) {
      try { const point = graph.getElementPosition(id); positions[id] = [point[0], point[1]]; } catch { /* Element may be exiting. */ }
    }
    const point = graph.getPosition();
    snapshots.set(drawnKey.current, { ...drawnSize.current, zoom: graph.getZoom(), position: [point[0], point[1]], nodes: positions });
  }

  useEffect(() => {
    if (!el.current) return;
    const box = el.current;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const graph = new Graph({
      container: box, width: Math.max(1, box.clientWidth), height: Math.max(1, box.clientHeight),
      behaviors: ['drag-canvas', 'zoom-canvas', 'drag-element'],
      animation: reducedMotion.matches ? false : motion,
      node: { animation: { enter: 'fade', update: [{ fields: ['x', 'y', 'opacity'], ...motion }], exit: 'fade' } },
      edge: { animation: { enter: 'fade', update: 'path-in', exit: 'fade' } },
    });
    graphRef.current = graph; rendered.current = false; drawnKey.current = '';
    const updateMotion = () => graph.setOptions({ animation: reducedMotion.matches ? false : motion });
    reducedMotion.addEventListener('change', updateMotion);
    const themeObserver = new MutationObserver(() => {
      queue.current = queue.current.catch(() => {}).then(async () => {
        if (graphRef.current !== graph || !rendered.current) return;
        const labelFill = document.documentElement.dataset.theme === 'dark' ? '#d8e8da' : '#31544b';
        graph.updateNodeData(graph.getNodeData().map(node => ({ id: node.id, style: { labelFill } })));
        await graph.draw();
      }).catch(error => { if (graphRef.current === graph) console.error('图谱主题更新失败', error); });
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    graph.on('node:click', event => {
      const target = (event as unknown as { target?: { id?: string } }).target;
      if (target?.id) callback.current(target.id);
    });
    const measure = () => {
      const width = box.clientWidth; const height = box.clientHeight;
      if (width && height) setSize(previous => Math.abs(previous.width - width) > 1 || Math.abs(previous.height - height) > 1 ? { width, height } : previous);
    };
    const observer = new ResizeObserver(measure); observer.observe(box); measure();
    return () => {
      observer.disconnect(); themeObserver.disconnect(); reducedMotion.removeEventListener('change', updateMotion);
      remember(graph); graphRef.current = null; rendered.current = false; graph.destroy();
    };
  }, []);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph || !size.width || !size.height) return;
    let cancelled = false;
    queue.current = queue.current.catch(() => {}).then(async () => {
      if (cancelled || graphRef.current !== graph) return;
      const centerChanged = drawnKey.current !== key;
      const resized = drawnSize.current.width !== size.width || drawnSize.current.height !== size.height;
      remember(graph);
      const previous = snapshots.get(key);
      const existing: Record<string, [number, number]> = {};
      if (previous) for (const [id, point] of Object.entries(previous.nodes)) existing[id] = [point[0] * size.width / previous.width, point[1] * size.height / previous.height];
      const cx = size.width / 2; const cy = size.height / 2;
      const labelColor = document.documentElement.dataset.theme === 'dark' ? '#d8e8da' : '#31544b';
      const unique = data.neighborhood ? data.neighborhood.nodes.filter(node => node.id !== data.center.id).slice(0, 39) : [...new Map(data.relations.filter(relation => relation.node.id !== data.center.id).map(relation => [relation.node.id, { ...relation.node, depth: 1 }])).values()].slice(0, 39);
      const maxDepth = Math.max(1, ...unique.map(node => node.depth));
      const centerPosition = existing[data.center.id] || [cx, cy];
      const radiusX = Math.max(55, size.width / 2 - Math.min(140, size.width * .22));
      const radiusY = Math.max(45, size.height / 2 - 55);
      const nodes = [{ id: data.center.id, style: { x: centerPosition[0], y: centerPosition[1], size: 46, fill: '#197765', cursor: 'pointer' as const, labelText: data.center.name, labelPlacement: 'bottom' as const, labelFill: labelColor, labelWordWrap: true, labelMaxWidth: 150, labelMaxLines: 2, labelFontSize: 13 } }, ...unique.map((node, index) => {
        const peers = unique.filter(peer => peer.depth === node.depth);
        const ring = data.neighborhood ? node.depth / maxDepth : unique.length > 16 && index % 2 ? .66 : 1;
        const angle = 2 * Math.PI * peers.findIndex(peer => peer.id === node.id) / Math.max(peers.length, 1) - Math.PI / 2 + (node.depth % 2 ? 0 : .2);
        const position = existing[node.id] || [cx + radiusX * ring * Math.cos(angle), cy + radiusY * ring * Math.sin(angle)];
        const placement = data.neighborhood ? Math.cos(angle) > .35 ? 'right' as const : Math.cos(angle) < -.35 ? 'left' as const : Math.sin(angle) < 0 ? 'top' as const : 'bottom' as const : 'bottom' as const;
        return { id: node.id, style: { x: position[0], y: position[1], size: node.depth === 1 ? 24 : 19, fill: node.depth === 1 ? '#9bc5b5' : node.depth === 2 ? '#a8bcd0' : '#c5b695', cursor: 'pointer' as const, labelText: node.name, labelPlacement: placement, labelFill: labelColor, labelWordWrap: true, labelMaxWidth: data.neighborhood ? 88 : 120, labelMaxLines: 2, labelFontSize: data.neighborhood ? 11 : 12 } };
      })];
      const visibleIds = new Set([data.center.id, ...unique.map(node => node.id)]);
      const edges = (data.neighborhood?.edges || [...data.relations, ...(data.interconnections || [])]).filter(relation => visibleIds.has(relation.from_id) && visibleIds.has(relation.to_id)).slice(0, 80).map(relation => ({ id: relation.id, source: relation.from_id, target: relation.to_id, style: { stroke: '#a6bdb1', lineWidth: 1, endArrow: relation.directionality === 'directed' } }));
      graph.resize(size.width, size.height); graph.setData({ nodes, edges });
      if (rendered.current) await graph.draw(); else await graph.render();
      if (cancelled || graphRef.current !== graph) return;
      rendered.current = true; ids.current = nodes.map(node => node.id); drawnKey.current = key; drawnSize.current = size;
      const animation = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : motion;
      if (centerChanged) {
        await graph.zoomTo(previous?.zoom ?? 1, animation);
        if (cancelled || graphRef.current !== graph) return;
        await graph.translateTo(previous?.position ?? [0, 0], animation);
      } else if (resized) await graph.fitView({ when: 'overflow' }, false);
    }).catch(error => { if (graphRef.current === graph) console.error('知识网络更新失败', error); });
    return () => { cancelled = true; };
  }, [data, key, size]);

  return <div className="learning-canvas-wrap"><div ref={el} className="learning-canvas" aria-label="局部知识关系图" /><button className="network-fit" onClick={() => { void graphRef.current?.fitView(undefined, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : motion); }}>适应画布</button></div>;
}
