/** 페이지와 로그 보기 선택. */
export const Tabs = <T extends string | number>({
  items,
  value,
  onChange,
  render = String,
}: {
  items: readonly T[];
  value: T;
  onChange: (v: T) => void;
  render?: (v: T) => string;
}) => {
  return (
    <div role="tablist" className="inline-flex flex-wrap gap-1">
      {items.map((item) => {
        const on = item === value;
        return (
          <button
            key={item}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(item)}
            className={`rounded px-3.5 py-2 text-sm font-medium transition-colors ${
              on ? 'bg-ok/10 text-ok' : 'text-ink-faint hover:bg-sunken hover:text-ink'
            }`}
          >
            {render(item)}
          </button>
        );
      })}
    </div>
  );
};
