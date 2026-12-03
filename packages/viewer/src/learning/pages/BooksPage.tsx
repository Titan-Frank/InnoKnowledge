import * as data from '../data';
import type { LearningBook } from '@okm/types';
import {
  NavLink,
  navigate,
  useNavigation,
  useRestore,
} from '../navigation/NavigationProvider';
import { patchRoute, routePath } from '../navigation/routes';
import { bookTitle } from '../components/shared';

export default function BooksPage({ books }: { books: LearningBook[] }) {
  const { route, entry } = useNavigation();
  const fields = [
    ['subject', '学科'],
    ['stage', '学段'],
    ['grade', '年级'],
    ['publisher', '版本'],
  ] as const;
  const q = route.query.get('q') || '';
  const filtered = books.filter(
    (book) =>
      `${book.title} ${book.subject || ''} ${book.stage || ''} ${book.grade || ''} ${book.publisher || ''}`
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      fields.every(
        ([key]) => !route.query.get(key) || book[key] === route.query.get(key),
      ),
  );
  useRestore(true);
  return (
    <main
      className="learning-container learning-page"
      id="main-content"
      tabIndex={-1}
    >
      <h1 tabIndex={-1}>教材书架</h1>
      <p className="learning-muted">选择教材，从章节开始阅读。</p>
      <input
        className="learning-input"
        aria-label="查找教材"
        placeholder="查找教材、学科或年级"
        value={q}
        onChange={(event) =>
          navigate(patchRoute(route, { q: event.target.value }), {
            replace: true,
          })
        }
      />
      <div className="learning-filter">
        {fields.map(([key, title]) => {
          const options = [
            ...new Set(
              books
                .map((book) => book[key])
                .filter((value): value is string => Boolean(value)),
            ),
          ];
          return options.length ? (
            <label key={key}>
              {title}
              <select
                value={route.query.get(key) || ''}
                onChange={(event) =>
                  navigate(patchRoute(route, { [key]: event.target.value }), {
                    replace: true,
                  })
                }
              >
                <option value="">全部</option>
                {options.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          ) : null;
        })}
      </div>
      <div className="learning-book-list">
        {filtered.map((book) => (
          <NavLink
            className="learning-book"
            key={book.book_id}
            to={routePath('books', book.book_id)}
          >
            <span>
              <small>{book.subject || '教材'}</small>
              <strong>{bookTitle(book.title)}</strong>
            </span>
            <span>→</span>
          </NavLink>
        ))}
      </div>
      {!data.isPublic && (
        <p className="learning-extra">
          <a
            className="learning-link"
            href={`${window.location.pathname}?${new URLSearchParams({ source: entry.source, ui: 'legacy', workspace: 'textbook' })}`}
          >
            补充教材资源 →
          </a>
        </p>
      )}
      {!filtered.length && <p className="learning-state">没有找到教材。</p>}
    </main>
  );
}
