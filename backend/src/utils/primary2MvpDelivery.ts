export type Primary2TopicIdentity = {
  school_code?: unknown;
  class_name?: unknown;
  subject_name?: unknown;
  term_label?: unknown;
  source_file?: unknown;
  title?: unknown;
};

/**
 * The retained P2-named Social Studies file is byte-identical to the P6
 * source and contains four P6-labelled rows. Keep those rows in the audit
 * record, but never offer them as P2 lessons, assessments or progress.
 */
export function isPrimary2MislabelledP6Topic(topic: Primary2TopicIdentity): boolean {
  if (topic.school_code !== 'primary' ||
      topic.class_name !== 'Primary 2' ||
      topic.subject_name !== 'Social Studies' ||
      topic.term_label !== '3rd Term' ||
      topic.source_file !== 'SOS PRIMARY 2 THIRD TERM.docx') return false;

  const title = String(topic.title ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  return /^primary\s*6\b/.test(title) ||
    title === 'lagos state universal basic education.';
}

/** A bare "Revision" row is a placeholder, not the teaching content itself. */
export function isPrimary2SiblingGroundedTopic(topic: Primary2TopicIdentity): boolean {
  if (topic.school_code !== 'primary' || topic.class_name !== 'Primary 2') return false;
  const title = String(topic.title ?? '').replace(/\\s+/g, ' ').trim().toLowerCase();
  return title === 'revision' ||
    (topic.subject_name === 'Physical & Health Education' && /^:?\\s*practical$/.test(title));
}
