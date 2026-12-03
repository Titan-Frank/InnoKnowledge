import { useEffect, useRef, useState } from 'react';
import type { PublicTextbookPdf } from '@okm/types';
import { PdfPageCanvas, pdfPageCount } from '@/components/PdfPageCanvas';
import { useResource } from './useResource';
import { useEntryState, useRestore } from './navigation/NavigationProvider';
import { State } from './components/shared';

export function BookPdf({
  url,
  pdf,
  page,
  onPage,
}: {
  url: string;
  pdf?: PublicTextbookPdf;
  page: number;
  onPage: (page: number) => void;
}) {
  const document = useResource(url, () => pdf ? Promise.resolve(pdf.pageCount) : pdfPageCount(url));
  const currentPage = Math.max(1, Math.min(page, document.data || page));
  const part = pdf?.parts.find(item => currentPage >= item.startPage && currentPage <= item.endPage);
  const pageUrl = part?.file || url;
  const localPage = currentPage - (part?.startPage || 1) + 1;
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(680);
  const [zoom, setZoom] = useEntryState('pdf-zoom', 1);
  const [draft, setDraft] = useState(String(page));
  useEffect(() => setDraft(String(page)), [page]);
  useEffect(() => {
    if (document.data && page > document.data) onPage(document.data);
  }, [document.data, page, onPage]);
  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver((entries) =>
      setWidth(Math.max(200, entries[0].contentRect.width - 24)),
    );
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [document.data]);
  useRestore(Boolean(document.data));
  return (
    <State {...document}>
      {document.data && (
        <section aria-label="教材 PDF 阅读器">
          <div className="reader-controls">
            <button disabled={page <= 1} onClick={() => onPage(page - 1)}>
              上一页
            </button>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const next = Number(draft);
                if (
                  Number.isInteger(next) &&
                  next >= 1 &&
                  next <= document.data!
                )
                  onPage(next);
                else setDraft(String(page));
              }}
            >
              <label>
                PDF 第{' '}
                <input
                  type="number"
                  aria-label="PDF 页码"
                  min={1}
                  max={document.data}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                />{' '}
                / {document.data} 页
              </label>
              <button type="submit">前往</button>
            </form>
            <button
              disabled={page >= document.data}
              onClick={() => onPage(page + 1)}
            >
              下一页
            </button>
            <label>
              缩放
              <select
                aria-label="PDF 缩放"
                value={zoom}
                onChange={(event) => setZoom(Number(event.target.value))}
              >
                <option value={1}>适应宽度</option>
                <option value={1.25}>125%</option>
                <option value={1.5}>150%</option>
              </select>
            </label>
            <a
              href={`${pageUrl}#page=${localPage}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {pdf && pdf.parts.length > 1 ? `新窗口打开第 ${part?.startPage}–${part?.endPage} 页 ↗` : '新窗口打开 ↗'}
            </a>
          </div>
          <div
            className="reader-paper"
            ref={container}
            data-scroll-key="pdf-paper"
          >
            <PdfPageCanvas
              url={pageUrl}
              pageNumber={localPage}
              displayPageNumber={currentPage}
              zoom={(Math.min(900, width) / 680) * zoom}
            />
          </div>
        </section>
      )}
    </State>
  );
}
