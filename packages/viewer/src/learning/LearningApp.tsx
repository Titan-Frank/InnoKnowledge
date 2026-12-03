import { lazy, Suspense, useEffect, useState } from 'react';
import { GitBranch, Menu, Moon, Search, Settings, Sun } from 'lucide-react';
import type { LearningBook } from '@okm/types';
import 'katex/dist/katex.min.css';
import * as data from './data';
import { useResource } from './useResource';
import { State } from './components/shared';
import { PageBoundary } from './components/PageBoundary';
import {
  NavigationProvider,
  NavigationFrame,
  NavLink,
  areaPath,
  getEntry,
  navigate,
  useNavigation,
  type Entry,
} from './navigation/NavigationProvider';
import { parseRoute, routePath } from './navigation/routes';
import './learning.css';
import './navigation.css';

const Atlas = lazy(() => import('./Atlas'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const KnowledgePage = lazy(() => import('./pages/KnowledgePage'));
const BooksPage = lazy(() => import('./pages/BooksPage'));
const BookPage = lazy(() => import('./pages/BookPage'));
const SourceReader = lazy(() => import('./components/SourceReader'));
const Legacy = import.meta.env.VITE_PUBLIC_ARTIFACT_BASE
  ? null
  : lazy(() => import('@/App').then((module) => ({ default: module.App })));

function PageView({
  entry,
  source,
  books,
}: {
  entry: Entry;
  source: string;
  books: LearningBook[];
}) {
  const route = parseRoute(entry.path);
  if (route.error)
    return (
      <main className="learning-container learning-page">
        <h1>链接暂时无法打开</h1>
        <p>{route.error}</p>
        <NavLink to="/network">打开图谱首页</NavLink>
      </main>
    );
  switch (route.page) {
    case 'network':
      return (
        <Atlas
          source={source}
          books={books}
          id={route.id}
          query={route.query}
        />
      );
    case 'search':
      return <SearchPage source={source} books={books} />;
    case 'knowledge':
      return <KnowledgePage source={source} books={books} />;
    case 'books':
      return route.id ? (
        <BookPage source={source} books={books} />
      ) : (
        <BooksPage books={books} />
      );
    case 'sources':
      return <SourceReader source={source} books={books} overlay={false} />;
  }
}
function LearningAppMain() {
  const { entry, route } = useNavigation();
  const [menu, setMenu] = useState(false);
  const [theme, setTheme] = useState(
    document.documentElement.dataset.theme || 'light',
  );
  const meta = useResource('meta', data.meta);
  const source =
    entry.source ||
    meta.data?.active_source ||
    meta.data?.sources[0]?.key ||
    '';
  const validSource = Boolean(
    meta.data?.sources.some((item) => item.key === source),
  );
  const catalog = useResource(validSource ? source : '', (signal) =>
    data.catalog(source, signal),
  );
  const books = catalog.data?.books || [];
  const background =
    route.page === 'sources' ? getEntry(entry.background) : undefined;
  const visible = background?.source === source ? background : entry;
  const overlay = visible.id !== entry.id;
  useEffect(() => {
    if (!entry.source && source)
      navigate(entry.path, { replace: true, source });
  }, [source, entry.source, entry.path]);
  useEffect(() => setMenu(false), [entry.path]);
  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('okm-theme', next);
    } catch {
      /* Keep the active theme when storage is unavailable. */
    }
    setTheme(next);
  }
  const contextBook =
    route.page === 'books' ? route.id : route.query.get('book') || '';
  return (
    <div className="learning-app">
      <a
        className="learning-skip"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        跳到主要内容
      </a>
      <div className="learning-surface" inert={overlay}>
        <header className="learning-header">
          <NavLink className="learning-brand" to="/network">
            <span className="brand-mark">
              <GitBranch size={20} />
            </span>
            <span>
              <strong>Open Knowledge Map</strong>
              <small>知识因连接而清晰</small>
            </span>
          </NavLink>
          <nav className={menu ? 'open' : ''} aria-label="主导航">
            {[
              ['network', '图谱'],
              ['books', '教材'],
            ].map(([area, label]) => (
              <NavLink
                key={area}
                resume
                className={entry.area === area ? 'active' : ''}
                aria-current={entry.area === area ? 'page' : undefined}
                to={areaPath(area as 'network' | 'books')}
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="learning-actions">
            {meta.data && meta.data.sources.length > 1 && (
              <select
                aria-label="数据源"
                value={source}
                onChange={(event) =>
                  navigate('/network', { source: event.target.value })
                }
              >
                {meta.data.sources.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.label}
                  </option>
                ))}
              </select>
            )}
            <NavLink
              className="icon-button"
              aria-label="搜索"
              to={routePath('search', '', { book: contextBook })}
            >
              <Search size={19} />
            </NavLink>
            <button
              className="icon-button"
              aria-label="切换主题"
              onClick={toggleTheme}
            >
              {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            </button>
            {!data.isPublic && (
              <a
                className="management-link"
                href={`${window.location.pathname}?${new URLSearchParams({ source, ui: 'legacy' })}`}
              >
                <Settings size={16} /> 管理
              </a>
            )}
            <button
              className="icon-button mobile-menu"
              aria-label="打开导航"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <Menu size={20} />
            </button>
          </div>
        </header>
        <State {...meta}>
          <State {...catalog}>
            {source && !validSource ? (
              <main className="learning-container learning-page">
                <h1>这个数据源已不可用</h1>
                <button
                  onClick={() =>
                    navigate('/network', {
                      source:
                        meta.data?.active_source ||
                        meta.data?.sources[0]?.key ||
                        '',
                      replace: true,
                    })
                  }
                >
                  打开可用图谱
                </button>
              </main>
            ) : !source ? (
              <p className="learning-state">当前没有可用的数据源。</p>
            ) : (
              <NavigationFrame entry={visible}>
                <Suspense
                  fallback={
                    <p className="learning-state" role="status">
                      正在打开内容…
                    </p>
                  }
                >
                  <PageView
                    key={source}
                    entry={visible}
                    source={source}
                    books={books}
                  />
                </Suspense>
              </NavigationFrame>
            )}
          </State>
        </State>
      </div>
      {overlay && (
        <Suspense fallback={<p role="status">正在打开教材原文…</p>}>
          <SourceReader source={source} books={books} overlay />
        </Suspense>
      )}
    </div>
  );
}
export default function LearningApp() {
  return Legacy &&
    new URLSearchParams(window.location.search).get('ui') === 'legacy' ? (
    <Suspense fallback={<p className="learning-state">正在打开工作台…</p>}>
      <Legacy />
    </Suspense>
  ) : (
    <NavigationProvider>
      <PageBoundary>
        <LearningAppMain />
      </PageBoundary>
    </NavigationProvider>
  );
}
