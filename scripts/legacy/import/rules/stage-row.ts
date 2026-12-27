import type {
  CsvLine,
  ImportFile,
  ImportIssue,
  StagedRowInput,
} from '../../../../src/types/legacy-import.types.js';

function failure(
  column: string | null,
  raw: string | null,
  issue: string,
  rule: string,
): ImportIssue {
  return {
    column,
    raw,
    issue,
    cleaned: null,
    applied_rule: rule,
    certain: false,
    applied: false,
  };
}

// The ID of a line that couldn't be read, if its first value is plain text.
// Kept so the row can still be found by its old CRM ID.
function idOfBrokenLine(text: string): string | null {
  const first = text.slice(0, text.indexOf(',') === -1 ? text.length : text.indexOf(','));
  return first.trim() === '' || first.includes('"') ? null : first.trim();
}

// Turns a CSV line into a row to stage. A row is failed if it can't be used at
// all: the line can't be read, it has no old CRM ID, or it is an expert with no
// email (PRD 06). Every other row is staged.
export function stageRow(importFile: ImportFile, csvLine: CsvLine): StagedRowInput {
  const { entity, file, idColumn } = importFile;
  if ('error' in csvLine) {
    return {
      entity,
      file,
      line: csvLine.line,
      legacyId: idOfBrokenLine(csvLine.text),
      raw: csvLine.text,
      status: 'failed',
      issues: [failure(null, csvLine.text, csvLine.error, 'stage_unreadable_line')],
    };
  }

  const { line, values } = csvLine;
  const legacyId = values[idColumn]?.trim() || null;
  const issues = unusable(importFile, values);
  return {
    entity,
    file,
    line,
    legacyId,
    raw: values,
    status: issues.length > 0 ? 'failed' : 'staged',
    issues,
  };
}

// Why a record can't be used at all: it has no old CRM ID, or it is an expert
// with no email (PRD 06). Empty if it can be used.
export function unusable(
  { entity, idColumn }: ImportFile,
  values: Record<string, string>,
): ImportIssue[] {
  const issues: ImportIssue[] = [];
  if (!values[idColumn]?.trim()) {
    issues.push(
      failure(idColumn, values[idColumn] ?? null, 'The row has no old CRM ID.', 'stage_no_id'),
    );
  }
  if (entity === 'expert' && !values.email?.trim()) {
    issues.push(
      failure(
        'email',
        values.email ?? null,
        'The expert has no email, so nobody can reach them to check their data.',
        'stage_expert_no_email',
      ),
    );
  }
  return issues;
}
