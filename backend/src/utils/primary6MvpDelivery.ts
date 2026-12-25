export type Primary6TopicIdentity = {
  id?: unknown;
  school_code?: unknown;
  class_name?: unknown;
  subject_name?: unknown;
  term_label?: unknown;
  source_file?: unknown;
  title?: unknown;
  source_reference?: unknown;
};

/**
 * Topic 763 is present in the legacy database but its title "Binary Numbers"
 * cannot be found in any of the 53 registered Primary 6 source documents.
 * The registered P6 Mathematics First-Term file contains a Week 2 slot but
 * does not identify Binary Numbers as its topic. Keep the audit row intact,
 * but block this exact unsupported lesson from student/parent delivery.
 */
export function isPrimary6UnsubstantiatedTopic(topic: Primary6TopicIdentity): boolean {
  return Number(topic.id) === 763 &&
    topic.school_code === 'primary' &&
    topic.class_name === 'Primary 6' &&
    topic.subject_name === 'Mathematics' &&
    topic.term_label === '1st Term' &&
    topic.source_file === 'PRY 6 MATHS IST TERM_1.doc' &&
    String(topic.title ?? '').trim().toLowerCase() === 'binary numbers' &&
    String(topic.source_reference ?? '').replace(/\s+/g, ' ').trim().toLowerCase() === 'week 2';
}
