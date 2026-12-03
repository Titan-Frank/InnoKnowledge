import { Component, type ReactNode } from 'react';

/** Includes lazy chunk failures after a new version replaces the deployed assets. */
export class PageBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="learning-container learning-page" role="alert">
        <h1>页面暂时无法打开</h1>
        <p>页面资源可能已更新，或暂时加载失败。重新加载会保留当前内容地址。</p>
        <button
          className="learning-primary"
          onClick={() => window.location.reload()}
        >
          重新加载当前页面
        </button>
        <a
          className="learning-link"
          href={`${window.location.pathname}${window.location.search}`}
        >
          打开图谱首页
        </a>
      </main>
    );
  }
}
