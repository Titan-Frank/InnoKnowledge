import type { LearningAtlas, LearningNetwork } from '@okm/types';
import type { Hono } from 'hono';
import type { Sql } from '../db/connection.js';
import { loadTextbookOutlinePayload, resolveDatasetRow } from '../db/queries.js';

function page(value: string | undefined, fallback: number, max: number) {
  const n = Number(value); return Number.isInteger(n) && n >= 0 ? Math.min(n, max) : fallback;
}
function sectionIds(value: unknown, id: string): string[] {
  if (!value || typeof value !== 'object') return [];
  const row = value as Record<string, unknown>;
  const children = Array.isArray(row.children) ? row.children : [];
  if (row.id === id) return [id, ...children.flatMap((child) => allIds(child))];
  return children.flatMap((child) => sectionIds(child, id));
}
function allIds(value: unknown): string[] {
  if (!value || typeof value !== 'object') return [];
  const row = value as Record<string, unknown>;
  return [...(typeof row.id === 'string' ? [row.id] : []), ...(Array.isArray(row.children) ? row.children.flatMap(allIds) : [])];
}
export function registerLearningRoutes(app: Hono, sql: Sql) {
  app.get('/api/source/:key/atlas', async (c) => {
    const dataset = await resolveDatasetRow(sql, c.req.param('key'));
    if (!dataset) return c.json({ error: '数据源不存在' }, 404);
    const result = await sql.begin('isolation level repeatable read read only', async transaction => {
      const nodes = await transaction<LearningAtlas['nodes']>`
        SELECT n.id, n.name, n.kind, COALESCE(n.definition, '') AS definition,
          ARRAY(SELECT DISTINCT m.source_id FROM world_mentions m
            JOIN world_textbook_outlines b ON b.dataset_id = m.dataset_id AND b.book_id = m.source_id
            WHERE m.dataset_id = n.dataset_id AND m.target_type = 'node' AND m.target_id = n.id
            ORDER BY m.source_id) AS book_ids
        FROM world_nodes n WHERE n.dataset_id = ${dataset.dataset_id} AND n.status != 'deprecated'
        ORDER BY n.id`;
      const edges = await transaction<LearningAtlas['edges']>`
        SELECT e.id, e.type, e.from_id, e.to_id, e.directionality FROM world_edges e
        JOIN world_nodes a ON a.dataset_id = e.dataset_id AND a.id = e.from_id AND a.status != 'deprecated'
        JOIN world_nodes b ON b.dataset_id = e.dataset_id AND b.id = e.to_id AND b.status != 'deprecated'
        WHERE e.dataset_id = ${dataset.dataset_id} AND e.status != 'deprecated' ORDER BY e.id`;
      return { nodes, edges } satisfies LearningAtlas;
    });
    return c.json(result);
  });
  app.get('/api/source/:key/catalog', async (c) => {
    const dataset = await resolveDatasetRow(sql, c.req.param('key'));
    if (!dataset) return c.json({ error: '数据源不存在' }, 404);
    const books = await sql<{ book_id: string; title: string }[]>`
      SELECT book_id, COALESCE(NULLIF(title, ''), book_id) AS title, outline_json->>'subject' AS subject, outline_json->>'stage' AS stage, outline_json->>'grade' AS grade, outline_json->>'publisher' AS publisher FROM world_textbook_outlines
      WHERE dataset_id = ${dataset.dataset_id} ORDER BY title, book_id`;
    return c.json({ dataset_id: dataset.dataset_id, books });
  });
  app.get('/api/source/:key/books/:bookId/outline', async (c) => {
    const dataset = await resolveDatasetRow(sql, c.req.param('key'));
    if (!dataset) return c.json({ error: '数据源不存在' }, 404);
    const outline = await loadTextbookOutlinePayload(sql, dataset.dataset_id, c.req.param('bookId'));
    if (!outline) return c.json({ error: '暂无教材目录' }, 404);
    return c.json(outline);
  });
  app.get('/api/source/:key/books/:bookId/sections/:sectionId/units', async (c) => {
    const dataset = await resolveDatasetRow(sql, c.req.param('key'));
    if (!dataset) return c.json({ error: '数据源不存在' }, 404);
    const book = c.req.param('bookId'); const id = c.req.param('sectionId');
    const outline = await loadTextbookOutlinePayload(sql, dataset.dataset_id, book);
    if (!outline) return c.json({ error: '暂无教材目录' }, 404);
    const roots = Array.isArray(outline.items) ? outline.items : Array.isArray(outline.structure) ? outline.structure : [];
    const anchors = roots.flatMap((root) => sectionIds(root, id));
    if (anchors.length) {
      let size = 0;
      while (size !== anchors.length) {
        size = anchors.length;
        for (const item of roots) {
          if (item && typeof item === 'object') {
            const row = item as Record<string, unknown>;
            if (typeof row.id === 'string' && typeof row.parent_id === 'string' && anchors.includes(row.parent_id) && !anchors.includes(row.id)) anchors.push(row.id);
          }
        }
      }
    }
    if (!anchors.length) return c.json({ error: '章节不存在' }, 404);
    const offset = page(c.req.query('offset'), 0, 100000); const limit = Math.max(1, page(c.req.query('limit'), 30, 100));
    const rows = await sql<{ id: string; name: string; kind: string; definition: string; total: string }[]>`
      SELECT n.id, n.name, n.kind, n.definition, COUNT(*) OVER() AS total FROM world_nodes n
      WHERE n.dataset_id = ${dataset.dataset_id} AND n.status != 'deprecated' AND EXISTS (
        SELECT 1 FROM world_mentions m WHERE m.dataset_id = n.dataset_id AND m.target_type = 'node'
          AND m.target_id = n.id AND m.source_id = ${book} AND m.anchor_ref = ANY(${anchors}))
      ORDER BY n.name, n.id LIMIT ${limit} OFFSET ${offset}`;
    const count = rows.length ? Number(rows[0].total) : offset ? Number((await sql<{ count: string }[]>`
      SELECT COUNT(*) AS count FROM world_nodes n WHERE n.dataset_id = ${dataset.dataset_id} AND n.status != 'deprecated' AND EXISTS (
        SELECT 1 FROM world_mentions m WHERE m.dataset_id = n.dataset_id AND m.target_type = 'node' AND m.target_id = n.id AND m.source_id = ${book} AND m.anchor_ref = ANY(${anchors}))`)[0].count) : 0;
    return c.json({ items: rows.map(({ total: _total, ...node }) => node), total: count, offset });
  });
  app.get('/api/source/:key/network-entry', async (c) => {
    const dataset = await resolveDatasetRow(sql, c.req.param('key'));
    if (!dataset) return c.json({ error: '数据源不存在' }, 404);
    // Pick a connected entry point; send only its summary, never the full graph.
    const nodes = await sql<{ id: string; name: string; kind: string; definition: string }[]>`
      SELECT n.id, n.name, n.kind, n.definition FROM world_nodes n
      LEFT JOIN world_edges e ON e.dataset_id = n.dataset_id AND e.status != 'deprecated'
        AND (e.from_id = n.id OR e.to_id = n.id)
      WHERE n.dataset_id = ${dataset.dataset_id} AND n.status != 'deprecated'
      GROUP BY n.id, n.name, n.kind, n.definition
      ORDER BY COUNT(e.id) DESC, n.name, n.id LIMIT 1`;
    return c.json({ node: nodes[0] || null });
  });
  app.get('/api/source/:key/network/:nodeId', async (c) => {
    const dataset = await resolveDatasetRow(sql, c.req.param('key'));
    if (!dataset) return c.json({ error: '数据源不存在' }, 404);
    const nodeId = c.req.param('nodeId');
    const center = (await sql<{ id: string; name: string; kind: string; definition: string }[]>`
      SELECT id, name, kind, definition FROM world_nodes WHERE dataset_id = ${dataset.dataset_id} AND id = ${nodeId} AND status != 'deprecated'`)[0];
    if (!center) return c.json({ error: '知识不存在' }, 404);
    const book = c.req.query('book') || ''; const type = c.req.query('type') || ''; const direction = c.req.query('direction') || '';
    const offset = page(c.req.query('offset'), 0, 100000); const limit = Math.max(1, page(c.req.query('limit'), 12, 100));
    const rows = await sql<{ id: string; type: string; from_id: string; to_id: string; directionality: string; node_id: string; name: string; kind: string; definition: string; total: string }[]>`
      SELECT e.id, e.type, e.from_id, e.to_id, e.directionality, n.id AS node_id, n.name, n.kind, n.definition, COUNT(*) OVER() AS total
      FROM world_edges e JOIN world_nodes n ON n.dataset_id = e.dataset_id AND n.id = CASE WHEN e.from_id = ${nodeId} THEN e.to_id ELSE e.from_id END
      WHERE e.dataset_id = ${dataset.dataset_id} AND e.status != 'deprecated' AND n.status != 'deprecated' AND (e.from_id = ${nodeId} OR e.to_id = ${nodeId})
        AND (${type} = '' OR e.type = ${type}) AND (${direction} = '' OR (${direction} = 'outgoing' AND e.from_id = ${nodeId}) OR (${direction} = 'incoming' AND e.to_id = ${nodeId}))
        AND (${book} = '' OR EXISTS (SELECT 1 FROM world_mentions m WHERE m.dataset_id = n.dataset_id AND m.target_type = 'node' AND m.target_id = n.id AND m.source_id = ${book}))
      ORDER BY e.type, n.name, e.id LIMIT ${limit} OFFSET ${offset}`;
    const total = rows.length ? Number(rows[0].total) : offset ? Number((await sql<{ count: string }[]>`
      SELECT COUNT(*) AS count FROM world_edges e JOIN world_nodes n ON n.dataset_id = e.dataset_id AND n.id = CASE WHEN e.from_id = ${nodeId} THEN e.to_id ELSE e.from_id END
      WHERE e.dataset_id = ${dataset.dataset_id} AND e.status != 'deprecated' AND n.status != 'deprecated' AND (e.from_id = ${nodeId} OR e.to_id = ${nodeId})
        AND (${type} = '' OR e.type = ${type}) AND (${direction} = '' OR (${direction} = 'outgoing' AND e.from_id = ${nodeId}) OR (${direction} = 'incoming' AND e.to_id = ${nodeId}))
        AND (${book} = '' OR EXISTS (SELECT 1 FROM world_mentions m WHERE m.dataset_id = n.dataset_id AND m.target_type = 'node' AND m.target_id = n.id AND m.source_id = ${book}))`)[0].count) : 0;
    const neighborIds = [...new Set(rows.map(row => row.node_id))].slice(0, 39);
    const interconnections = c.req.query('interconnections') === '1' && neighborIds.length > 1 ? await sql<{ id: string; type: string; from_id: string; to_id: string; directionality: string }[]>`
      SELECT id, type, from_id, to_id, directionality FROM world_edges WHERE dataset_id = ${dataset.dataset_id} AND status != 'deprecated'
        AND from_id = ANY(${neighborIds}) AND to_id = ANY(${neighborIds}) ORDER BY type, id LIMIT 80` : [];
    const hops = Math.max(1, page(c.req.query('hops'), 1, 3));
    let neighborhood: LearningNetwork['neighborhood'];
    if (hops > 1) {
      const selected = new Map([[center.id, { ...center, depth: 0 }]]);
      const edges = new Map<string, NonNullable<LearningNetwork['neighborhood']>['edges'][number]>();
      const candidates = new Map<string, NonNullable<LearningNetwork['neighborhood']>['edges'][number]>();
      let frontier = [nodeId];
      let truncated = false;
      // Bound every layer and SQL response; never load the complete dataset.
      for (let depth = 1; depth <= hops && frontier.length; depth++) {
        const next = await sql<{ parent_id: string; id: string; type: string; from_id: string; to_id: string; directionality: string; node_id: string; name: string; kind: string; definition: string }[]>`
          SELECT f.id AS parent_id, e.id, e.type, e.from_id, e.to_id, e.directionality,
            n.id AS node_id, n.name, n.kind, n.definition,
            ROW_NUMBER() OVER (PARTITION BY f.id ORDER BY e.type, n.name, e.id) AS position
          FROM unnest(${frontier}::text[]) AS f(id)
          JOIN world_edges e ON (e.from_id = f.id OR e.to_id = f.id)
          JOIN world_nodes n ON n.dataset_id = e.dataset_id AND n.id = CASE WHEN e.from_id = f.id THEN e.to_id ELSE e.from_id END
          WHERE e.dataset_id = ${dataset.dataset_id} AND e.status != 'deprecated' AND n.status != 'deprecated'
            AND (${type} = '' OR e.type = ${type})
            AND (${direction} = '' OR (${direction} = 'outgoing' AND e.from_id = f.id) OR (${direction} = 'incoming' AND e.to_id = f.id))
            AND (${book} = '' OR EXISTS (SELECT 1 FROM world_mentions m WHERE m.dataset_id = n.dataset_id AND m.target_type = 'node' AND m.target_id = n.id AND m.source_id = ${book}))
          ORDER BY position, f.id, e.id LIMIT 401`;
        if (next.length === 401) truncated = true;
        const added: string[] = [];
        for (const row of next) {
          const edge = { id: row.id, type: row.type, from_id: row.from_id, to_id: row.to_id, directionality: row.directionality };
          candidates.set(edge.id, edge);
          if (selected.has(row.node_id)) continue;
          if (added.length >= 12 || selected.size >= 40) { truncated = true; continue; }
          selected.set(row.node_id, { id: row.node_id, name: row.name, kind: row.kind, definition: row.definition, depth });
          // Keep each discovery edge before optional edges so every node has a path to the center.
          edges.set(edge.id, edge); added.push(row.node_id);
        }
        frontier = added;
      }
      for (const edge of candidates.values()) {
        if (!selected.has(edge.from_id) || !selected.has(edge.to_id) || edges.has(edge.id)) continue;
        if (edges.size >= 80) { truncated = true; break; }
        edges.set(edge.id, edge);
      }
      neighborhood = { hops, nodes: [...selected.values()], edges: [...edges.values()], truncated };
    }
    return c.json({ center, relations: rows.map((r) => ({ id: r.id, type: r.type, from_id: r.from_id, to_id: r.to_id, directionality: r.directionality, node: { id: r.node_id, name: r.name, kind: r.kind, definition: r.definition } })), total, offset, interconnections, ...(neighborhood ? { neighborhood } : {}) });
  });
}
