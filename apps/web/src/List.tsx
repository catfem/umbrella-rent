import { Fragment, type ReactNode } from 'react';

export interface Column<T> {
  head: string;
  cell: (row: T) => ReactNode;
  /** The first line of the card on a phone. The other cells follow under it. */
  main?: boolean;
  num?: boolean;
  /** Amounts line up on the right; names and numbers that identify things stay on the left */
  sum?: boolean;
  /** Said before the value on a phone, where the column has no heading above it */
  tell?: boolean;
}

/** A table where there is room for one, and a stack of cards where there isn't. */
export function List<T extends { id: string }>({ rows, cols, acts, detail, late, empty }: {
  rows: T[] | undefined;
  cols: Column<T>[];
  acts?: (row: T) => ReactNode;
  /** Opens under the row */
  detail?: (row: T) => ReactNode;
  late?: (row: T) => boolean;
  empty: string;
}) {
  if (!rows) return null;
  if (rows.length === 0) return <p className="empty">{empty}</p>;
  return (
    <table className="list">
      <thead><tr>{cols.map((c) => <th key={c.head} className={c.sum ? 'r' : undefined}>{c.head}</th>)}{acts && <th aria-label="…" />}</tr></thead>
      <tbody>{rows.map((r) => {
        const more = detail?.(r);
        return (
          <Fragment key={r.id}>
            <tr className={[late?.(r) && 'late', more && 'open'].filter(Boolean).join(' ') || undefined}>
              {cols.map((c) => {
                const v = c.cell(r);
                const none = v === null || v === undefined || v === '' || v === false;
                return <td key={c.head} className={[c.main && 'main', c.num && 'num', c.sum && 'r num', none && 'none'].filter(Boolean).join(' ') || undefined} data-tell={c.tell ? c.head : undefined}>{v}</td>;
              })}
              {acts && <td className="acts"><div>{acts(r)}</div></td>}
            </tr>
            {more && <tr className="detail"><td colSpan={cols.length + (acts ? 1 : 0)}>{more}</td></tr>}
          </Fragment>
        );
      })}</tbody>
    </table>
  );
}
