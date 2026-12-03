export type Page = 'network' | 'books' | 'knowledge' | 'search' | 'sources';
export type Route = {
  page: Page;
  id: string;
  section: string;
  query: URLSearchParams;
  path: string;
  error?: string;
};
const pages = new Set(['network', 'books', 'knowledge', 'search', 'sources']);
const parameters = new Set([
  'book',
  'subject',
  'section',
  'hops',
  'mode',
  'tab',
  'q',
  'p',
  'view',
  'node',
  'evidence',
  'anchor',
  'preview',
  'offset',
  'stage',
  'grade',
  'publisher',
]);
export function routePath(
  page: Page,
  id = '',
  query: Record<string, string | number | undefined> = {},
  section = '',
) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query))
    if (value !== undefined && value !== '') params.set(key, String(value));
  return `/${page}${id ? `/${encodeURIComponent(id)}` : ''}${section ? `/${encodeURIComponent(section)}` : ''}${params.size ? `?${params}` : ''}`;
}
export function parseRoute(input: string): Route {
  const raw = input.replace(/^#/, '') || '/network';
  const split = raw.indexOf('?');
  const pathname = split < 0 ? raw : raw.slice(0, split);
  const query = new URLSearchParams(split < 0 ? '' : raw.slice(split + 1));
  try {
    if (
      !pathname.startsWith('/') ||
      pathname.startsWith('//') ||
      /%(?![0-9a-f]{2})/i.test(raw)
    )
      throw new Error('链接格式无效');
    const parts = pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if (!parts.length) parts.push('network');
    if (['explore', 'home'].includes(parts[0])) parts[0] = 'search';
    if (!pages.has(parts[0]) || parts.length > (parts[0] === 'books' ? 3 : 2))
      throw new Error('找不到这个页面');
    const page = parts[0] as Page;
    if (['knowledge', 'sources'].includes(page) && !parts[1])
      throw new Error('链接缺少内容标识');
    if (query.has('page')) {
      const previous = Number(query.get('page'));
      if (!Number.isSafeInteger(previous) || previous < 0)
        throw new Error('页码无效');
      query.set('p', String(previous + 1));
      if (!query.has('view')) query.set('view', 'pdf');
      query.delete('page');
    }
    if (query.get('view') === 'local') {
      query.set('mode', 'local');
      query.delete('view');
    }
    query.delete('choose');
    for (const key of [...query.keys()])
      if (!parameters.has(key) || !query.get(key)) query.delete(key);
    for (const key of ['p', 'hops', 'offset']) {
      if (!query.has(key)) continue;
      const value = Number(query.get(key));
      if (
        !Number.isSafeInteger(value) ||
        value < (key === 'offset' ? 0 : 1) ||
        (key === 'hops' && value > 3)
      )
        throw new Error('链接中的页码或范围无效');
      query.set(key, String(value));
    }
    for (const [key, values] of Object.entries({
      view: ['pdf', 'ocr'],
      mode: ['overview', 'local'],
      tab: ['understand', 'relations', 'sources'],
    })) {
      if (query.has(key) && !values.includes(query.get(key)!))
        throw new Error('链接中的阅读模式无效');
    }
    if (query.has('section') && !query.has('book')) query.delete('section');
    query.sort();
    const id = parts[1] || '';
    const section = parts[2] || '';
    return {
      page,
      id,
      section,
      query,
      path: routePath(page, id, Object.fromEntries(query), section),
    };
  } catch (error) {
    return {
      page: 'network',
      id: '',
      section: '',
      query,
      path: raw,
      error: (error as Error).message,
    };
  }
}
export function patchRoute(
  route: Route,
  patch: Record<string, string | number | undefined>,
) {
  const query = Object.fromEntries(route.query);
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || value === '') delete query[key];
    else query[key] = String(value);
  }
  return routePath(route.page, route.id, query, route.section);
}
