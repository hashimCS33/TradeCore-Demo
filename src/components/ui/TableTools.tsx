import { useState } from 'react';
import { Search, SearchX } from 'lucide-react';
import { normalizeNumericInput } from '@/lib/digits';
import { t } from '@/lib/i18n';

type Filter = { id: string; label: string };
interface TableToolsProps {
  title: string;
  placeholder: string;
  count: number;
  query: string;
  onQuery: (value: string) => void;
  filter: string;
  onFilter: (value: string) => void;
  options?: Filter[];
}

function fold(value: string) {
  return normalizeNumericInput(value).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/[ـً-ْ]/g, '');
}

/** Filters only the rows supplied by this view. Server pagination remains authoritative. */
export function useRowSearch() {
  const [query, onQuery] = useState('');
  const [filter, onFilter] = useState('');
  const terms = fold(query).split(/\s+/);
  return {
    filter,
    matches: (...fields: (string | undefined)[]) => {
      const row = fold(fields.join(' '));
      return terms.every(term => row.includes(term));
    },
    controls: { query, onQuery, filter, onFilter },
  };
}

export function TableTools({ title, count, placeholder, options, query, onQuery, filter, onFilter }: TableToolsProps) {
  return (
    <div className="table-tools">
      <h2>{title} <bdi aria-live="polite">{count}</bdi></h2>
      <div className="filter-controls print-hide">
        {options && (
          <select aria-label={t('تصفية ') + title} value={filter} onChange={e => onFilter(e.target.value)}>
            <option value="">{t('الكل')}</option>
            {options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        )}
        <label className="grid-search">
          <Search size={16}/>
          <input type="search" aria-label={t('بحث في ') + title} value={query} placeholder={placeholder}
            onChange={e => onQuery(e.target.value)} />
        </label>
      </div>
    </div>
  );
}

export function EmptyRows({ columns, filtered }: { columns: number; filtered: boolean }) {
  return (
    <tr><td colSpan={columns}>
      <div className="no-records" role="status"><SearchX size={24}/>{filtered ? t('لا توجد نتائج مطابقة. جرّب تغيير البحث أو التصفية.') : t('لا توجد سجلات لعرضها بعد.')}</div>
    </td></tr>
  );
}
