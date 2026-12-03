import { useEffect, useMemo, useRef, useState } from 'react';
import { Graph, type IElementEvent } from '@antv/g6';
import { LocateFixed, Minus, Plus } from 'lucide-react';
import type { LearningAtlas } from '@okm/types';
import type { AtlasPoint } from './atlas-layout.worker';
import { indexAtlas } from './atlas-model';
import { getEntryValue, setEntryValue } from './navigation/NavigationProvider';

type Camera = {
  zoom: number;
  position: [number, number];
  width: number;
  height: number;
};
type Label = {
  id: string;
  text: string;
  x: number;
  y: number;
  center: boolean;
};
const layouts = new WeakMap<LearningAtlas, AtlasPoint[]>();
function captureCamera(graph: Graph, element: HTMLElement): Camera {
  const position = graph.getPosition();
  return {
    zoom: graph.getZoom(),
    position: [position[0], position[1]],
    width: element.clientWidth,
    height: element.clientHeight,
  };
}
const motion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? false
    : { duration: 220, easing: 'ease-out' };

export default function AtlasCanvas({
  graph: data,
  scope,
  entryId,
  selected,
  highlighted,
  colors,
  onSelect,
}: {
  graph: LearningAtlas;
  scope: string;
  entryId: string;
  selected: string;
  highlighted: Set<string>;
  colors: Map<string, string>;
  onSelect: (id: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<Graph | null>(null);
  const readyGraph = useRef<Graph | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const callback = useRef(onSelect);
  callback.current = onSelect;
  const selection = useRef({ selected, highlighted, entryId });
  selection.current = { selected, highlighted, entryId };
  const cameraKey = useRef('');
  const cameraEntry = useRef('');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [labels, setLabels] = useState<Label[]>([]);
  const [hover, setHover] = useState('');
  const refreshLabels = useRef<() => void>(() => {});
  const index = useMemo(() => indexAtlas(data), [data]);

  useEffect(() => {
    if (!host.current) return;
    const element = host.current;
    let disposed = false;
    let rendered = false;
    let labelFrame = 0;
    let viewportWidth = window.innerWidth;
    let viewportHeight = window.innerHeight;
    let worker: Worker | undefined;
    setReady(false);
    setError('');
    setLabels([]);
    setHover('');
    const graph = new Graph({
      container: element,
      width: Math.max(1, element.clientWidth),
      height: Math.max(1, element.clientHeight),
      animation: false,
      padding: 65,
      zoomRange: [0.04, 5],
      behaviors: ['drag-canvas', 'zoom-canvas'],
      node: {
        style: { label: false, cursor: 'pointer' },
        state: {
          faded: { opacity: 0.1 },
          related: { opacity: 1, lineWidth: 2, stroke: '#f9faf5' },
          selected: {
            opacity: 1,
            size: 32,
            fill: '#197765',
            lineWidth: 4,
            stroke: '#b9dfcd',
            halo: true,
            haloStroke: '#9ac7b3',
            haloLineWidth: 8,
          },
        },
      },
      edge: {
        style: { stroke: '#8cae9f', opacity: 0.3, lineWidth: 1 },
        state: {
          faded: { opacity: 0.035 },
          related: { opacity: 0.9, stroke: '#548d79', lineWidth: 1.5 },
        },
      },
    });
    instance.current = graph;
    const sorted = [...data.nodes].sort(
      (a, b) =>
        (index.adjacent.get(b.id)?.length || 0) -
          (index.adjacent.get(a.id)?.length || 0) ||
        a.name.localeCompare(b.name, 'zh-CN'),
    );
    function updateLabels() {
      cancelAnimationFrame(labelFrame);
      labelFrame = requestAnimationFrame(() => {
        if (disposed || !rendered) return;
        const { selected: current, highlighted: related } = selection.current;
        const candidates = current
          ? sorted
              .filter((node) => related.has(node.id))
              .sort(
                (a, b) => Number(b.id === current) - Number(a.id === current),
              )
          : sorted;
        const occupied: Array<{ x: number; y: number; width: number }> = [];
        const next: Label[] = [];
        for (const node of candidates) {
          const position = graph.getElementPosition(node.id);
          const [x, y] = graph.getViewportByCanvas(position);
          const width = Math.min(190, node.name.length * 12 + 22);
          if (
            x < width / 2 ||
            x > element.clientWidth - width / 2 ||
            y < 24 ||
            y > element.clientHeight - 48
          )
            continue;
          if (
            occupied.some(
              (box) =>
                Math.abs(box.x - x) < (box.width + width) / 2 + 10 &&
                Math.abs(box.y - y) < 48,
            )
          )
            continue;
          occupied.push({ x, y, width });
          next.push({
            id: node.id,
            text: node.name,
            x,
            y: y + 12,
            center: node.id === current,
          });
          if (next.length >= (current ? 24 : 18)) break;
        }
        setLabels(next);
      });
    }
    refreshLabels.current = updateLabels;
    graph.on('aftertransform', () => {
      updateLabels();
      if (cameraKey.current)
        setEntryValue(
          `camera:${scope}`,
          captureCamera(graph, element),
          cameraEntry.current,
        );
    });
    graph.on('node:click', (event) =>
      callback.current((event as IElementEvent).target.id),
    );
    graph.on('node:pointerenter', (event) =>
      setHover((event as IElementEvent).target.id),
    );
    graph.on('node:pointerleave', () => setHover(''));
    graph.on('canvas:click', () => callback.current(''));
    const remember = () => {
      if (!cameraKey.current) return;
      setEntryValue(
        `camera:${scope}`,
        captureCamera(graph, element),
        cameraEntry.current,
      );
    };
    const observer = new ResizeObserver(() => {
      if (disposed || !element.clientWidth || !element.clientHeight) return;
      const viewportChanged =
        viewportWidth !== window.innerWidth ||
        viewportHeight !== window.innerHeight;
      viewportWidth = window.innerWidth;
      viewportHeight = window.innerHeight;
      graph.resize(element.clientWidth, element.clientHeight);
      // Opening a reading panel must not overwrite the saved overview camera.
      if (rendered && viewportChanged) {
        queue.current = queue.current
          .catch(() => {})
          .then(async () => {
            if (disposed) return;
            const current = selection.current.selected;
            if (cameraKey.current !== `${scope}:${selection.current.entryId}`)
              return;
            if (current) await graph.focusElement(current, false);
            else await graph.fitView(undefined, false);
            if (!disposed) {
              remember();
              updateLabels();
            }
          });
      } else updateLabels();
    });
    observer.observe(element);
    async function render(points: AtlasPoint[]) {
      if (disposed) return;
      const positions = new Map(points.map((point) => [point.id, point]));
      graph.setData({
        nodes: data.nodes.map((node) => ({
          id: node.id,
          type: node.kind === 'method' ? 'diamond' : 'circle',
          style: {
            x: positions.get(node.id)?.x || 0,
            y: positions.get(node.id)?.y || 0,
            size: Math.min(
              27,
              10 + Math.sqrt(index.adjacent.get(node.id)?.length || 0) * 2.6,
            ),
            fill: colors.get(node.id) || '#879b90',
          },
        })),
        edges: data.edges.map((edge) => ({
          id: edge.id,
          source: edge.from_id,
          target: edge.to_id,
          style: { endArrow: edge.directionality === 'directed' },
        })),
      });
      await graph.render();
      if (disposed) return;
      rendered = true;
      const saved = getEntryValue<Camera | null>(
        `camera:${scope}`,
        null,
        selection.current.entryId,
      );
      const restorable =
        saved &&
        saved.width === element.clientWidth &&
        saved.height === element.clientHeight;
      if (restorable) {
        await graph.zoomTo(saved.zoom, false);
        await graph.translateTo(saved.position, false);
      } else await graph.fitView(undefined, false);
      if (disposed) return;
      cameraKey.current = restorable
        ? `${scope}:${selection.current.entryId}`
        : '';
      cameraEntry.current = selection.current.entryId;
      if (restorable) remember();
      readyGraph.current = graph;
      updateLabels();
      setReady(true);
    }
    const fail = (reason: unknown) => {
      if (!disposed)
        setError(reason instanceof Error ? reason.message : String(reason));
    };
    const cached = layouts.get(data);
    if (cached) void render(cached).catch(fail);
    else {
      worker = new Worker(
        new URL('./atlas-layout.worker.ts', import.meta.url),
        { type: 'module' },
      );
      worker.onmessage = (
        event: MessageEvent<{ points?: AtlasPoint[]; error?: string }>,
      ) => {
        if (event.data.error) {
          fail(event.data.error);
          return;
        }
        if (!event.data.points) {
          fail('没有收到图谱布局');
          return;
        }
        layouts.set(data, event.data.points);
        void render(event.data.points).catch(fail);
        worker?.terminate();
      };
      worker.onerror = () => fail('图谱布局加载失败，请重试');
      worker.postMessage({
        nodes: data.nodes.map((node) => ({
          id: node.id,
          group: node.book_ids[0] || 'unassigned',
        })),
        edges: data.edges,
      });
    }
    return () => {
      disposed = true;
      observer.disconnect();
      worker?.terminate();
      cancelAnimationFrame(labelFrame);
      remember();
      cameraKey.current = '';
      readyGraph.current = null;
      instance.current = null;
      graph.destroy();
    };
  }, [data, scope, colors, index, attempt]);

  useEffect(() => {
    const graph = instance.current;
    if (!graph || !ready || readyGraph.current !== graph) return;
    setHover('');
    let cancelled = false;
    queue.current = queue.current
      .catch(() => {})
      .then(async () => {
        if (cancelled || instance.current !== graph) return;
        const states: Record<string, string[]> = {};
        for (const node of data.nodes)
          states[node.id] = !selected
            ? []
            : node.id === selected
              ? ['selected']
              : highlighted.has(node.id)
                ? ['related']
                : ['faded'];
        for (const edge of data.edges)
          states[edge.id] = !selected
            ? []
            : highlighted.has(edge.from_id) && highlighted.has(edge.to_id)
              ? ['related']
              : ['faded'];
        await graph.setElementState(states, false);
        if (cancelled || instance.current !== graph) return;
        const nextKey = `${scope}:${entryId}`;
        if (nextKey !== cameraKey.current) {
          if (cameraKey.current)
            setEntryValue(
              `camera:${scope}`,
              captureCamera(graph, host.current!),
              cameraEntry.current,
            );
          const saved = getEntryValue<Camera | null>(
            `camera:${scope}`,
            null,
            entryId,
          );
          cameraKey.current = nextKey;
          cameraEntry.current = entryId;
          if (
            saved &&
            saved.width === host.current?.clientWidth &&
            saved.height === host.current?.clientHeight
          ) {
            await graph.zoomTo(saved.zoom, motion());
            if (cancelled || instance.current !== graph) return;
            await graph.translateTo(saved.position, motion());
          } else if (selected) {
            await graph.zoomTo(Math.max(1.3, graph.getZoom()), motion());
            if (cancelled || instance.current !== graph) return;
            await graph.focusElement(selected, motion());
          } else await graph.fitView(undefined, motion());
        }
        refreshLabels.current();
      })
      .catch((reason) => {
        if (!cancelled)
          setError(reason instanceof Error ? reason.message : '图谱更新失败');
      });
    return () => {
      cancelled = true;
    };
  }, [selected, highlighted, ready, data, scope, entryId]);

  const hovered = index.nodes.get(hover);
  return (
    <div className="atlas-canvas-shell">
      <div
        className="atlas-canvas"
        ref={host}
        role="img"
        aria-label={`当前知识图谱，共 ${data.nodes.length} 个知识、${data.edges.length} 条关系。可通过搜索、教材筛选和知识列表访问所有知识。`}
      />
      <div className="atlas-labels">
        {labels.map((label) => (
          <button
            key={label.id}
            className={label.center ? 'selected' : ''}
            style={{ left: label.x, top: label.y }}
            onClick={() => onSelect(label.id)}
            title={label.text}
          >
            {label.text}
          </button>
        ))}
      </div>
      {!ready && !error && (
        <div className="atlas-loading" role="status">
          <span className="atlas-spinner" />
          正在展开知识全景<span>布局在后台计算，稍后即可探索</span>
        </div>
      )}
      {error && (
        <div className="atlas-loading" role="alert">
          <p>{error}</p>
          <button onClick={() => setAttempt((value) => value + 1)}>
            重新加载图谱
          </button>
        </div>
      )}
      {hovered && (
        <div className="atlas-hover" role="status">
          <strong>{hovered.name}</strong>
          <span>点击探索关联知识</span>
        </div>
      )}
      <div className="atlas-camera" aria-label="图谱缩放">
        <button
          aria-label="放大图谱"
          disabled={!ready}
          onClick={() => void instance.current?.zoomBy(1.35, motion())}
        >
          <Plus size={18} />
        </button>
        <button
          aria-label="缩小图谱"
          disabled={!ready}
          onClick={() => void instance.current?.zoomBy(1 / 1.35, motion())}
        >
          <Minus size={18} />
        </button>
        <button
          aria-label="适应画布"
          disabled={!ready}
          onClick={() => void instance.current?.fitView(undefined, motion())}
        >
          <LocateFixed size={18} />
        </button>
      </div>
    </div>
  );
}
