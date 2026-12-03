import { useEffect, useState } from 'react';

type ResourceState<T> = { key: string; group?: string; data?: T; error?: string; loading: boolean };

export function useResource<T>(key: string, loader: (signal: AbortSignal) => Promise<T>, retainGroup?: string) {
  const [state, setState] = useState<ResourceState<T>>({ key, group: retainGroup, loading: Boolean(key) });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    if (!key) { setState({ key, group: retainGroup, loading: false }); return () => controller.abort(); }
    setState(old => ({ key, group: retainGroup, loading: true, ...(retainGroup && old.group === retainGroup && old.data !== undefined ? { data: old.data } : {}) }));
    loader(controller.signal).then(data => { if (!controller.signal.aborted) setState({ key, group: retainGroup, data, loading: false }); }, e => { if (!controller.signal.aborted) setState(old => ({ key, group: retainGroup, error: e instanceof Error ? e.message : '读取失败', loading: false, ...(retainGroup && old.group === retainGroup && old.data !== undefined ? { data: old.data } : {}) })); });
    return () => controller.abort();
  }, [key, attempt]);
  const visible = state.key === key ? state : { key, loading: Boolean(key), ...(retainGroup && state.group === retainGroup && state.data !== undefined ? { data: state.data } : {}) };
  return { ...visible, retry: () => setAttempt(n => n + 1) };
}
