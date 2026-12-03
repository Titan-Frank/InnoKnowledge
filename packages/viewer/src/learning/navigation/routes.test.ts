import assert from 'node:assert/strict';
import test from 'node:test';
import { parseRoute, patchRoute, routePath } from './routes.js';

test('keeps encoded knowledge identifiers and textbook context across a shared link', () => {
  const id = 'concept/函数:二次函数?条件';
  const path = routePath('knowledge', id, {
    book: '九年级上册',
    section: '22.1',
  });
  const route = parseRoute(path);
  assert.equal(route.id, id);
  assert.equal(route.query.get('section'), '22.1');
  assert.equal(parseRoute(route.path).path, route.path);
});
test('migrates old page and local-network links without shifting the document page', () => {
  const reader = parseRoute('/books/book/chapter?page=157');
  assert.equal(reader.query.get('p'), '158');
  assert.equal(reader.query.get('view'), 'pdf');
  assert.equal(reader.section, 'chapter');
  const graph = parseRoute('/network/a?view=local&book=math&hops=3');
  assert.equal(graph.query.get('mode'), 'local');
  assert.equal(graph.query.get('book'), 'math');
});
test('rejects malformed deep links and invalid document pages', () => {
  for (const path of [
    '//other.site/',
    '/knowledge/%E0%A4%A',
    '/books/a?p=0',
    '/books/a?p=NaN',
    '/books/a?view=unknown',
    '/network/a?hops=100',
  ]) {
    assert.ok(parseRoute(path).error, path);
  }
});
test('updating reading mode retains page and section and can clear temporary preview', () => {
  const route = parseRoute('/books/math/chapter?p=158&view=pdf&preview=node');
  const next = parseRoute(
    patchRoute(route, { view: 'ocr', preview: undefined }),
  );
  assert.equal(next.query.get('p'), '158');
  assert.equal(next.section, 'chapter');
  assert.equal(next.query.get('preview'), null);
});
