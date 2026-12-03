import type { ApiUnit, LearningAtlas, LearningCatalog, LearningNetwork, LearningNetworkEntry, LearningSectionUnits, MetaResponse, OutlineData, SearchResponse, PublicTextbookIndex, PublicTextbookPdf } from '@okm/types';
import { PUBLIC_ARTIFACT_MODE, publicArtifactPath } from '@/lib/runtime';
import { createPublicArtifactMeta, searchPublicArtifactNodes, type PublicArtifactGraph, type PublicArtifactManifest, type PublicArtifactUnitIndex } from '@/services/public-artifact';

const cache = new Map<string, unknown>();
const inflight = new Map<string, { promise: Promise<unknown>; controller: AbortController; users: number }>();
function get<T>(url: string, signal?: AbortSignal): Promise<T> {
  if (cache.has(url)) return Promise.resolve(cache.get(url) as T);
  let request = inflight.get(url);
  if (!request) {
    const controller = new AbortController();
    const promise = fetch(url, { signal: controller.signal }).then(async response => {
      if (!response.ok) { const body = await response.json().catch(() => null) as { error?: string } | null; throw new Error(body?.error || `请求失败 (${response.status})`); }
      const value: unknown = await response.json(); cache.set(url, value); return value;
    }).finally(() => { if (inflight.get(url)?.controller === controller) inflight.delete(url); });
    request = { promise, controller, users: 0 }; inflight.set(url, request);
  }
  const active = request; active.users++;
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const release = () => { if (settled) return false; settled = true; active.users--; signal?.removeEventListener('abort', abort); return true; };
    const abort = () => { if (!release()) return; if (!active.users) { inflight.delete(url); active.controller.abort(); } reject(new DOMException('请求已取消', 'AbortError')); };
    if (signal?.aborted) { abort(); return; }
    signal?.addEventListener('abort', abort, { once: true });
    active.promise.then(value => { if (release()) resolve(value as T); }, error => { if (release()) reject(error); });
  });
}
const api = (source: string) => `/api/source/${encodeURIComponent(source)}`;
const manifest = (signal?: AbortSignal) => get<PublicArtifactManifest>(publicArtifactPath('manifest.json'), signal);
interface PublicLearningIndex {
  catalog: LearningCatalog;
  books: Record<string, { outline: OutlineData; anchors: Record<string, string[]>; nodes: string[] }>;
}
const graph = async (signal?: AbortSignal) => {
  const m = await manifest(signal);
  return get<PublicArtifactGraph>(publicArtifactPath(m.files?.learning_graph || 'data/graph.json'), signal);
};
const learningIndex = async (signal?: AbortSignal): Promise<PublicLearningIndex> => {
  const m = await manifest(signal);
  if (m.files?.learning) return get<PublicLearningIndex>(publicArtifactPath(m.files.learning), signal);
  return { catalog: { dataset_id: m.source_database?.dataset_id || 'main', books: (m.source_database?.sources || []).map(row => ({ book_id: String(row.book_id || ''), title: String(row.title || row.book_id || '') })).filter(book => book.book_id) }, books: {} };
};
export const isPublic = PUBLIC_ARTIFACT_MODE;
export async function atlas(source: string, signal?: AbortSignal): Promise<LearningAtlas> {
  if (!PUBLIC_ARTIFACT_MODE) return get(`${api(source)}/atlas`, signal);
  const [g, index] = await Promise.all([graph(signal), learningIndex(signal)]);
  const memberships = new Map<string, string[]>();
  for (const [book, item] of Object.entries(index.books)) {
    for (const id of item.nodes) {
      const books = memberships.get(id) || [];
      books.push(book);
      memberships.set(id, books);
    }
  }
  const nodes = g.nodes.filter(node => node.status !== 'deprecated').map(node => ({
    id: node.id, name: node.canonical_name, kind: node.node_kind,
    definition: node.definition || '', book_ids: memberships.get(node.id) || [],
  }));
  const ids = new Set(nodes.map(node => node.id));
  const edges = g.edges.filter(edge => edge.status !== 'deprecated' && ids.has(edge.from_id) && ids.has(edge.to_id)).map(edge => ({
    id: edge.id, type: edge.edge_type, from_id: edge.from_id, to_id: edge.to_id, directionality: edge.directionality,
  }));
  return { nodes, edges };
}
export async function meta(signal?: AbortSignal): Promise<MetaResponse> {
  if (!PUBLIC_ARTIFACT_MODE) return get('/api/meta', signal);
  const m = await manifest(signal);
  return createPublicArtifactMeta(m, { nodes: [], edges: [], profiles: [] });
}
export async function catalog(source: string, signal?: AbortSignal): Promise<LearningCatalog> {
  if (!PUBLIC_ARTIFACT_MODE) return get(`${api(source)}/catalog`, signal);
  return (await learningIndex(signal)).catalog;
}
export async function search(source: string, q: string, book: string, signal?: AbortSignal): Promise<SearchResponse> {
  if (!PUBLIC_ARTIFACT_MODE) return get(`${api(source)}/search?${new URLSearchParams({ q, ...(book ? { book } : {}) })}`, signal);
  const g = await graph(signal);
  const index = await learningIndex(signal);
  const bookNodes = book ? new Set(index.books[book]?.nodes || []) : null;
  const result = searchPublicArtifactNodes(bookNodes ? { ...g, nodes: g.nodes.filter(node => bookNodes.has(node.id)) } : g, q, source, 100);
  result.hits = result.hits.map(hit => ({ ...hit, definition: g.nodes.find(n => n.id === hit.id)?.definition || '', books: index.catalog.books.filter(item => index.books[item.book_id]?.nodes.includes(hit.id)).map(item => ({ book_id: item.book_id, title: item.title })) }));
  return result;
}
export async function unit(source: string, id: string, signal?: AbortSignal): Promise<ApiUnit> {
  if (!PUBLIC_ARTIFACT_MODE) return get(`${api(source)}/unit/${encodeURIComponent(id)}`, signal);
  const index = await get<PublicArtifactUnitIndex>(publicArtifactPath('data/units/index.json'), signal);
  const entry = index.units.find(u => u.node_id === id);
  if (!entry) throw new Error('知识不存在');
  if (entry.bundled) { const bundle = await get<{ units: Record<string, ApiUnit> }>(publicArtifactPath(`data/units/${entry.file}`), signal); if (!bundle.units[id]) throw new Error('知识不存在'); return bundle.units[id]; }
  return get(publicArtifactPath(`data/units/${entry.file}`), signal);
}
export async function outline(source: string, book: string, signal?: AbortSignal): Promise<OutlineData> {
  if (PUBLIC_ARTIFACT_MODE) { const item = (await learningIndex(signal)).books[book]; if (!item) throw new Error('暂无教材目录'); return item.outline; }
  return get(`${api(source)}/books/${encodeURIComponent(book)}/outline`, signal);
}
export async function section(source: string, book: string, id: string, offset = 0, signal?: AbortSignal): Promise<LearningSectionUnits> {
  if (PUBLIC_ARTIFACT_MODE) {
    const item = (await learningIndex(signal)).books[book];
    if (!item) throw new Error('暂无教材目录');
    const roots = Array.isArray(item.outline.items) ? item.outline.items : Array.isArray(item.outline.structure) ? item.outline.structure : [];
    const entries: Array<{ id: string; parent_id?: string }> = [];
    const flatten = (nodes: typeof roots, parent?: string) => { for (const node of nodes) { entries.push({ id: node.id, parent_id: node.parent_id || parent }); if (Array.isArray(node.children)) flatten(node.children, node.id); } };
    flatten(roots);
    if (!entries.some(entry => entry.id === id)) throw new Error('章节不存在');
    const anchors = new Set([id]); let size = 0;
    while (size !== anchors.size) { size = anchors.size; for (const entry of entries) if (entry.parent_id && anchors.has(entry.parent_id)) anchors.add(entry.id); }
    const ids = new Set([...anchors].flatMap(anchor => item.anchors[anchor] || []));
    const g = await graph(signal);
    const items = g.nodes.filter(node => ids.has(node.id)).map(node => ({ id: node.id, name: node.canonical_name, kind: node.node_kind, definition: node.definition || '' })).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN') || a.id.localeCompare(b.id));
    return { items: items.slice(offset, offset + 30), total: items.length, offset };
  }
  return get(`${api(source)}/books/${encodeURIComponent(book)}/sections/${encodeURIComponent(id)}/units?offset=${offset}`, signal);
}
export async function network(source: string, id: string, limit = 12, book = '', offset = 0, signal?: AbortSignal, type = '', direction = '', interconnections = false, hops = 1): Promise<LearningNetwork> {
  if (!PUBLIC_ARTIFACT_MODE) return get(`${api(source)}/network/${encodeURIComponent(id)}?${new URLSearchParams({ limit: String(limit), offset: String(offset), hops: String(hops), ...(book ? { book } : {}), ...(type ? { type } : {}), ...(direction ? { direction } : {}), ...(interconnections ? { interconnections: '1' } : {}) })}`, signal);
  const g = await graph(signal); const node = g.nodes.find(n => n.id === id); if (!node) throw new Error('知识不存在');
  const bookNodes = book ? new Set((await learningIndex(signal)).books[book]?.nodes || []) : null;
  const byId = new Map(g.nodes.filter(node => node.status !== 'deprecated').map(node => [node.id, node]));
  const rows = g.edges.filter(e => (e.from_id === id || e.to_id === id) && e.status !== 'deprecated' && (!type || e.edge_type === type) && (!direction || (direction === 'outgoing' ? e.from_id === id : e.to_id === id))).flatMap(e => {
    const n = byId.get(e.from_id === id ? e.to_id : e.from_id);
    return n && (!bookNodes || bookNodes.has(n.id)) ? [{ id: e.id, type: e.edge_type, from_id: e.from_id, to_id: e.to_id, directionality: e.directionality, node: { id: n.id, name: n.canonical_name, kind: n.node_kind, definition: n.definition || '' } }] : [];
  });
  const relations = rows.slice(offset, offset + limit); const neighborIds = new Set(relations.slice(0, 39).map(row => row.node.id));
  const between = interconnections ? g.edges.filter(e => e.status !== 'deprecated' && neighborIds.has(e.from_id) && neighborIds.has(e.to_id)).slice(0, 80).map(e => ({ id: e.id, type: e.edge_type, from_id: e.from_id, to_id: e.to_id, directionality: e.directionality })) : [];
  let neighborhood: LearningNetwork['neighborhood'];
  if (hops > 1) {
    const selected = new Map([[id, { id, name: node.canonical_name, kind: node.node_kind, definition: node.definition || '', depth: 0 }]]);
    const edges = new Map<string, NonNullable<LearningNetwork['neighborhood']>['edges'][number]>();
    const candidates = new Map<string, NonNullable<LearningNetwork['neighborhood']>['edges'][number]>();
    const adjacency = new Map<string, typeof g.edges>();
    for (const edge of g.edges) {
      if (edge.status === 'deprecated' || !byId.has(edge.from_id) || !byId.has(edge.to_id) || (type && edge.edge_type !== type)) continue;
      const append = (id: string) => { const list = adjacency.get(id); if (list) list.push(edge); else adjacency.set(id, [edge]); };
      if (direction !== 'incoming') append(edge.from_id);
      if (direction !== 'outgoing' && edge.to_id !== edge.from_id) append(edge.to_id);
    }
    let frontier = [id]; let truncated = false;
    for (let depth = 1; depth <= Math.min(3, hops) && frontier.length; depth++) {
      const added: string[] = [];
      const lists = frontier.map(parent => ({ parent, edges: adjacency.get(parent) || [] }));
      const count = Math.max(...lists.map(list => list.edges.length), 0);
      // Round-robin parents so a high-degree node cannot consume the entire next layer.
      for (let index = 0; index < count; index++) for (const list of lists) {
        const raw = list.edges[index]; if (!raw) continue;
        const edge = { id: raw.id, type: raw.edge_type, from_id: raw.from_id, to_id: raw.to_id, directionality: raw.directionality };
        candidates.set(edge.id, edge);
        const nextId = raw.from_id === list.parent ? raw.to_id : raw.from_id;
        if (selected.has(nextId)) continue;
        if (bookNodes && !bookNodes.has(nextId)) continue;
        if (added.length >= 12 || selected.size >= 40) { truncated = true; continue; }
        const next = byId.get(nextId)!;
        selected.set(nextId, { id: nextId, name: next.canonical_name, kind: next.node_kind, definition: next.definition || '', depth });
        edges.set(edge.id, edge); added.push(nextId);
      }
      frontier = added;
    }
    for (const edge of candidates.values()) {
      if (!selected.has(edge.from_id) || !selected.has(edge.to_id) || edges.has(edge.id)) continue;
      if (edges.size >= 80) { truncated = true; break; }
      edges.set(edge.id, edge);
    }
    neighborhood = { hops: Math.min(3, hops), nodes: [...selected.values()], edges: [...edges.values()], truncated };
  }
  return { center: { id: node.id, name: node.canonical_name, kind: node.node_kind, definition: node.definition || '' }, relations, total: rows.length, offset, interconnections: between, ...(neighborhood ? { neighborhood } : {}) };
}
export async function reader(source: string, book: string, page: number, signal?: AbortSignal) {
  if (PUBLIC_ARTIFACT_MODE) throw new Error('公开快照未提供教材原文');
  return get<import('@okm/types').TextbookReaderPageResponse>(`${api(source)}/textbooks/${encodeURIComponent(book)}/reader?page=${page}`, signal);
}
export async function semantic(source: string, id: string, signal?: AbortSignal) {
  if (PUBLIC_ARTIFACT_MODE) return [];
  return (await get<import('@okm/types').SemanticNeighborsResponse>(`${api(source)}/semantic-neighbors/${encodeURIComponent(id)}?limit=10`, signal)).neighbors;
}

export async function chunk(source: string, book: string, id: string, signal?: AbortSignal) {
  if (PUBLIC_ARTIFACT_MODE) throw new Error('公开快照未提供章节原文');
  return get<import('@okm/types').PipelineOutlineChunkContentResponse>(`${api(source)}/pipeline/books/${encodeURIComponent(book)}/outline-preview/items/${encodeURIComponent(id)}/content`, signal);
}

export async function networkEntry(source: string, signal?: AbortSignal): Promise<LearningNetworkEntry> {
  if (!PUBLIC_ARTIFACT_MODE) return get(`${api(source)}/network-entry`, signal);
  const g = await graph(signal);
  const nodes = new Map(g.nodes.filter(node => node.status !== 'deprecated').map(node => [node.id, node]));
  const degree = new Map<string, number>();
  for (const edge of g.edges) if (edge.status !== 'deprecated' && nodes.has(edge.from_id) && nodes.has(edge.to_id)) {
    degree.set(edge.from_id, (degree.get(edge.from_id) || 0) + 1);
    if (edge.to_id !== edge.from_id) degree.set(edge.to_id, (degree.get(edge.to_id) || 0) + 1);
  }
  const node = [...nodes.values()].sort((a, b) => (degree.get(b.id) || 0) - (degree.get(a.id) || 0) || a.canonical_name.localeCompare(b.canonical_name, 'zh-CN') || a.id.localeCompare(b.id))[0];
  return { node: node ? { id: node.id, name: node.canonical_name, kind: node.node_kind, definition: node.definition || '' } : null };
}

export async function readerCapabilities(source: string, book: string, signal?: AbortSignal): Promise<{ pdfUrl: string; pdf?: PublicTextbookPdf; ocr: boolean; message: string }> {
  if (PUBLIC_ARTIFACT_MODE) {
    const m = await manifest(signal);
    const index = m.files?.textbooks
      ? await get<PublicTextbookIndex>(publicArtifactPath(m.files.textbooks), signal)
      : null;
    const entry = index?.books[book];
    const pdf = entry && { ...entry, parts: entry.parts.map(part => ({ ...part, file: publicArtifactPath(part.file) })) };
    return {
      pdfUrl: pdf?.parts[0]?.file || '', pdf, ocr: false,
      message: pdf ? '' : '这本教材的 PDF 尚未发布，可先查看出处摘录。',
    };
  }
  const pdfUrl = `${api(source)}/textbooks/${encodeURIComponent(book)}/original.pdf`;
  const [pdf, ocr] = await Promise.allSettled([
    fetch(pdfUrl, { method: 'HEAD', signal }).then(response => {
      if (response.status === 404) return false;
      if (!response.ok || !response.headers.get('Content-Type')?.includes('application/pdf')) throw new Error('PDF 服务暂不可用');
      return true;
    }),
    reader(source, book, 0, signal),
  ]);
  if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError');
  const pdfAvailable = pdf.status === 'fulfilled' && pdf.value;
  const ocrAvailable = ocr.status === 'fulfilled';
  return {
    pdfUrl: pdfAvailable ? pdfUrl : '', ocr: ocrAvailable,
    message: pdf.status === 'rejected' ? 'PDF 服务暂不可用，请重试。' : ocr.status === 'rejected' && !pdfAvailable ? '教材原文暂不可用，可先查看出处摘录，或重试加载。' : '',
  };
}
