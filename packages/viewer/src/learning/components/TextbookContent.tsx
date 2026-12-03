import { lazy, Suspense, useEffect } from 'react';
import { MarkdownView } from '@/components/MarkdownView';
import * as data from '../data';
import { useResource } from '../useResource';
import {
  navigate,
  useNavigation,
  getCurrentEntry,
  useRestore,
} from '../navigation/NavigationProvider';
import { patchRoute } from '../navigation/routes';
import { State } from './shared';
const Pdf = lazy(() =>
  import('../BookPdf').then((module) => ({ default: module.BookPdf })),
);

export function TextbookContent({
  source,
  book,
  startPage = 1,
}: {
  source: string;
  book: string;
  startPage?: number;
}) {
  const { route, entry } = useNavigation();
  const page = Number(route.query.get('p') || startPage);
  const capability = useResource(`${source}:${book}`, (signal) =>
    data.readerCapabilities(source, book, signal),
  );
  const resources = capability.data;
  const view = route.query.get('view') || (resources?.pdfUrl ? 'pdf' : 'ocr');
  const reader = useResource(
    resources?.ocr && view === 'ocr' ? `${source}:${book}:${page}` : '',
    (signal) => data.reader(source, book, page - 1, signal),
  );
  function update(p: number, mode = view) {
    navigate(patchRoute(route, { p, view: mode }), { replace: true });
  }
  useEffect(() => {
    if (
      getCurrentEntry().id !== entry.id ||
      !resources ||
      (!resources.pdfUrl && !resources.ocr) ||
      (route.query.has('p') && route.query.has('view'))
    )
      return;
    navigate(patchRoute(route, { p: page, view }), { replace: true });
  }, [resources, route.path, page, view]);
  useRestore(Boolean(resources) && view === 'ocr' && !reader.loading);
  return (
    <State {...capability}>
      {resources && (
        <>
          {(resources.pdfUrl || resources.ocr) && (
            <div
              className="book-toolbar"
              role="group"
              aria-label="原文阅读模式"
            >
              <button
                aria-pressed={view === 'pdf'}
                className={view === 'pdf' ? 'active' : ''}
                onClick={() => update(page, 'pdf')}
              >
                原始 PDF
              </button>
              <button
                aria-pressed={view === 'ocr'}
                className={view === 'ocr' ? 'active' : ''}
                onClick={() => update(page, 'ocr')}
              >
                OCR 正文
              </button>
            </div>
          )}
          {view === 'pdf' && resources.pdfUrl ? (
            <Suspense fallback={<p role="status">正在打开 PDF…</p>}>
              <Pdf url={resources.pdfUrl} pdf={resources.pdf} page={page} onPage={update} />
            </Suspense>
          ) : view === 'ocr' && resources.ocr ? (
            <State {...reader}>
              {reader.data && (
                <>
                  <div className="reader-controls">
                    <button
                      disabled={page <= 1}
                      onClick={() => update(page - 1)}
                    >
                      上一页
                    </button>
                    <span>
                      文档第 {reader.data.page_number} /{' '}
                      {reader.data.page_count} 页
                    </span>
                    <button
                      disabled={page >= reader.data.page_count}
                      onClick={() => update(page + 1)}
                    >
                      下一页
                    </button>
                  </div>
                  <div className="book-reader">
                    {reader.data.blocks.map((block) =>
                      block.image_path ? (
                        <figure key={block.id}>
                          <img
                            src={`/api/source/${encodeURIComponent(source)}/assets/${encodeURIComponent(block.image_path)}`}
                            alt={block.caption || '教材图片'}
                          />
                          {block.caption && (
                            <figcaption>{block.caption}</figcaption>
                          )}
                        </figure>
                      ) : block.text || block.math ? (
                        <MarkdownView
                          key={block.id}
                          content={
                            block.type === 'equation_interline'
                              ? `$$\n${block.math || block.text}\n$$`
                              : block.text || block.math || ''
                          }
                        />
                      ) : null,
                    )}
                  </div>
                </>
              )}
            </State>
          ) : (
            <div className="learning-state">
              <p>
                {resources.message ||
                  (view === 'pdf'
                    ? '这本教材尚未接入 PDF。'
                    : '这本教材尚未接入 OCR 正文。')}
              </p>
              {view === 'pdf' && resources.ocr && (
                <button onClick={() => update(page, 'ocr')}>
                  阅读 OCR 正文
                </button>
              )}
              {view === 'ocr' && resources.pdfUrl && (
                <button onClick={() => update(page, 'pdf')}>阅读 PDF</button>
              )}
              <button onClick={capability.retry}>重新加载</button>
            </div>
          )}
        </>
      )}
    </State>
  );
}
