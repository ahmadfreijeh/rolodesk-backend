import type { LegacyLineDamage } from '../../../../src/types/legacy.types.js';

// Quotes a value only when it needs it (RFC 4180).
function cell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

// Writes one row the wrong way. The columns it is used on hold no quotes.
function damagedLine(values: string[], at: number, { kind }: LegacyLineDamage): string {
  const cells = values.map(cell);
  switch (kind) {
    case 'no_id':
      cells[at] = '';
      break;
    case 'unclosed_quote':
      cells[at] = `"${values[at]}`;
      break;
    case 'unescaped_quote':
      // Quotes the last word: ... in Latin "America".
      cells[at] = `"${values[at].replace(/(\p{L}+)\.$/u, '"$1".')}"`;
      break;
  }
  return cells.join(',');
}

// Turns rows into CSV text with a header row. The columns are passed in, so an
// empty file still gets its header. The first column is the row's ID, which
// finds the damage to do to its line, if any.
export function toCsv<Row extends object>(
  columns: readonly (keyof Row & string)[],
  rows: Row[],
  damages: Map<string, LegacyLineDamage>,
): string {
  const lines = rows.map((row) => {
    const values = columns.map((column) => String(row[column]));
    const damage = damages.get(values[0]);
    return damage
      ? damagedLine(values, (columns as readonly string[]).indexOf(damage.column), damage)
      : values.map(cell).join(',');
  });
  return [columns.join(','), ...lines].join('\n') + '\n';
}
