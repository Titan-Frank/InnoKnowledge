import type { ApiUnit, LearningBook } from '@okm/types';
import type { ReactNode } from 'react';
import { MarkdownView } from '@/components/MarkdownView';
import {
  NavLink,
  navigate,
  useNavigation,
} from '../navigation/NavigationProvider';
import { patchRoute, routePath } from '../navigation/routes';
import { SourceList } from './SourceList';
import { SimilarKnowledge } from './SimilarKnowledge';
import { State, TextBlock } from './shared';

type Resource = {
  data?: ApiUnit;
  loading: boolean;
  error?: string;
  retry: () => void;
};
export function KnowledgePreview({
  resource,
  books,
  name,
  definition,
  id,
  book,
  section,
  relations,
}: {
  resource: Resource;
  books: LearningBook[];
  name: string;
  definition?: string;
  id: string;
  book?: string;
  section?: string;
  relations?: ReactNode;
}) {
  const { route, entry } = useNavigation();
  const tab = route.query.get('tab') || 'understand';
  const unit = resource.data;
  return (
    <>
      <h2>{name}</h2>
      <div className="atlas-tabs" role="group" aria-label="知识内容">
        {[
          ['understand', '理解'],
          ['relations', '关系'],
          ['sources', '出处'],
        ].map(([key, label]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() =>
              navigate(patchRoute(route, { tab: key }), { replace: true })
            }
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'understand' && (
        <>
          <div className="atlas-brief">
            <MarkdownView
              content={
                definition || unit?.node.definition || '该知识暂缺简述。'
              }
            />
          </div>
          <State {...resource}>
            {unit && (
              <>
                {!!unit.node.properties?.semantic_core?.core_claims?.length && (
                  <details data-state-key={`core:${id}`}>
                    <summary>核心理解</summary>
                    <TextBlock
                      title="核心内容"
                      values={unit.node.properties.semantic_core.core_claims}
                    />
                  </details>
                )}
                {!!unit.node.properties?.semantic_core?.conditions?.length && (
                  <details data-state-key={`conditions:${id}`}>
                    <summary>适用条件</summary>
                    <TextBlock
                      title="适用条件"
                      values={unit.node.properties.semantic_core.conditions}
                    />
                  </details>
                )}
              </>
            )}
          </State>
          <NavLink
            className="atlas-read"
            to={routePath('knowledge', id, { book, section })}
          >
            完整阅读 →
          </NavLink>
        </>
      )}
      {tab === 'relations' &&
        (relations || (
          <p>
            <NavLink
              className="learning-link"
              to={routePath('network', id, { book, section, tab: 'relations' })}
            >
              在图谱中查看关系 →
            </NavLink>
          </p>
        ))}
      {tab === 'sources' && (
        <State {...resource}>
          {unit && <SourceList unit={unit} books={books} />}
        </State>
      )}
      {tab === 'relations' && (
        <SimilarKnowledge source={entry.source} id={id} />
      )}
    </>
  );
}
