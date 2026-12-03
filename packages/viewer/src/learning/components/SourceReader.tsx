import { useEffect, useRef } from 'react';
import type { LearningBook } from '@okm/types';
import { MarkdownView } from '@/components/MarkdownView';
import * as data from '../data';
import { useResource } from '../useResource';
import {
  BackLink,
  NavLink,
  returnToOrigin,
  updateEntryLabel,
  useNavigation,
  useRestore,
} from '../navigation/NavigationProvider';
import { routePath } from '../navigation/routes';
import { bookTitle, State } from './shared';
import { TextbookContent } from './TextbookContent';

export default function SourceReader({
  source,
  books,
  overlay,
}: {
  source: string;
  books: LearningBook[];
  overlay: boolean;
}) {
  const { route, entry } = useNavigation();
  const book = route.id;
  const node = route.query.get('node') || '';
  const evidence = route.query.get('evidence') || '';
  const anchor = route.query.get('anchor') || '';
  const unit = useResource(node ? `${source}:${node}` : '', (signal) =>
    data.unit(source, node, signal),
  );
  const fallback = node
    ? routePath('knowledge', node)
    : routePath('books', book);
  const panel = useRef<HTMLDivElement>(null);
  const title = bookTitle(
    books.find((item) => item.book_id === book)?.title || book,
  );
  const availableExcerpts = [
    ...(unit.data?.evidence || []),
    ...(unit.data?.source_fragments || []).flatMap((fragment) =>
      fragment.excerpts.map((excerpt) => ({
        ...excerpt,
        source_id: fragment.source_id,
        anchor_ref: fragment.anchor_ref,
      })),
    ),
  ];
  const excerpts = [
    ...new Map(
      availableExcerpts
        .filter(
          (item) =>
            item.source_id === book &&
            (evidence
              ? item.id === evidence
              : anchor
                ? item.anchor_ref === anchor
                : true),
        )
        .map((item) => [item.id, item]),
    ).values(),
  ];
  useRestore(!unit.loading);
  useEffect(() => {
    updateEntryLabel(`${title}原文`, entry.id);
  }, [title, entry.id]);
  useEffect(() => {
    if (!overlay) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.querySelector<HTMLElement>('button')?.focus();
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        returnToOrigin(fallback);
      }
      if (event.key !== 'Tab') return;
      const elements = [
        ...(panel.current?.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),summary',
        ) || []),
      ].filter((element) => element.getClientRects().length);
      const first = elements[0];
      const last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener('keydown', key);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', key);
    };
  }, [overlay, fallback]);
  return (
    <div className={overlay ? 'source-reader-overlay' : 'source-reader-page'}>
      <div
        ref={panel}
        role={overlay ? 'dialog' : undefined}
        aria-modal={overlay || undefined}
        aria-label="教材原文"
        className="source-reader-panel"
        data-scroll-key="source-reader"
      >
        <header className="source-reader-header">
          <BackLink fallback={fallback} />
          <NavLink
            className="learning-link"
            to={routePath(
              'books',
              book,
              {
                p: route.query.get('p') || undefined,
                view: route.query.get('view') || undefined,
              },
              route.query.get('section') || undefined,
            )}
          >
            进入教材阅读 →
          </NavLink>
        </header>
        <h1 tabIndex={-1}>{title}</h1>
        {node && (
          <p className="learning-muted">
            知识出处 · {unit.data?.node.name || '正在读取知识'}
          </p>
        )}
        {node && (
          <State {...unit}>
            {excerpts.map((item) => (
              <details
                key={item.id}
                data-state-key={`source:${item.id}`}
                open={!route.query.has('p')}
              >
                <summary>查看对应摘录</summary>
                <MarkdownView content={item.excerpt} />
              </details>
            ))}
            {unit.data && (evidence || anchor) && !excerpts.length && (
              <p role="alert">
                这条出处与当前教材的对应关系已不可用，下面可阅读教材原文。
              </p>
            )}
          </State>
        )}
        {route.query.has('p') || !node ? (
          <TextbookContent source={source} book={book} />
        ) : (
          <p className="learning-muted">
            这条出处暂缺可靠页码。可以从“进入教材阅读”打开目录。
          </p>
        )}
      </div>
    </div>
  );
}
