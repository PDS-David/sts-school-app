import * as XLSX from 'xlsx';

export type StudentClassListEntry = {
  fullName: string; className: string; schoolCode: 'primary' | 'secondary';
  sourceClass: string; rowNumber: number; studentIdentifier?: string;
  ambiguousDuplicateName?: boolean;
};

const CLASS_MAP: Record<string, { className: string; schoolCode: 'primary' | 'secondary' }> = {
  'Grade 1': { className: 'Primary 1', schoolCode: 'primary' },
  'Grade 2': { className: 'Primary 2', schoolCode: 'primary' },
  'Grade 3': { className: 'Primary 3', schoolCode: 'primary' },
  'Grade 4': { className: 'Primary 4', schoolCode: 'primary' },
  'Grade 5': { className: 'Primary 5', schoolCode: 'primary' },
  JSS1: { className: 'JSS 1', schoolCode: 'secondary' },
  JSS2: { className: 'JSS 2', schoolCode: 'secondary' },
  JSS3: { className: 'JSS 3', schoolCode: 'secondary' },
  SS1: { className: 'SS 1', schoolCode: 'secondary' },
  SS2: { className: 'SS 2', schoolCode: 'secondary' },
};
const IDENTIFIER_HEADERS = ['Admission Number', 'Admission No', 'Student ID', 'Student Identifier'];

export function normalizeRosterName(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
}
function normalizeStudentIdentifier(value: string): string {
  return value.normalize('NFKC').trim().toLocaleUpperCase('en');
}

/** Variable-size workbook parser; ambiguous names are retained for explicit review. */
export function parseStudentClassListWorkbook(buffer: Buffer): StudentClassListEntry[] {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: false });
  const studentsSheet = workbook.Sheets.Students;
  const summarySheet = workbook.Sheets.Summary;
  if (!studentsSheet || !summarySheet) throw new Error('Workbook must contain Students and Summary worksheets.');
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(studentsSheet, { header: 1, defval: '', raw: false });
  const header = (rawRows[0] ?? []).map(value => String(value).trim());
  for (const required of ['S/N', 'Student Name', 'Class', 'Section']) {
    if (!header.includes(required)) throw new Error('Students worksheet is missing column: ' + required);
  }
  const identifierHeader = IDENTIFIER_HEADERS.find(candidate => header.includes(candidate));
  const col = (name: string) => header.indexOf(name);
  const entries: StudentClassListEntry[] = [];
  const seenIdentifiers = new Set<string>();
  const counts = new Map<string, number>();
  rawRows.slice(1).forEach((row, index) => {
    if (!row.some(value => String(value ?? '').trim())) return;
    const rowNumber = index + 2;
    const serial = Number(row[col('S/N')]);
    const fullName = String(row[col('Student Name')] ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');
    const sourceClass = String(row[col('Class')] ?? '').trim();
    const section = String(row[col('Section')] ?? '').trim();
    const studentIdentifier = identifierHeader ? String(row[col(identifierHeader)] ?? '').normalize('NFKC').trim() || undefined : undefined;
    const mapping = CLASS_MAP[sourceClass];
    if (!Number.isInteger(serial) || serial !== entries.length + 1) throw new Error('Row ' + rowNumber + ': S/N must be sequential starting at 1.');
    if (fullName.length < 2 || fullName.length > 180) throw new Error('Row ' + rowNumber + ': invalid Student Name.');
    if (!mapping) throw new Error('Row ' + rowNumber + ': unsupported class "' + sourceClass + '".');
    const expectedSection = mapping.schoolCode === 'primary' ? 'Primary' : 'Secondary';
    if (section !== expectedSection) throw new Error('Row ' + rowNumber + ': Section does not match class "' + sourceClass + '".');
    if (studentIdentifier) {
      const key = mapping.schoolCode + '|' + normalizeStudentIdentifier(studentIdentifier);
      if (seenIdentifiers.has(key)) throw new Error('Row ' + rowNumber + ': duplicate student identifier "' + studentIdentifier + '" in the same school.');
      seenIdentifiers.add(key);
    }
    counts.set(sourceClass, (counts.get(sourceClass) ?? 0) + 1);
    entries.push({ fullName, className: mapping.className, schoolCode: mapping.schoolCode, sourceClass, rowNumber, studentIdentifier });
  });
  if (!entries.length) throw new Error('Students worksheet contains no student rows.');
  const nameGroups = new Map<string, StudentClassListEntry[]>();
  for (const entry of entries) {
    const key = entry.schoolCode + '|' + normalizeRosterName(entry.fullName);
    const group = nameGroups.get(key) ?? [];
    group.push(entry); nameGroups.set(key, group);
  }
  for (const group of nameGroups.values()) {
    if (group.length > 1 && group.some(entry => !entry.studentIdentifier)) {
      for (const entry of group) entry.ambiguousDuplicateName = true;
    }
  }
  const summaryRows = XLSX.utils.sheet_to_json<unknown[]>(summarySheet, { header: 1, defval: '', raw: false });
  const summaryHeader = (summaryRows[0] ?? []).map(value => String(value).trim());
  const classCol = summaryHeader.indexOf('Class');
  const countCol = summaryHeader.indexOf('Number of Students');
  if (classCol < 0 || countCol < 0) throw new Error('Summary worksheet is missing Class or Number of Students.');
  const summaryCounts = new Map<string, number>();
  for (const row of summaryRows.slice(1)) {
    const className = String(row[classCol] ?? '').trim();
    if (!className || /\btotal\b/i.test(className) || /^all\s+students?$/i.test(className) || /^notes?\s*:/i.test(className)) continue;
    if (summaryCounts.has(className)) throw new Error('Summary contains a duplicate class row for ' + className + '.');
    const count = Number(row[countCol]);
    if (!Number.isInteger(count) || count < 0) throw new Error('Summary contains an invalid count for ' + className + '.');
    summaryCounts.set(className, count);
  }
  for (const [sourceClass, actual] of counts) {
    if (summaryCounts.get(sourceClass) !== actual) throw new Error('Summary mismatch for ' + sourceClass + ': expected ' + actual + ' from Students worksheet.');
  }
  for (const className of summaryCounts.keys()) if (!counts.has(className)) throw new Error('Summary contains a class with no student rows: ' + className + '.');
  return entries;
}
