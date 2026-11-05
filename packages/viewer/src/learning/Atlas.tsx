import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  GitBranch,
  Layers,
  List,
  Search,
  Share2,
  X,
} from 'lucide-react';
import type { LearningAtlas, LearningBook } from '@okm/types';
import { MarkdownView } from '@/components/MarkdownView';
import * as data from './data';
import { useResource } from './useResource';
import {
  cleanBookTitle,
  indexAtlas,
  kindLabels,
  mapColors,
  neighborhood,
  relationLabels,
  subjectOf,
} from './atlas-model';
import './atlas.css';

const Canvas = lazy(() => import('./AtlasCanvas'));
const emptyGraph: LearningAtlas = { nodes: [], edges: [] };
const enc = encodeURIComponent;
function navigate(path: string) {
  window.location.hash = path;
}

function SourceExcerpts({
  excerpts,
}: {
  excerpts: Array<{ id: string; excerpt: string }>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="atlas-content-details"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>展开 {excerpts.length} 段教材摘录</summary>
      {open &&
        excerpts.map((excerpt) => (
          <blockquote key={excerpt.id}>
            <MarkdownView
              content={excerpt.excerpt}
              resolveImageUrl={() => undefined}
            />
          </blockquote>
        ))}
    </details>
  );
}

export default function Atlas({
  source,
  books,
  id,
  query,
}: {
  source: string;
  books: LearningBook[];
  id: string;
  query: URLSearchParams;
}) {
  const book = query.get('book') || '';
  const subject = query.get('subject') || '';
  const sectionId = query.get('section') || '';
  const hops = Math.min(
    3,
    Math.max(1, Math.floor(Number(query.get('hops')) || 1)),
  );
  const resource = useResource(source, (signal) => data.atlas(source, signal));
  const all = resource.data || emptyGraph;
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [listLimit, setListLimit] = useState(40);
  const [tab, setTab] = useState('understand');
  const [shareState, setShareState] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  const sortedBooks = useMemo(
    () =>
      [...books].sort(
        (a, b) =>
          Number(subjectOf(a) === '未标注学科') -
            Number(subjectOf(b) === '未标注学科') ||
          subjectOf(a).localeCompare(subjectOf(b), 'zh-CN') ||
          cleanBookTitle(a.title).localeCompare(
            cleanBookTitle(b.title),
            'zh-CN',
          ),
      ),
    [books],
  );
  const bookById = useMemo(
    () => new Map(books.map((item) => [item.book_id, item])),
    [books],
  );
  const selectedBook = bookById.get(book);
  const outline = useResource(book ? `${source}:${book}` : '', (signal) =>
    data.outline(source, book, signal),
  );
  const sections = useMemo(() => {
    const entries: Array<{ id: string; title: string }> = [];
    const walk = (items: import('@okm/types').OutlineItem[]) => {
      for (const item of items) {
        entries.push({
          id: item.id,
          title: item.title || item.label || item.id,
        });
        if (item.children) walk(item.children);
      }
    };
    if (outline.data) walk(outline.data.items || outline.data.structure || []);
    return [...new Map(entries.map((entry) => [entry.id, entry])).values()];
  }, [outline.data]);
  const section = useResource(
    book && sectionId ? `${source}:${book}:${sectionId}` : '',
    async (signal) => {
      const ids = new Set<string>();
      let offset = 0;
      while (true) {
        const page = await data.section(
          source,
          book,
          sectionId,
          offset,
          signal,
        );
        for (const node of page.items) ids.add(node.id);
        offset += page.items.length;
        if (offset >= page.total || !page.items.length) return ids;
      }
    },
  );
  const scoped = useMemo(() => {
    if (!book && !subject) return all;
    const nodes = all.nodes.filter((node) => {
      if (book)
        return (
          node.book_ids.includes(book) &&
          (!sectionId || Boolean(section.data?.has(node.id)))
        );
      return node.book_ids.some((bookId) => {
        const item = bookById.get(bookId);
        return item && subjectOf(item) === subject;
      });
    });
    const ids = new Set(nodes.map((node) => node.id));
    return {
      nodes,
      edges: all.edges.filter(
        (edge) => ids.has(edge.from_id) && ids.has(edge.to_id),
      ),
    };
  }, [all, book, subject, bookById, sectionId, section.data]);
  const index = useMemo(() => indexAtlas(scoped), [scoped]);
  const selected = index.nodes.get(id);
  const highlighted = useMemo(
    () => neighborhood(index.adjacent, selected?.id || '', hops),
    [index, selected?.id, hops],
  );
  const colors = useMemo(
    () =>
      new Map(
        scoped.nodes.map((node) => {
          const position = sortedBooks.findIndex(
            (item) => item.book_id === node.book_ids[0],
          );
          return [
            node.id,
            position < 0 ? '#85928a' : mapColors[position % mapColors.length],
          ];
        }),
      ),
    [scoped, sortedBooks],
  );
  const counts = useMemo(() => {
    const result = new Map<string, number>();
    for (const node of all.nodes)
      for (const bookId of node.book_ids)
        result.set(bookId, (result.get(bookId) || 0) + 1);
    return result;
  }, [all]);
  const results = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return [];
    return scoped.nodes
      .filter((node) =>
        `${node.name} ${node.definition}`.toLocaleLowerCase().includes(term),
      )
      .sort(
        (a, b) =>
          Number(b.name.includes(search.trim())) -
          Number(a.name.includes(search.trim())),
      );
  }, [scoped, search]);
  const starters = useMemo(
    () =>
      scoped.nodes
        .filter((node) => node.kind === 'concept' && node.name.length <= 12)
        .sort(
          (a, b) =>
            (index.adjacent.get(b.id)?.length || 0) -
            (index.adjacent.get(a.id)?.length || 0),
        )
        .slice(0, 3),
    [scoped, index],
  );
  const unit = useResource(selected ? `${source}:${id}` : '', (signal) =>
    data.unit(source, id, signal),
  );
  const relations = index.adjacent.get(id) || [];
  const currentUnit = unit.data;
  const subjects = [...new Set(sortedBooks.map(subjectOf))];
  const scopeTitle = selectedBook
    ? cleanBookTitle(selectedBook.title)
    : subject || '全部知识';

  function path(nextId = '', overrides: Record<string, string> = {}) {
    const params = new URLSearchParams(query);
    params.delete('choose');
    params.delete('view');
    for (const [key, value] of Object.entries(overrides)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    return `/network${nextId ? `/${enc(nextId)}` : ''}${params.size ? `?${params}` : ''}`;
  }
  function select(nextId: string) {
    navigate(path(nextId));
    setSearchOpen(false);
    setListOpen(false);
    setDirectoryOpen(false);
  }
  function changeScope(overrides: Record<string, string>) {
    navigate(path('', overrides));
    setSearch('');
    setSearchOpen(false);
    setDirectoryOpen(false);
    setListLimit(40);
  }
  useEffect(() => {
    setTab('understand');
    panel.current?.scrollTo(0, 0);
  }, [id]);
  useEffect(() => {
    setListLimit(40);
    setShareState('');
  }, [search, book, subject, sectionId, id]);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setSearchOpen(false);
        setDirectoryOpen(false);
        setListOpen(false);
        searchInput.current?.blur();
      }
      if (
        event.key === '/' &&
        !(
          event.target instanceof HTMLElement &&
          (event.target.matches('input,textarea,select') ||
            event.target.isContentEditable)
        )
      ) {
        event.preventDefault();
        searchInput.current?.focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareState('链接已复制');
    } catch {
      setShareState('请复制浏览器地址栏中的链接');
    }
  }
  const busy = resource.loading || section.loading;
  const error = resource.error || section.error;

  return (
    <main className={`atlas-page ${selected || listOpen ? 'has-detail' : ''}`}>
      <aside
        className={`atlas-directory ${directoryOpen ? 'open' : ''}`}
        aria-label="图谱范围"
      >
        <div className="atlas-directory-heading">
          <span className="learning-eyebrow">OPEN KNOWLEDGE MAP</span>
          <button
            className="atlas-mobile-close"
            aria-label="关闭教材目录"
            onClick={() => setDirectoryOpen(false)}
          >
            <X size={18} />
          </button>
        </div>
        <h1>
          看见知识的联系<span>从这里，读懂更多。</span>
        </h1>
        <p className="atlas-intro">
          沿着真实的知识关系探索，
          <br />
          回到教材，找到理解的依据。
        </p>
        <button
          className={`atlas-all ${!book && !subject ? 'active' : ''}`}
          onClick={() => changeScope({ book: '', subject: '', section: '' })}
        >
          <GitBranch size={17} />
          <span>全部知识</span>
          <small>{all.nodes.length.toLocaleString()}</small>
        </button>
        <div className="atlas-subjects" aria-label="学科筛选">
          {subjects.map((item) => (
            <button
              key={item}
              aria-pressed={subject === item && !book}
              onClick={() =>
                changeScope({ subject: item, book: '', section: '' })
              }
            >
              {item}
            </button>
          ))}
        </div>
        <div className="atlas-directory-label">
          <BookOpen size={14} />
          <h2>按教材探索</h2>
        </div>
        <div className="atlas-book-list">
          {sortedBooks
            .filter((item) => !subject || subjectOf(item) === subject)
            .map((item) => (
              <button
                key={item.book_id}
                aria-pressed={book === item.book_id}
                onClick={() =>
                  changeScope({ book: item.book_id, subject: '', section: '' })
                }
              >
                <i
                  style={{
                    background:
                      mapColors[sortedBooks.indexOf(item) % mapColors.length],
                  }}
                />
                <span>{cleanBookTitle(item.title)}</span>
                <small>{counts.get(item.book_id) || 0}</small>
              </button>
            ))}
        </div>
        <div className="atlas-directory-footer">
          <span>知识有解释，也有出处。</span>
          <button onClick={() => navigate('/books')}>
            浏览教材 <ArrowRight size={14} />
          </button>
        </div>
      </aside>
      {directoryOpen && (
        <button
          className="atlas-directory-scrim"
          aria-label="关闭教材目录"
          onClick={() => setDirectoryOpen(false)}
        />
      )}
      <section className="atlas-workspace" aria-label="知识全景">
        <div className="atlas-toolbar">
          <button
            className="atlas-directory-toggle"
            aria-label="选择学科或教材"
            onClick={() => setDirectoryOpen((value) => !value)}
          >
            <Layers size={18} />
            <span>教材</span>
          </button>
          <div className="atlas-scope-title">
            <span>知识全景</span>
            <strong title={scopeTitle}>{scopeTitle}</strong>
          </div>
          <div className="atlas-search-wrap">
            <form
              className="atlas-search"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                setSearchOpen(false);
                setListOpen(true);
              }}
            >
              <Search size={17} />
              <input
                ref={searchInput}
                aria-label="在图谱中搜索知识"
                placeholder="搜索知识，发现联系"
                value={search}
                onFocus={() => setSearchOpen(true)}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setSearchOpen(true);
                }}
              />
              {search ? (
                <button
                  type="button"
                  aria-label="清除搜索"
                  onClick={() => {
                    setSearch('');
                    searchInput.current?.focus();
                  }}
                >
                  <X size={15} />
                </button>
              ) : (
                <kbd>/</kbd>
              )}
            </form>
            {searchOpen && search.trim() && (
              <div className="atlas-search-results">
                <div className="atlas-result-count">
                  当前范围内找到 {results.length} 个知识
                </div>
                {results.slice(0, 7).map((node) => (
                  <button key={node.id} onClick={() => select(node.id)}>
                    <span>
                      <strong>{node.name}</strong>
                      <small>{kindLabels[node.kind] || node.kind}</small>
                    </span>
                    <ArrowRight size={15} />
                  </button>
                ))}
                {results.length > 7 && (
                  <button
                    onClick={() => {
                      setSearchOpen(false);
                      setListOpen(true);
                    }}
                  >
                    查看全部结果 <ArrowRight size={15} />
                  </button>
                )}
                {!results.length && <p>试试更短的词，或切换教材范围。</p>}
              </div>
            )}
          </div>
          <button
            className="atlas-tool"
            aria-label="打开知识列表"
            aria-pressed={listOpen}
            onClick={() => {
              setListOpen((value) => !value);
              setSearchOpen(false);
            }}
          >
            <List size={18} />
          </button>
          <button
            className="atlas-tool"
            aria-label="复制当前图谱链接"
            onClick={share}
          >
            {shareState === '链接已复制' ? (
              <Check size={18} />
            ) : (
              <Share2 size={18} />
            )}
          </button>
        </div>
        {shareState && (
          <div className="atlas-toast" role="status">
            {shareState}
          </div>
        )}
        {book && (
          <div className="atlas-chapter-bar">
            <label>
              章节
              <select
                value={sectionId}
                disabled={outline.loading || Boolean(outline.error)}
                onChange={(event) =>
                  changeScope({ section: event.target.value })
                }
              >
                <option value="">整本教材</option>
                {sections.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
            {outline.error && (
              <button onClick={outline.retry}>目录读取失败，重试</button>
            )}
            <button
              onClick={() =>
                navigate(
                  `/books/${enc(book)}${sectionId ? `/${enc(sectionId)}` : ''}`,
                )
              }
            >
              阅读教材 <ArrowRight size={14} />
            </button>
          </div>
        )}
        <div className="atlas-stage">
          {busy ? (
            <div className="atlas-loading" role="status">
              <span className="atlas-spinner" />
              正在读取完整图谱…
            </div>
          ) : error ? (
            <div className="atlas-loading" role="alert">
              <p>无法读取图谱 · {error}</p>
              <button onClick={resource.error ? resource.retry : section.retry}>
                重试
              </button>
            </div>
          ) : !scoped.nodes.length ? (
            <div className="atlas-loading">
              <h2>这个范围暂无知识</h2>
              <button
                onClick={() =>
                  changeScope({ book: '', subject: '', section: '' })
                }
              >
                查看全部知识
              </button>
            </div>
          ) : (
            <Suspense
              fallback={<div className="atlas-loading">正在加载图谱…</div>}
            >
              <Canvas
                graph={scoped}
                scope={`${source}:${book}:${subject}:${sectionId}`}
                selected={selected?.id || ''}
                highlighted={highlighted}
                colors={colors}
                onSelect={select}
              />
            </Suspense>
          )}
          {!busy && !error && !!scoped.nodes.length && (
            <div className="atlas-map-heading">
              {selected ? (
                <>
                  <button
                    className="atlas-return"
                    onClick={() => navigate(path())}
                  >
                    <ArrowLeft size={15} /> 返回全景
                  </button>
                  <div className="atlas-hop-options" aria-label="关联范围">
                    {[1, 2, 3].map((value) => (
                      <button
                        key={value}
                        aria-pressed={hops === value}
                        onClick={() =>
                          navigate(path(id, { hops: String(value) }))
                        }
                      >
                        {value} 跳
                      </button>
                    ))}
                  </div>
                  <p>突出 {highlighted.size} 个关联知识</p>
                </>
              ) : (
                <>
                  <h2>{book ? '在教材中，发现联系' : '每个知识，都有来路'}</h2>
                  <p>滚轮缩放 · 拖动画布 · 点击知识开始探索</p>
                  {!book && (
                    <div className="atlas-starters">
                      {starters.map((node) => (
                        <button key={node.id} onClick={() => select(node.id)}>
                          {node.name}
                          <ArrowRight size={12} />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          {id && !selected && !busy && (
            <div className="atlas-missing" role="status">
              当前范围中没有这个知识。
              <button
                onClick={() =>
                  navigate(path(id, { book: '', subject: '', section: '' }))
                }
              >
                在全部知识中查看
              </button>
              <button onClick={() => navigate(path())}>返回全景</button>
            </div>
          )}
          <div className="atlas-map-caption" role="status">
            <span>
              {scoped.nodes.length.toLocaleString()} 个知识 ·{' '}
              {scoped.edges.length.toLocaleString()} 条关系
              {book || subject ? ' · 当前范围' : ' · 完整图谱'}
            </span>
            <span>圆点 · 知识　菱形 · 方法</span>
          </div>
        </div>
      </section>
      {(selected || listOpen) && (
        <aside
          className="atlas-detail"
          ref={panel}
          aria-label={listOpen ? '知识列表' : '知识详情'}
        >
          <div className="atlas-detail-head">
            <span>
              {listOpen
                ? '知识列表'
                : kindLabels[selected!.kind] || selected!.kind}
            </span>
            <button
              aria-label="关闭知识面板"
              onClick={() => {
                if (listOpen) setListOpen(false);
                else navigate(path());
              }}
            >
              <X size={18} />
            </button>
          </div>
          {listOpen ? (
            <>
              <h2>{search.trim() ? `搜索“${search.trim()}”` : scopeTitle}</h2>
              <p className="atlas-detail-note">
                共 {search.trim() ? results.length : scoped.nodes.length} 个知识
              </p>
              <div className="atlas-node-list">
                {(search.trim() ? results : scoped.nodes)
                  .slice(0, listLimit)
                  .map((node) => (
                    <button key={node.id} onClick={() => select(node.id)}>
                      <span>
                        {node.name}
                        <small>{kindLabels[node.kind] || node.kind}</small>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                  ))}
              </div>
              {listLimit <
                (search.trim() ? results.length : scoped.nodes.length) && (
                <button
                  className="atlas-more"
                  onClick={() => setListLimit((limit) => limit + 40)}
                >
                  继续查看
                </button>
              )}
            </>
          ) : (
            selected && (
              <>
                <h2>{selected.name}</h2>
                <div className="atlas-detail-books">
                  {selected.book_ids.map((bookId) => (
                    <button
                      key={bookId}
                      onClick={() => navigate(`/books/${enc(bookId)}`)}
                    >
                      <BookOpen size={12} />
                      {cleanBookTitle(bookById.get(bookId)?.title || bookId)}
                    </button>
                  ))}
                </div>
                <div className="atlas-tabs" role="group" aria-label="知识内容">
                  {[
                    ['understand', '理解'],
                    ['relations', `关系 ${relations.length}`],
                    ['sources', '出处'],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      aria-pressed={tab === key}
                      onClick={() => setTab(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {tab === 'understand' && (
                  <div className="atlas-explanation">
                    {selected.definition ? (
                      <div className="atlas-brief">
                        <MarkdownView content={selected.definition} />
                      </div>
                    ) : (
                      <p>这个知识暂未提供简述，可先查看关系和教材出处。</p>
                    )}
                    {currentUnit?.node.properties?.semantic_core?.core_claims
                      ?.length ? (
                      <details className="atlas-content-details">
                        <summary>核心理解</summary>
                        {currentUnit.node.properties.semantic_core.core_claims.map(
                          (claim, i) => (
                            <MarkdownView key={i} content={claim} />
                          ),
                        )}
                      </details>
                    ) : null}
                    {currentUnit?.node.properties?.semantic_core?.conditions
                      ?.length ? (
                      <details className="atlas-content-details atlas-conditions">
                        <summary>适用条件</summary>
                        {currentUnit.node.properties.semantic_core.conditions.map(
                          (condition, i) => (
                            <MarkdownView key={i} content={condition} />
                          ),
                        )}
                      </details>
                    ) : null}
                    {unit.loading && (
                      <p className="atlas-detail-note" role="status">
                        正在读取知识内容…
                      </p>
                    )}
                    {unit.error && (
                      <p role="alert">
                        知识内容读取失败{' '}
                        <button className="learning-link" onClick={unit.retry}>
                          重试
                        </button>
                      </p>
                    )}
                    <button
                      className="atlas-read"
                      onClick={() =>
                        navigate(
                          `/knowledge/${enc(id)}${book ? `?book=${enc(book)}` : ''}`,
                        )
                      }
                    >
                      完整阅读 <ArrowRight size={16} />
                    </button>
                    {relations.length > 0 && (
                      <section>
                        <h3>沿着联系，继续探索</h3>
                        {relations.slice(0, 4).map((edge) => {
                          const other = index.nodes.get(
                            edge.from_id === id ? edge.to_id : edge.from_id,
                          )!;
                          return (
                            <button
                              className="atlas-related"
                              key={edge.id}
                              onClick={() => select(other.id)}
                            >
                              <span>
                                <small>
                                  {edge.directionality === 'directed'
                                    ? edge.from_id === id
                                      ? '→ '
                                      : '← '
                                    : ''}
                                  {relationLabels[edge.type] || edge.type}
                                </small>
                                {other.name}
                              </span>
                              <ChevronRight size={15} />
                            </button>
                          );
                        })}
                        <button
                          className="learning-link"
                          onClick={() => setTab('relations')}
                        >
                          查看全部关系 <ArrowRight size={14} />
                        </button>
                      </section>
                    )}
                  </div>
                )}
                {tab === 'relations' && (
                  <div className="atlas-relations">
                    <p className="atlas-detail-note">
                      以下为当前范围内的直接关系。箭头沿用原始记录的方向。
                    </p>
                    {relations.map((edge) => {
                      const other = index.nodes.get(
                        edge.from_id === id ? edge.to_id : edge.from_id,
                      )!;
                      return (
                        <button
                          className="atlas-related"
                          key={edge.id}
                          onClick={() => select(other.id)}
                        >
                          <span>
                            <small>
                              {edge.directionality === 'directed'
                                ? edge.from_id === id
                                  ? '→ '
                                  : '← '
                                : ''}
                              {relationLabels[edge.type] || edge.type}
                            </small>
                            {other.name}
                          </span>
                          <ChevronRight size={15} />
                        </button>
                      );
                    })}
                    {!relations.length && <p>当前范围暂无直接关系。</p>}
                    <button
                      className="atlas-more"
                      onClick={() => navigate(`${path(id, { view: 'local' })}`)}
                    >
                      打开局部关系视图 <GitBranch size={14} />
                    </button>
                  </div>
                )}
                {tab === 'sources' && (
                  <div className="atlas-sources">
                    <p className="atlas-detail-note">
                      教材片段与整个知识单元关联。
                    </p>
                    {unit.loading && <p role="status">正在读取来源…</p>}
                    {unit.error && (
                      <p role="alert">
                        来源读取失败 <button onClick={unit.retry}>重试</button>
                      </p>
                    )}
                    {currentUnit?.source_fragments.map((fragment, i) => (
                      <section key={i}>
                        <h3>
                          {cleanBookTitle(
                            bookById.get(fragment.source_id)?.title ||
                              fragment.source_id,
                          )}
                        </h3>
                        {fragment.page_start != null && (
                          <small>第 {fragment.page_start} 页</small>
                        )}
                        <SourceExcerpts excerpts={fragment.excerpts} />
                        <button
                          onClick={() =>
                            navigate(
                              `/books/${enc(fragment.source_id)}${fragment.page_start != null ? `?page=${Math.max(0, fragment.page_start - 1)}` : ''}`,
                            )
                          }
                        >
                          进入教材 <ArrowRight size={14} />
                        </button>
                      </section>
                    ))}
                    {currentUnit &&
                      !currentUnit.source_fragments.length &&
                      currentUnit.evidence.map((evidence) => (
                        <section key={evidence.id}>
                          <h3>
                            {cleanBookTitle(
                              bookById.get(evidence.source_id)?.title ||
                                evidence.source_id,
                            )}
                          </h3>
                          <SourceExcerpts excerpts={[evidence]} />
                        </section>
                      ))}
                    {currentUnit &&
                      !currentUnit.source_fragments.length &&
                      !currentUnit.evidence.length && (
                        <p>当前知识暂无可展示的来源片段。</p>
                      )}
                  </div>
                )}
              </>
            )
          )}
        </aside>
      )}
    </main>
  );
}
