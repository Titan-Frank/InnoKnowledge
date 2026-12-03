import { useEffect, useMemo } from 'react';
import type { LearningBook } from '@okm/types';
import { MarkdownView } from '@/components/MarkdownView';
import * as data from '../data';
import { useResource } from '../useResource';
import {
  BackLink,
  NavLink,
  updateEntryLabel,
  useNavigation,
  useRestore,
} from '../navigation/NavigationProvider';
import { routePath } from '../navigation/routes';
import {
  State,
  Teaching,
  TextBlock,
  bookTitle,
  flattenOutline,
  saveRecent,
} from '../components/shared';
import { SourceList } from '../components/SourceList';

export default function KnowledgePage({
  source,
  books,
}: {
  source: string;
  books: LearningBook[];
}) {
  const { route, entry } = useNavigation();
  const id = route.id;
  const book = route.query.get('book') || '';
  const section = route.query.get('section') || '';
  const result = useResource(`${source}:${id}`, (signal) =>
    data.unit(source, id, signal),
  );
  const outline = useResource(book ? `${source}:${book}` : '', (signal) =>
    data.outline(source, book, signal),
  );
  const chapter = useMemo(
    () =>
      outline.data &&
      flattenOutline(outline.data).find((item) => item.id === section),
    [outline.data, section],
  );
  const unit = result.data;
  const semantic = unit?.node.properties?.semantic_core;
  const selectedBook = books.find((item) => item.book_id === book);
  useRestore(Boolean(unit));
  useEffect(() => {
    if (unit) {
      saveRecent(source, id, unit.node.name);
      updateEntryLabel(unit.node.name, entry.id);
    }
  }, [source, id, unit, entry.id]);
  function jump(id: string) {
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }
  return (
    <State {...result}>
      {unit && (
        <main className="reading-layout" id="main-content" tabIndex={-1}>
          <aside className="reading-toc" aria-label="本页目录">
            <span>本页内容</span>
            <button onClick={() => jump('reading-understand')}>理解知识</button>
            {!!semantic?.conditions?.length && (
              <button onClick={() => jump('reading-conditions')}>
                条件与边界
              </button>
            )}
            <button onClick={() => jump('reading-relations')}>相关知识</button>
            <button onClick={() => jump('reading-sources')}>教材出处</button>
          </aside>
          <article className="reading-content">
            <BackLink
              fallback={
                book
                  ? routePath('books', book, {}, section)
                  : routePath('network', id)
              }
            />
            {selectedBook && (
              <nav className="reading-breadcrumb" aria-label="教材上下文">
                <NavLink to={routePath('books', book)}>
                  {bookTitle(selectedBook.title)}
                </NavLink>
                {chapter && (
                  <>
                    {' '}
                    /{' '}
                    <NavLink to={routePath('books', book, {}, section)}>
                      {chapter.title || chapter.label}
                    </NavLink>
                  </>
                )}
              </nav>
            )}
            {book && !selectedBook && (
              <p className="learning-muted">
                原教材范围已不可用，当前显示这条知识的完整内容。
              </p>
            )}
            <h1 tabIndex={-1}>{unit.node.name}</h1>
            {unit.node.definition && (
              <p className="reading-lead">{unit.node.definition}</p>
            )}
            <div className="reading-quick-actions">
              <NavLink
                className="learning-primary"
                to={routePath('network', id, {
                  book: selectedBook?.book_id,
                  section: chapter?.id,
                })}
              >
                在图谱中定位
              </NavLink>
              <button
                className="reading-secondary"
                onClick={() => jump('reading-sources')}
              >
                查看教材出处
              </button>
            </div>
            <div id="reading-understand" />
            <TextBlock title="核心内容" values={semantic?.core_claims} />
            {unit.body?.content && (
              <section className="reading-block">
                <h2>进一步理解</h2>
                {unit.body.generated_from === 'model_generation' && (
                  <p className="learning-muted">
                    模型生成内容，请结合教材来源阅读。
                  </p>
                )}
                <MarkdownView
                  content={unit.body.content}
                  resolveImageUrl={(src) =>
                    data.isPublic
                      ? /^(https?:|data:|blob:)/i.test(src)
                        ? src
                        : undefined
                      : /^(https?:|data:|blob:|\/api\/)/i.test(src)
                        ? src
                        : `/api/source/${encodeURIComponent(source)}/assets/${encodeURIComponent(src)}`
                  }
                />
              </section>
            )}
            <TextBlock title="形式表达" values={semantic?.formal_expressions} />
            <div id="reading-conditions" />
            <TextBlock title="适用条件" values={semantic?.conditions} warning />
            <TextBlock
              title="边界与限制"
              values={semantic?.boundaries}
              warning
            />
            <TextBlock title="反例" values={semantic?.counterexamples} />
            <TextBlock
              title="容易混淆"
              values={semantic?.misconceptions}
              warning
            />
            <Teaching unit={unit} />
            <section className="reading-block" id="reading-relations">
              <h2>相关知识</h2>
              <NavLink
                className="learning-link"
                to={routePath('network', id, {
                  book: selectedBook?.book_id,
                  section: chapter?.id,
                  tab: 'relations',
                })}
              >
                查看知识关系 →
              </NavLink>
            </section>
            <section className="reading-block" id="reading-sources">
              <h2>教材出处</h2>
              <SourceList unit={unit} books={books} />
            </section>
          </article>
          <aside className="reading-sources">
            <h3>知识的出处</h3>
            <p>打开教材原文，对照理解这条知识。</p>
            <button
              className="learning-link"
              onClick={() => jump('reading-sources')}
            >
              查看教材出处 →
            </button>
          </aside>
        </main>
      )}
    </State>
  );
}
