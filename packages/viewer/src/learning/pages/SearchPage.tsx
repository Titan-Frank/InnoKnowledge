import { useEffect, useRef, useState } from 'react';
import type { GroundedGenerationResponse, LearningBook } from '@okm/types';
import { MarkdownView } from '@/components/MarkdownView';
import * as data from '../data';
import { useResource } from '../useResource';
import {
  BackLink,
  NavLink,
  navigate,
  updateEntryLabel,
  useNavigation,
  useRestore,
} from '../navigation/NavigationProvider';
import { patchRoute, routePath } from '../navigation/routes';
import { State, bookTitle, recent } from '../components/shared';

export default function SearchPage({
  source,
  books,
}: {
  source: string;
  books: LearningBook[];
}) {
  const { route, entry } = useNavigation();
  const q = route.query.get('q') || '';
  const book = route.query.get('book') || '';
  const [draft, setDraft] = useState(q);
  const [answer, setAnswer] = useState<GroundedGenerationResponse>();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | undefined>(undefined);
  const result = useResource(q ? `${source}:${q}:${book}` : '', (signal) =>
    data.search(source, q, book, signal),
  );
  useEffect(() => {
    setDraft(q);
    setAnswer(undefined);
    setError('');
    setAsking(false);
    updateEntryLabel(q ? `“${q}”的搜索结果` : '搜索', entry.id);
    return () => request.current?.abort();
  }, [source, q, book, entry.id]);
  useRestore(!result.loading);
  async function ask() {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setAsking(true);
    setError('');
    try {
      const response = await fetch(
        `/api/source/${encodeURIComponent(source)}/grounded-generate`,
        {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: q }),
        },
      );
      if (!response.ok) throw new Error('问答服务暂不可用');
      const value = await response.json();
      if (!controller.signal.aborted) setAnswer(value);
    } catch (error) {
      if (!controller.signal.aborted)
        setError(error instanceof Error ? error.message : '请求失败');
    } finally {
      if (!controller.signal.aborted) setAsking(false);
    }
  }
  return (
    <main
      className="learning-container learning-page learning-search-page"
      id="main-content"
      tabIndex={-1}
    >
      <BackLink />
      <h1 tabIndex={-1}>搜索知识</h1>
      <form
        className="learning-search"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim())
            navigate(routePath('search', '', { q: draft.trim(), book }));
        }}
      >
        <input
          autoFocus={!q}
          aria-label="搜索知识"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="搜索一个概念、方法，或你不理解的问题"
        />
        <button type="submit">搜索</button>
      </form>
      <div className="learning-filter">
        <label>
          搜索范围
          <select
            value={book}
            onChange={(event) =>
              navigate(patchRoute(route, { book: event.target.value }), {
                replace: true,
              })
            }
          >
            <option value="">全部知识</option>
            {books.map((item) => (
              <option key={item.book_id} value={item.book_id}>
                {bookTitle(item.title)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!q && (
        <section className="reading-block">
          <h2>最近阅读</h2>
          {recent(source).length ? (
            <div className="learning-chips">
              {recent(source).map((item) => (
                <NavLink key={item.id} to={routePath('knowledge', item.id)}>
                  {item.name}
                </NavLink>
              ))}
            </div>
          ) : (
            <p className="learning-muted">
              输入知识名称开始查找，也可以从教材目录出发。
            </p>
          )}
          <NavLink className="learning-link" to="/books">
            浏览教材 →
          </NavLink>
        </section>
      )}
      {q && (
        <State {...result}>
          {result.data && (
            <>
              <p className="learning-muted">
                找到 {result.data.hits.length} 条结果
              </p>
              <div className="learning-results">
                {result.data.hits.map((hit) => (
                  <NavLink
                    key={hit.id}
                    to={routePath('knowledge', hit.id, { book })}
                  >
                    <span>
                      <strong>{hit.canonical_name}</strong>
                      <p>{hit.definition}</p>
                      <small>
                        {hit.books
                          ?.map((item) => bookTitle(item.title))
                          .join(' · ')}
                      </small>
                    </span>
                    <span>→</span>
                  </NavLink>
                ))}
              </div>
              {!result.data.hits.length && (
                <p>没有找到相关知识，可以换个词试试。</p>
              )}
            </>
          )}
        </State>
      )}
      {q && !data.isPublic && (
        <section className="reading-block">
          <button className="learning-link" disabled={asking} onClick={ask}>
            {asking ? '正在查找依据…' : '问一问这个问题'}
          </button>
          {error && <p role="alert">{error}</p>}
          {answer && (
            <>
              <MarkdownView content={answer.answer} />
              {answer.citations.map((citation, index) => (
                <NavLink
                  key={index}
                  className="learning-link"
                  to={routePath('knowledge', citation.node_id, { book })}
                >
                  查看依据 {index + 1}
                </NavLink>
              ))}
            </>
          )}
        </section>
      )}
    </main>
  );
}
