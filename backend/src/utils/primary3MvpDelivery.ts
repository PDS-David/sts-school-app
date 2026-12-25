export type Primary3TopicIdentity = {
  school_code?: unknown;
  class_name?: unknown;
  subject_name?: unknown;
  term_label?: unknown;
  source_file?: unknown;
  title?: unknown;
};

/**
 * The P3 Computer Studies Third-Term parser emitted a title but no teachable
 * body for this exact source row (only "WEEK 9&10"). Keep the source row in
 * the audit database, but do not offer a title-only lesson to learners.
 */
export function isPrimary3UnsubstantiatedTopic(topic: Primary3TopicIdentity): boolean {
  if (topic.school_code !== 'primary' ||
      topic.class_name !== 'Primary 3' ||
      topic.subject_name !== 'Computer Studies' ||
      topic.term_label !== '3rd Term' ||
      topic.source_file !== 'THIRD TERM PRY 3 COMPUTER PRY   3.doc') return false;
  return String(topic.title ?? '').replace(/\\s+/g, ' ').trim().toLowerCase() === 'floppy disk/diskette';
}

/** Ground the short P3 Basic Technology revision marker in real P3 sibling topics. */
export function isPrimary3SiblingGroundedTopic(topic: Primary3TopicIdentity): boolean {
  if (topic.school_code !== 'primary' ||
      topic.class_name !== 'Primary 3' ||
      topic.subject_name !== 'Basic Technology' ||
      topic.term_label !== '3rd Term' ||
      topic.source_file !== 'PRY 3 BASIC TECH 3RDTERM.doc') return false;
  return String(topic.title ?? '').replace(/\\s+/g, ' ').trim().toLowerCase() === 'revision';
}
