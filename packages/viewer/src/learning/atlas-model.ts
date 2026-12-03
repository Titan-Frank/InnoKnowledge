import type { LearningAtlas, LearningBook } from '@okm/types';

export const relationLabels: Record<string, string> = {
  is_a: '属于',
  instance_of: '是实例',
  part_of: '是组成部分',
  contains: '包含',
  has_property: '具有属性',
  uses: '使用',
  produces: '产生',
  depends_on: '依赖',
  prerequisite_for: '是先修知识',
  causes: '导致',
  affects: '影响',
  represents: '表示',
  about: '关于',
  same_as: '等同于',
  related_to: '相关',
};
export const kindLabels: Record<string, string> = {
  concept: '概念',
  entity: '实体',
  attribute: '属性',
  process: '过程',
  event: '事件',
  method: '方法',
  rule: '规律',
  representation: '表征',
};
export const mapColors = [
  '#388976',
  '#5688aa',
  '#b18a55',
  '#8c7baf',
  '#719859',
  '#b57279',
  '#589b9c',
  '#8a967a',
  '#928677',
  '#6e91ad',
];
export function cleanBookTitle(title: string) {
  const clean = title.replaceAll('_', ' ').replace(/\s+/g, ' ').trim();
  return !clean || /^[-\s]+$/.test(clean) ? '未命名教材' : clean;
}
export function subjectOf(book: LearningBook) {
  return (
    book.subject ||
    (book.title.includes('数学')
      ? '数学'
      : book.title.includes('物理')
        ? '物理'
        : '未标注学科')
  );
}
export function indexAtlas(graph: LearningAtlas) {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const adjacent = new Map<string, LearningAtlas['edges']>();
  for (const edge of graph.edges) {
    for (const id of new Set([edge.from_id, edge.to_id])) {
      const rows = adjacent.get(id) || [];
      rows.push(edge);
      adjacent.set(id, rows);
    }
  }
  return { nodes, adjacent };
}
export function neighborhood(
  adjacent: Map<string, LearningAtlas['edges']>,
  center: string,
  hops: number,
) {
  const selected = new Set<string>();
  if (!center) return selected;
  selected.add(center);
  let frontier = [center];
  for (let depth = 0; depth < hops; depth++) {
    const next: string[] = [];
    for (const id of frontier)
      for (const edge of adjacent.get(id) || []) {
        const other = edge.from_id === id ? edge.to_id : edge.from_id;
        if (!selected.has(other)) {
          selected.add(other);
          next.push(other);
        }
      }
    frontier = next;
  }
  return selected;
}
