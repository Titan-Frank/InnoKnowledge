import type { ReactNode } from 'react';
import type { ApiUnit, OutlineData, OutlineItem } from '@okm/types';
import { MarkdownView } from '@/components/MarkdownView';
export function State({
  loading,
  error,
  retry,
  children,
}: {
  loading: boolean;
  error?: string;
  retry: () => void;
  children: ReactNode;
}) {
  if (loading) return <div className="learning-state">正在加载…</div>;
  if (error)
    return (
      <div className="learning-state" role="alert">
        <p>无法读取内容：{error}</p>
        <button className="learning-link" onClick={retry}>
          重试
        </button>
      </div>
    );
  return <>{children}</>;
}
export function recent(source: string): { id: string; name: string }[] {
  try {
    return JSON.parse(localStorage.getItem(`okm-recent:${source}`) || '[]');
  } catch {
    return [];
  }
}
export function saveRecent(source: string, id: string, name: string) {
  try {
    localStorage.setItem(
      `okm-recent:${source}`,
      JSON.stringify(
        [{ id, name }, ...recent(source).filter((x) => x.id !== id)].slice(
          0,
          20,
        ),
      ),
    );
  } catch {
    /* storage unavailable */
  }
}
export function bookTitle(title: string) {
  const clean = title.replaceAll('_', ' ').replace(/\s+/g, ' ').trim();
  return !clean || /^[-\s]+$/.test(clean) ? '未命名教材' : clean;
}
export function TextBlock({
  title,
  values,
  warning = false,
}: {
  title: string;
  values?: string[];
  warning?: boolean;
}) {
  if (!values?.length) return null;
  return (
    <section className={`reading-block ${warning ? 'warning' : ''}`}>
      <h2>{title}</h2>
      <ul>
        {values.map((s, i) => (
          <li key={i}>
            <MarkdownView content={s} />
          </li>
        ))}
      </ul>
    </section>
  );
}
export function Teaching({ unit }: { unit: ApiUnit }) {
  const profiles = unit.domain_profiles.flatMap((p) => {
    const stages = p.properties?.pedagogical_profiles_by_stage || {};
    return Object.entries(stages).map(([stage, item]) => ({ stage, item }));
  });
  if (!profiles.length) return null;
  const stageNames: Record<string, string> = {
    primary: '小学',
    'junior-secondary': '初中',
    'senior-secondary': '高中',
    higher: '高等教育',
  };
  return (
    <details className="teaching" data-state-key="teaching">
      <summary>
        教学参考 <span>展开已有教学资料</span>
      </summary>
      {profiles.map(({ stage, item }, i) => (
        <div key={i}>
          <h3>
            {stageNames[stage] || stage}{' '}
            {item.generation?.review_status === 'approved'
              ? '· 已审核'
              : item.generation?.generated_from === 'model_generation'
                ? '· 待审核'
                : ''}
          </h3>
          <TextBlock title="教学目标" values={item.learning_objectives} />
          <TextBlock title="诊断问题" values={item.diagnostic_questions} />
          <TextBlock title="常见错误" values={item.common_errors} />
          <TextBlock title="教学建议" values={item.remediation_suggestions} />
        </div>
      ))}
    </details>
  );
}
export function flattenOutline(outline: OutlineData): OutlineItem[] {
  const roots = Array.isArray(outline.items)
    ? outline.items
    : outline.structure || [];
  const all: OutlineItem[] = [];
  const visit = (items: OutlineItem[], parent?: string) =>
    items.forEach((item) => {
      all.push({ ...item, parent_id: item.parent_id || parent });
      if (item.children) visit(item.children, item.id);
    });
  visit(roots);
  return all;
}
