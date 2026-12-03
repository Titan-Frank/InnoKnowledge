import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Network, Search } from '@/lib/lucide-icons';
import { textbookDisplayTitle } from '@/lib/textbook-display';
import { useAppState } from '@/hooks/useAppState';

export function GraphWelcome({ onExplore }: { onExplore: () => void }) {
  const { knowledgeGraph, setSelectedBook, setSelectedNodeId, setLayerMode, setSelectedTypes } = useAppState();
  const [query, setQuery] = useState('');
  const books = useMemo(() => knowledgeGraph ? Array.from(knowledgeGraph.booksById.values())
    .map((book) => ({ id: book.bookId, title: textbookDisplayTitle(book.outline) }))
    .sort((a, b) => a.title.localeCompare(b.title, 'zh-CN', { numeric: true })) : [], [knowledgeGraph]);
  const matches = useMemo(() => {
    const value = query.trim().toLocaleLowerCase();
    if (!knowledgeGraph || !value) return [];
    return knowledgeGraph.nodes.filter((node) => [node.name, node.description, ...node.aliases]
      .some((text) => text.toLocaleLowerCase().includes(value)))
      .sort((a, b) => b.degree - a.degree || a.name.localeCompare(b.name, 'zh-CN')).slice(0, 12);
  }, [knowledgeGraph, query]);

  function openNode(id: string) {
    if (!knowledgeGraph) return;
    setSelectedBook('all');
    setSelectedTypes(new Set(knowledgeGraph.availableTypes));
    setLayerMode('all');
    setSelectedNodeId(id);
    onExplore();
  }

  return (
    <main className="okm-welcome min-h-0 flex-1 overflow-y-auto">
      <div className="okm-welcome-inner">
        <div className="okm-welcome-intro">
          <div className="okm-eyebrow"><span /> 知识探索</div>
          <h1>从一个问题，<br />发现知识之间的联系。</h1>
          <p>搜索知识点，或从教材开始探索。查看相关知识、内容和来源。</p>
          <label className="okm-welcome-search">
            <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索知识、概念或方法" aria-label="搜索知识、概念或方法" />
          </label>
          {query.trim() && (
            <div className="okm-welcome-results" aria-live="polite">
              {matches.length ? matches.map((node) => (
                <button key={node.id} type="button" onClick={() => openNode(node.id)}>
                  <span><strong>{node.name}</strong><small>{node.displayTypeLabel || '知识对象'}</small></span><ArrowRight className="h-4 w-4" />
                </button>
              )) : <p>没有找到匹配的知识，试试其他关键词。</p>}
            </div>
          )}
        </div>

        <div className="okm-welcome-section">
          <div className="okm-section-heading"><div><span className="okm-section-kicker">从教材出发</span><h2>选择一本教材</h2><p>按教材缩小范围，再探索其中的知识网络。</p></div><BookOpen className="h-5 w-5" aria-hidden="true" /></div>
          {books.length ? <div className="okm-book-grid">{books.map((book) => (
            <button key={book.id} type="button" onClick={() => { setSelectedNodeId(null); setSelectedBook(book.id); onExplore(); }}>
              <span className="okm-book-icon"><BookOpen className="h-4 w-4" /></span><span>{book.title}</span><ArrowRight className="h-4 w-4 okm-book-arrow" />
            </button>
          ))}</div> : <p className="okm-empty-books">当前数据源没有可浏览的教材目录。你仍可以搜索知识或查看完整图谱。</p>}
        </div>
        <button type="button" className="okm-overview-link" onClick={() => { setSelectedNodeId(null); setSelectedBook('all'); onExplore(); }}><Network className="h-4 w-4" /> 查看完整知识网络 <ArrowRight className="h-4 w-4" /></button>
      </div>
    </main>
  );
}
