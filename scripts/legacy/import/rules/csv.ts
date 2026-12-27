import type { CsvLine } from '../../../../src/types/legacy-import.types.js';

// Reads one CSV line strictly (RFC 4180). Returns its values, or why it can't
// be read. No value in the export holds a line break, so a line is a row.
export function parseCsvLine(text: string): string[] | { error: string } {
  const values: string[] = [];
  let at = 0;
  for (;;) {
    if (text[at] === '"') {
      let value = '';
      at++;
      for (;;) {
        if (at >= text.length) {
          return { error: 'A quoted value is never closed.' };
        }
        if (text[at] === '"') {
          if (text[at + 1] === '"') {
            value += '"';
            at += 2;
            continue;
          }
          at++;
          break;
        }
        value += text[at++];
      }
      values.push(value);
      if (at === text.length) {
        return values;
      }
      if (text[at] !== ',') {
        return { error: 'A quote inside a quoted value is not doubled.' };
      }
      at++;
    } else {
      const end = text.indexOf(',', at);
      const value = end === -1 ? text.slice(at) : text.slice(at, end);
      if (value.includes('"')) {
        return { error: 'A value that is not quoted holds a quote.' };
      }
      values.push(value);
      if (end === -1) {
        return values;
      }
      at = end + 1;
    }
  }
}

// Reads a whole file. Line 1 is the header. A line that can't be read, or has
// the wrong number of values, is kept as text with the reason, and reading
// carries on with the next line.
export function readCsv(text: string): { header: string[]; lines: CsvLine[] } {
  const [first = '', ...rest] = text.replace(/^\uFEFF/, '').split('\n');
  const header = parseCsvLine(first.replace(/\r$/, ''));
  if (!Array.isArray(header) || header.every((name) => name === '')) {
    throw new Error('The file has no header row it can read.');
  }
  const lines: CsvLine[] = [];
  rest.forEach((raw, index) => {
    const line = index + 2;
    const lineText = raw.replace(/\r$/, '');
    if (lineText === '') {
      return;
    }
    const values = parseCsvLine(lineText);
    if (!Array.isArray(values)) {
      lines.push({ line, text: lineText, error: values.error });
    } else if (values.length !== header.length) {
      lines.push({
        line,
        text: lineText,
        error: `The line has ${values.length} values, but the header has ${header.length}.`,
      });
    } else {
      lines.push({ line, values: Object.fromEntries(header.map((name, i) => [name, values[i]])) });
    }
  });
  return { header, lines };
}
