/**
 * Canonical secondary-subject names required by the legacy JSS 2 archive.
 *
 * These names are scoped to the legacy term-by-term school source. They do
 * not collapse revised NERDC subjects such as Intermediate Science, Digital
 * Technologies, Social and Citizenship Studies, or English Studies into
 * similarly named legacy subjects.
 */
export const JSS2_SECONDARY_SUBJECTS = [
  'Agricultural Science',
  'Basic Science',
  'Basic Technology',
  'Business Studies',
  'Civic Education',
  'Computer Studies',
  'Cultural & Creative Arts',
  'English Language',
  'French',
  'Home Economics',
  'Mathematics',
  'Physical & Health Education',
  'Social Studies',
  'Yoruba',
] as const;

const normalizeSubject = (value: string) => value
  .normalize('NFKC')
  .toLocaleLowerCase('en')
  .replace(/&/g, ' and ')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim()
  .replace(/\s+/g, ' ');

/** Add the exact JSS 2 legacy names without creating alias duplicates. */
export function extendSecondarySubjectCatalogue(existing: string[]): string[] {
  const result = [...existing];
  const seen = new Set(existing.map(normalizeSubject));
  for (const subject of JSS2_SECONDARY_SUBJECTS) {
    const key = normalizeSubject(subject);
    if (!seen.has(key)) {
      result.push(subject);
      seen.add(key);
    }
  }
  return result;
}

/** Exact JSS 2 legacy aliases only; revised NERDC labels remain distinct. */
export function resolveJss2LegacySubjectAlias(value: string): string | null {
  const key = normalizeSubject(value);
  const aliases: Record<string, string> = {
    'agricultural science': 'Agricultural Science',
    'basic science': 'Basic Science',
    'basic technology': 'Basic Technology',
    'business studies': 'Business Studies',
    'civic education': 'Civic Education',
    'computer studies': 'Computer Studies',
    'ict': 'Computer Studies',
    'cultural and creative arts': 'Cultural & Creative Arts',
    'cca': 'Cultural & Creative Arts',
    'fine art': 'Cultural & Creative Arts',
    'english language': 'English Language',
    'french': 'French',
    'home economics': 'Home Economics',
    'mathematics': 'Mathematics',
    'physical and health education': 'Physical & Health Education',
    'phe': 'Physical & Health Education',
    'social studies': 'Social Studies',
    'yoruba': 'Yoruba',
  };
  return aliases[key] ?? null;
}
