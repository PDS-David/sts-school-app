export type Primary5TopicIdentity = {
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
 * These two exact P5 PHE Third-Term rows contain only their week/topic
 * headings, not teachable source material. Retain them in the audit DB,
 * but do not expose title-only lessons to students or parents.
 */
export function isPrimary5UnsubstantiatedTopic(topic: Primary5TopicIdentity): boolean {
  const id = Number(topic.id);
  if (![204, 205].includes(id) ||
      topic.school_code !== 'primary' ||
      topic.class_name !== 'Primary 5' ||
      topic.subject_name !== 'Physical & Health Education' ||
      topic.term_label !== '3rd Term' ||
      topic.source_file !== 'Pry 5 PHE 3rd term enote.docx') return false;
  const reference = String(topic.source_reference ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  const title = String(topic.title ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (id === 204) return reference === 'week 10: ways of taking drugs' && title.includes('ways of taking drugs');
  return reference === 'week 11: alcohol and tobacco' && title.includes('alcohol and tobacco');
}
