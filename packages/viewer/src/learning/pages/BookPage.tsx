import { useEffect, useMemo } from 'react';
import type { LearningBook, OutlineItem } from '@okm/types';
import * as data from '../data';
import { useResource } from '../useResource';
import {
  BackLink,
  NavLink,
  navigate,
  updateEntryLabel,
  useEntryState,
  useNavigation,
  useRestore,
} from '../navigation/NavigationProvider';
import { patchRoute, routePath } from '../navigation/routes';
import { State, bookTitle, flattenOutline } from '../components/shared';
import { KnowledgePreview } from '../components/KnowledgePreview';
import { TextbookContent } from '../components/TextbookContent';

export default function BookPage({
  source,
  books,
}: {
  source: string;
  books: LearningBook[];
}) {
  const { route, entry } = useNavigation();
  const book = route.id;
  const section = route.section;
  const preview = route.query.get('preview') || '';
  const offset = Number(route.query.get('offset') || 0);
  const outline = useResource(`${source}:${book}`, (signal) =>
    data.outline(source, book, signal),
  );
  const items = useMemo(
    () => (outline.data ? flattenOutline(outline.data) : []),
    [outline.data],
  );
  const selected = items.find((item) => item.id === section);
  const units = useResource(
    section && selected ? `${source}:${book}:${section}:${offset}` : '',
    (signal) => data.section(source, book, section, offset, signal),
  );
  const unit = useResource(preview ? `${source}:${preview}` : '', (signal) =>
    data.unit(source, preview, signal),
  );
  const [expanded, setExpanded] = useEntryState<string[]>(
    `outline:${book}`,
    [],
  );
  const [directoryOpen, setDirectoryOpen] = useEntryState(
    'book-directory',
    false,
  );
  const title = bookTitle(
    books.find((item) => item.book_id === book)?.title ||
      outline.data?.title ||
      book,
  );
  useRestore(Boolean(outline.data));
  useEffect(() => {
    updateEntryLabel(selected?.title || selected?.label || title, entry.id);
  }, [selected, title, entry.id]);
  useEffect(() => {
    if (!selected) return;
    const ancestors: string[] = [];
    let parent = selected.parent_id;
    while (parent && !ancestors.includes(parent)) {
      ancestors.push(parent);
      parent = items.find((item) => item.id === parent)?.parent_id;
    }
    if (ancestors.some((id) => !expanded.includes(id)))
      setExpanded((old) => [...new Set([...old, ...ancestors])]);
  }, [selected, items, expanded, setExpanded]);
  function chapterPath(item: OutlineItem) {
    return routePath(
      'books',
      book,
      {
        view: route.query.get('view') || undefined,
        p: item.page_start ?? undefined,
      },
      item.id,
    );
  }
  function tree(parent?: string, seen = new Set<string>()): React.ReactNode {
    return items
      .filter((item) =>
        parent
          ? item.parent_id === parent
          : !item.parent_id ||
            !items.some((other) => other.id === item.parent_id),
      )
      .filter((item) => !seen.has(item.id))
      .map((item) => {
        const hasChildren = items.some((child) => child.parent_id === item.id);
        const open = expanded.includes(item.id);
        return (
          <div key={item.id} className="outline-group">
            <div className="outline-row">
              <NavLink
                className={item.id === section ? 'active' : ''}
                to={chapterPath(item)}
                onClick={() => setDirectoryOpen(false)}
              >
                {item.title || item.label}
              </NavLink>
              {hasChildren && (
                <button
                  aria-label={`${open ? '收起' : '展开'}${item.title || item.label}`}
                  aria-expanded={open}
                  onClick={() =>
                    setExpanded((old) =>
                      open
                        ? old.filter((id) => id !== item.id)
                        : [...old, item.id],
                    )
                  }
                >
                  {open ? '−' : '+'}
                </button>
              )}
            </div>
            {open && (
              <div className="outline-children">
                {tree(item.id, new Set([...seen, item.id]))}
              </div>
            )}
          </div>
        );
      });
  }
  if (outline.data && section && !selected)
    return (
      <main className="learning-container learning-page">
        <BackLink fallback={routePath('books', book)} />
        <h1>该章节已不可用</h1>
        <NavLink to={routePath('books', book)}>打开教材目录</NavLink>
      </main>
    );
  return (
    <main
      className={`book-workspace ${preview ? 'with-preview' : ''}`}
      id="main-content"
      tabIndex={-1}
    >
      <aside
        className={`book-directory ${directoryOpen ? 'is-open' : ''}`}
        data-scroll-key="book-directory"
      >
        <NavLink className="learning-back" to="/books">
          ← 教材书架
        </NavLink>
        <h2>{title}</h2>
        <State {...outline}>
          <nav aria-label="章节目录">{tree()}</nav>
          {outline.data && !items.length && <p>这本教材暂缺章节目录。</p>}
        </State>
      </aside>
      <section className="book-reading">
        <BackLink fallback="/books" />
        <div className="book-heading">
          <button
            className="book-directory-toggle"
            aria-expanded={directoryOpen}
            onClick={() => setDirectoryOpen(!directoryOpen)}
          >
            章节目录
          </button>
          <NavLink
            className="learning-link"
            to={routePath('network', '', { book, section })}
          >
            查看章节图谱 →
          </NavLink>
        </div>
        <nav className="reading-breadcrumb" aria-label="教材层级">
          <NavLink to={routePath('books', book)}>{title}</NavLink>
          {selected && <> / {selected.title || selected.label}</>}
        </nav>
        <h1 tabIndex={-1}>{selected?.title || selected?.label || title}</h1>
        <TextbookContent
          source={source}
          book={book}
          startPage={Math.max(1, selected?.page_start ?? 1)}
        />
        {section && (
          <section className="reading-block">
            <h2>本章节关联知识</h2>
            <State {...units}>
              {units.data && (
                <>
                  <div className="learning-results">
                    {units.data.items.map((item) => (
                      <NavLink
                        key={item.id}
                        data-focus-key={`book-unit:${item.id}`}
                        to={patchRoute(route, {
                          preview: item.id,
                          tab: 'understand',
                        })}
                      >
                        <span>
                          <strong>{item.name}</strong>
                          <p>{item.definition}</p>
                        </span>
                        <span>→</span>
                      </NavLink>
                    ))}
                  </div>
                  {!units.data.items.length && <p>该章节暂无关联知识。</p>}
                  {units.data.total > 30 && (
                    <div className="reader-controls">
                      <button
                        disabled={!offset}
                        onClick={() =>
                          navigate(
                            patchRoute(route, {
                              offset: Math.max(0, offset - 30),
                            }),
                            { replace: true },
                          )
                        }
                      >
                        上一组
                      </button>
                      <span>
                        {offset + 1}–{offset + units.data.items.length} /{' '}
                        {units.data.total}
                      </span>
                      <button
                        disabled={
                          offset + units.data.items.length >= units.data.total
                        }
                        onClick={() =>
                          navigate(patchRoute(route, { offset: offset + 30 }), {
                            replace: true,
                          })
                        }
                      >
                        下一组
                      </button>
                    </div>
                  )}
                </>
              )}
            </State>
          </section>
        )}
      </section>
      {preview && (
        <aside
          className="book-preview"
          data-scroll-key="book-preview"
          aria-label="知识预览"
        >
          <button
            className="learning-back"
            aria-label="关闭知识预览"
            onClick={() => {
              navigate(
                patchRoute(route, { preview: undefined, tab: undefined }),
                { replace: true },
              );
              requestAnimationFrame(() => {
                const trigger = [
                  ...document.querySelectorAll<HTMLElement>('[data-focus-key]'),
                ].find(
                  (element) =>
                    element.dataset.focusKey === `book-unit:${preview}`,
                );
                trigger?.focus({ preventScroll: true });
              });
            }}
          >
            关闭 ×
          </button>
          <KnowledgePreview
            resource={unit}
            books={books}
            id={preview}
            name={unit.data?.node.name || '知识预览'}
            book={book}
            section={section}
          />
          <NavLink
            className="learning-link"
            to={routePath('network', preview, { book, section })}
          >
            在图谱中定位 →
          </NavLink>
        </aside>
      )}
    </main>
  );
}
