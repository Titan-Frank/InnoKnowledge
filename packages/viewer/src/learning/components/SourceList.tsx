import type { ApiUnit, LearningBook } from '@okm/types';
import { MarkdownView } from '@/components/MarkdownView';
import { NavLink, useNavigation } from '../navigation/NavigationProvider';
import { routePath } from '../navigation/routes';
import { bookTitle } from './shared';

export function SourceList({
  unit,
  books,
}: {
  unit: ApiUnit;
  books: LearningBook[];
}) {
  const { route } = useNavigation();
  const contextBook =
    route.page === 'books' ? route.id : route.query.get('book');
  const contextSection =
    route.page === 'books' ? route.section : route.query.get('section');
  const fragments = unit.source_fragments.length
    ? unit.source_fragments
    : unit.evidence.map((evidence) => ({
        source_id: evidence.source_id,
        anchor_ref: evidence.anchor_ref,
        page_start:
          typeof evidence.page_start === 'number' ? evidence.page_start : null,
        page_end:
          typeof evidence.page_end === 'number' ? evidence.page_end : null,
        excerpts: [evidence],
      }));
  return (
    <div className="source-list">
      {!fragments.length && (
        <p className="learning-muted">这条知识暂时没有可展示的教材出处。</p>
      )}
      {fragments.map((fragment, index) => (
        <section
          className="source-fragment"
          key={`${fragment.source_id}:${fragment.anchor_ref}:${index}`}
        >
          <h3>
            {bookTitle(
              books.find((book) => book.book_id === fragment.source_id)
                ?.title || fragment.source_id,
            )}
          </h3>
          {fragment.page_start != null && (
            <small>
              文档第 {fragment.page_start} 页
              {fragment.page_end && fragment.page_end !== fragment.page_start
                ? `–${fragment.page_end} 页`
                : ''}
            </small>
          )}
          <details data-state-key={`excerpt:${fragment.source_id}:${index}`}>
            <summary>查看出处摘录</summary>
            {fragment.excerpts.map((excerpt) => (
              <blockquote key={excerpt.id}>
                <MarkdownView content={excerpt.excerpt} />
              </blockquote>
            ))}
          </details>
          <NavLink
            className="learning-link"
            overlay
            to={routePath('sources', fragment.source_id, {
              node: unit.node.id,
              book:
                contextBook === fragment.source_id ? contextBook : undefined,
              section:
                contextBook === fragment.source_id
                  ? contextSection || undefined
                  : undefined,
              evidence: fragment.excerpts[0]?.id,
              anchor: fragment.anchor_ref || undefined,
              p: fragment.page_start ?? undefined,
              view: 'pdf',
            })}
          >
            查看原文 →
          </NavLink>
        </section>
      ))}
    </div>
  );
}
