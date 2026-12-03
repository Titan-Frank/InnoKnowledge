import { useState } from 'react';
import * as data from '../data';
import { useResource } from '../useResource';
import { NavLink } from '../navigation/NavigationProvider';
import { routePath } from '../navigation/routes';
import { State } from './shared';

function SimilarItem({ source, id }: { source: string; id: string }) {
  const unit = useResource(`${source}:${id}`, (signal) =>
    data.unit(source, id, signal),
  );
  return (
    <NavLink to={routePath('network', id)}>
      {unit.data?.node.name || (unit.loading ? '正在读取…' : '查看相关知识')}
    </NavLink>
  );
}
export function SimilarKnowledge({
  source,
  id,
}: {
  source: string;
  id: string;
}) {
  const [open, setOpen] = useState(false);
  const result = useResource(open ? `${source}:${id}` : '', (signal) =>
    data.semantic(source, id, signal),
  );
  return (
    <section className="reading-block">
      <button
        className="learning-link"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? '收起相似知识' : '查看相似知识'}
      </button>
      {open && (
        <>
          <p className="learning-muted">
            以下知识按语义相似度列出，与已记录关系分开展示。
          </p>
          <State {...result}>
            <div className="learning-chips">
              {result.data?.map((item) => (
                <SimilarItem
                  key={item.node_id}
                  source={source}
                  id={item.node_id}
                />
              ))}
            </div>
            {result.data?.length === 0 && <p>暂无相似知识。</p>}
          </State>
        </>
      )}
    </section>
  );
}
