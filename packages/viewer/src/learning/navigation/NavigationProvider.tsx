import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type MouseEvent,
  type AnchorHTMLAttributes,
} from 'react';
import { parseRoute, type Route } from './routes';

type Area = 'network' | 'books' | '';
type Snapshot = {
  y: number;
  captured?: boolean;
  scroll: Record<string, number>;
  details: string[];
  focus?: string;
  values: Record<string, unknown>;
};
export type Entry = {
  id: string;
  index: number;
  source: string;
  path: string;
  parent?: string;
  area: Area;
  label: string;
  background?: string;
};
type Saved = {
  version: number;
  entries: Record<string, Entry>;
  snapshots: Record<string, Snapshot>;
  last: Record<string, string>;
};
const storageKey = 'okm-navigation-v1';
const listeners = new Set<() => void>();
let saved: Saved = { version: 1, entries: {}, snapshots: {}, last: {} };
try {
  const value = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
  if (value?.version === 1 && value.entries && value.snapshots && value.last)
    saved = value;
} catch {
  /* Private browsing may disable storage. */
}
let current: Entry;
let persistenceTimer = 0;
function persist() {
  const ids = Object.keys(saved.entries);
  for (const id of ids.slice(0, Math.max(0, ids.length - 100))) {
    delete saved.entries[id];
    delete saved.snapshots[id];
  }
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(saved));
  } catch {
    /* Navigation works in memory too. */
  }
}
function snapshot(id: string): Snapshot {
  return (saved.snapshots[id] ||= {
    y: 0,
    scroll: {},
    details: [],
    values: {},
  });
}
function capture() {
  if (!current) return;
  const value = snapshot(current.id);
  value.captured = true;
  value.y = window.scrollY;
  document
    .querySelectorAll<HTMLElement>('[data-scroll-key]')
    .forEach((element) => {
      value.scroll[element.dataset.scrollKey!] = element.scrollTop;
    });
  value.details = [
    ...document.querySelectorAll<HTMLDetailsElement>(
      'details[data-state-key][open]',
    ),
  ].map((element) => element.dataset.stateKey!);
  const active = document.activeElement as HTMLElement | null;
  value.focus =
    active?.getAttribute('data-focus-key') ||
    active?.getAttribute('href') ||
    active?.getAttribute('aria-label') ||
    undefined;
  persist();
}
function sourceInUrl() {
  return new URLSearchParams(window.location.search).get('source') || '';
}
function defaultLabel(route: Route) {
  return {
    network: '图谱',
    books: route.id ? '教材阅读' : '教材书架',
    knowledge: '知识阅读',
    search: '搜索结果',
    sources: '教材原文',
  }[route.page];
}
function commit(entry: Entry, replace: boolean) {
  const url = new URL(window.location.href);
  if (entry.source) url.searchParams.set('source', entry.source);
  else url.searchParams.delete('source');
  url.hash = entry.path;
  window.history[replace ? 'replaceState' : 'pushState'](
    { ...window.history.state, okmNavigation: entry },
    '',
    url,
  );
  current = entry;
  saved.entries[entry.id] = entry;
  if (entry.area && parseRoute(entry.path).page === entry.area)
    saved.last[`${entry.source}:${entry.area}`] = entry.id;
  persist();
  listeners.forEach((listener) => listener());
}
function fromLocation() {
  if (current) capture();
  const route = parseRoute(window.location.hash);
  const source = sourceInUrl();
  const state = window.history.state?.okmNavigation as Entry | undefined;
  if (state?.id && state.source === source && state.path === route.path) {
    current = saved.entries[state.id] || state;
    if (current.area && route.page === current.area) {
      saved.last[`${source}:${current.area}`] = current.id;
      persist();
    }
    listeners.forEach((listener) => listener());
    return;
  }
  const area: Area =
    route.page === 'network' || route.page === 'books' ? route.page : '';
  commit(
    {
      id: crypto.randomUUID(),
      index: (current?.index ?? -1) + 1,
      source,
      path: route.path,
      area,
      label: defaultLabel(route),
    },
    true,
  );
}
function initialize() {
  if (current) return;
  fromLocation();
  window.history.scrollRestoration = 'manual';
  window.addEventListener('popstate', fromLocation);
  window.addEventListener('hashchange', () => {
    if (
      current.path !== parseRoute(window.location.hash).path ||
      current.source !== sourceInUrl()
    )
      fromLocation();
  });
  window.addEventListener('pagehide', capture);
  // Save before browser back/forward, including when no application link is clicked.
  let timer = 0;
  window.addEventListener(
    'scroll',
    () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(capture, 100);
    },
    true,
  );
}
export function navigate(
  path: string,
  options: {
    replace?: boolean;
    source?: string;
    overlay?: boolean;
    resume?: boolean;
  } = {},
) {
  initialize();
  const route = parseRoute(path);
  if (route.error) return;
  capture();
  const source = options.source ?? current.source;
  if (route.path === current.path && source === current.source) return;
  const replacing = Boolean(options.replace);
  const previousRoute = parseRoute(current.path);
  const area: Area =
    route.page === 'network' || route.page === 'books'
      ? route.page
      : source === current.source
        ? current.area
        : '';
  const entry: Entry = {
    id: replacing ? current.id : crypto.randomUUID(),
    index: replacing ? current.index : current.index + 1,
    source,
    path: route.path,
    area,
    label:
      replacing ||
      (previousRoute.page === route.page && previousRoute.id === route.id)
        ? current.label
        : defaultLabel(route),
    parent:
      source === current.source
        ? replacing
          ? current.parent
          : current.id
        : undefined,
    background: options.overlay
      ? current.id
      : replacing
        ? current.background
        : undefined,
  };
  if (
    !replacing &&
    source === current.source &&
    previousRoute.page === route.page &&
    previousRoute.id === route.id
  ) {
    saved.snapshots[entry.id] = structuredClone(snapshot(current.id));
  }
  if (options.resume && area) {
    const previous = getEntry(saved.last[`${source}:${area}`]);
    if (previous && previous.path === route.path)
      saved.snapshots[entry.id] = structuredClone(snapshot(previous.id));
  }
  commit(entry, replacing);
}
export function updateEntryLabel(label: string, id = current.id) {
  const entry = saved.entries[id];
  if (entry) entry.label = label;
}
export function getEntry(id?: string) {
  return id ? saved.entries[id] : undefined;
}
export function getCurrentEntry() {
  initialize();
  return current;
}
export function getEntryValue<T>(key: string, fallback: T, id = current.id): T {
  return (snapshot(id).values[key] as T | undefined) ?? fallback;
}
export function setEntryValue(key: string, value: unknown, id = current.id) {
  snapshot(id).values[key] = value;
  window.clearTimeout(persistenceTimer);
  persistenceTimer = window.setTimeout(persist, 200);
}
export function useEntryState<T>(
  key: string,
  fallback: T,
): [T, (next: T | ((old: T) => T)) => void] {
  const { entry } = useNavigation();
  const [local, setLocal] = useState(() => ({
    id: entry.id,
    value: getEntryValue(key, fallback, entry.id),
  }));
  const value =
    local.id === entry.id
      ? local.value
      : getEntryValue(key, fallback, entry.id);
  return [
    value,
    (next) => {
      const resolved = next instanceof Function ? next(value) : next;
      setEntryValue(key, resolved, entry.id);
      setLocal({ id: entry.id, value: resolved });
    },
  ];
}
export function returnToOrigin(fallback: string) {
  const parent = getEntry(current.parent);
  capture();
  if (
    parent &&
    parent.source === current.source &&
    parent.index < current.index
  )
    window.history.go(parent.index - current.index);
  else navigate(fallback, { replace: true });
}
export function areaPath(area: Exclude<Area, ''>) {
  return getEntry(saved.last[`${current.source}:${area}`])?.path || `/${area}`;
}
export function useRestore(ready: boolean) {
  const { entry } = useNavigation();
  const active = current.id === entry.id;
  useEffect(() => {
    if (!ready || !active) return;
    let interrupted = false;
    const stop = () => {
      interrupted = true;
    };
    window.addEventListener('wheel', stop, { once: true, passive: true });
    window.addEventListener('touchstart', stop, { once: true, passive: true });
    const frame = requestAnimationFrame(() => {
      if (interrupted) return;
      const state = snapshot(entry.id);
      document
        .querySelectorAll<HTMLElement>('[data-scroll-key]')
        .forEach((element) => {
          element.scrollTop = state.scroll[element.dataset.scrollKey!] || 0;
        });
      document
        .querySelectorAll<HTMLDetailsElement>('details[data-state-key]')
        .forEach((element) => {
          if (state.captured)
            element.open = state.details.includes(element.dataset.stateKey!);
        });
      window.scrollTo(0, state.y);
      const focus = [
        ...document.querySelectorAll<HTMLElement>('a,button,input,select'),
      ].find((element) =>
        [
          element.getAttribute('data-focus-key'),
          element.getAttribute('href'),
          element.getAttribute('aria-label'),
        ].includes(state.focus || '__none__'),
      );
      (
        focus || document.querySelector<HTMLElement>('main h1, main[tabindex]')
      )?.focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
    };
  }, [entry.id, ready, active]);
}
const Context = createContext<{ entry: Entry; route: Route } | null>(null);
export function NavigationProvider({ children }: { children: ReactNode }) {
  initialize();
  const entry = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => current,
  );
  return (
    <Context.Provider value={{ entry, route: parseRoute(entry.path) }}>
      {children}
    </Context.Provider>
  );
}
export function NavigationFrame({
  entry,
  children,
}: {
  entry: Entry;
  children: ReactNode;
}) {
  return (
    <Context.Provider value={{ entry, route: parseRoute(entry.path) }}>
      {children}
    </Context.Provider>
  );
}
export function useNavigation() {
  const value = useContext(Context);
  if (!value) throw new Error('NavigationProvider is required');
  return value;
}
export function NavLink({
  to,
  replace,
  overlay,
  resume,
  onClick,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  to: string;
  replace?: boolean;
  overlay?: boolean;
  resume?: boolean;
}) {
  function click(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      props.target === '_blank'
    )
      return;
    event.preventDefault();
    navigate(to, { replace, overlay, resume });
  }
  return <a {...props} href={`#${to}`} onClick={click} />;
}
export function BackLink({ fallback = '/network' }: { fallback?: string }) {
  const { entry } = useNavigation();
  const parent = getEntry(entry.parent);
  const label =
    parent?.source === entry.source
      ? parent.label
      : defaultLabel(parseRoute(fallback));
  return (
    <button className="learning-back" onClick={() => returnToOrigin(fallback)}>
      ← 返回{label}
    </button>
  );
}
