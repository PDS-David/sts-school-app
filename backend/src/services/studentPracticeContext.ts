import { validateCurriculumLesson, type CurriculumLesson } from './curriculumLessonGenerator.js';

export type CachedCurriculumLesson = {
  class_name: string;
  subject_name: string;
  term_label: string;
  topic_title: string;
  lesson_json: unknown;
  generated_at?: string | Date | null;
};

export type StudentPracticeContextInput = {
  topic: {
    title: string;
    summary?: unknown;
    description?: unknown;
    learning_objectives?: unknown;
    subject_name?: string | null;
  };
  studentClassName: string;
  expectedTerm: string;
  topicCompletedAt?: string | Date | null;
  cachedLesson?: CachedCurriculumLesson | null;
  lessonCacheAvailable: boolean;
};

export type StudentPracticeContext =
  | { ok: true; lessonText: string; objectives: unknown[]; concepts: string[]; cached: boolean }
  | { ok: false; status: 409 | 503; code: string; error: string };

/**
 * Adaptive practice is grounded in the exact validated student-facing lesson
 * when one has been persisted. Raw imported source_reference is intentionally
 * not accepted here: it may contain teacher-only answers and marking guidance.
 * Summary/description remain a compatibility fallback for older authored topics.
 */
export function buildStudentPracticeContext(input: StudentPracticeContextInput): StudentPracticeContext {
  const { topic, studentClassName, expectedTerm, cachedLesson } = input;
  let lesson: CurriculumLesson | null = null;
  const generatedAt = cachedLesson?.generated_at ? new Date(cachedLesson.generated_at).getTime() : NaN;
  const completedAt = input.topicCompletedAt ? new Date(input.topicCompletedAt).getTime() : NaN;
  const cachePredatesCompletion = !Number.isFinite(generatedAt) || !Number.isFinite(completedAt) || generatedAt <= completedAt;
  if (cachedLesson &&
      cachePredatesCompletion &&
      cachedLesson.class_name === studentClassName &&
      cachedLesson.subject_name === (topic.subject_name || 'Subject not recorded') &&
      cachedLesson.term_label === expectedTerm &&
      cachedLesson.topic_title === topic.title &&
      validateCurriculumLesson(cachedLesson.lesson_json)) {
    lesson = cachedLesson.lesson_json;
  }

  const objectives = Array.isArray(topic.learning_objectives) ? topic.learning_objectives : [];
  const objectiveConcepts = objectives
    .map((value: any) => typeof value === 'string' ? value : value?.title ?? value?.description)
    .filter(Boolean);
  const lessonText = lesson
    ? [
        lesson.title,
        lesson.introduction,
        ...lesson.sections.map(section => `${section.heading}\n${section.content}`),
        `Lesson recap\n${lesson.summary}`,
      ].join('\n\n')
    : [topic.summary, topic.description]
        .filter((value: any) => typeof value === 'string' && value.trim())
        .join('\n\n');
  const concepts = [...new Set([
    topic.title,
    ...objectiveConcepts,
    ...(lesson?.sections.map(section => section.heading) ?? []),
  ].map((value: any) => String(value).trim()).filter(Boolean))].slice(0, 12);

  if (!lessonText) {
    if (!input.lessonCacheAvailable) {
      return {
        ok: false,
        status: 503,
        code: 'CURRICULUM_LESSON_CACHE_UNAVAILABLE',
        error: 'This topic uses an imported curriculum source, but validated lesson storage is not available. Contact the school administrator to verify the curriculum lesson-cache migration.',
      };
    }
    return {
      ok: false,
      status: 409,
      code: 'CURRICULUM_LESSON_REQUIRED',
      error: 'Open this topic and wait for its approved lesson to load before starting adaptive practice. Then return here and retry.',
    };
  }
  if (!concepts.length) {
    return {
      ok: false,
      status: 409,
      code: 'CURRICULUM_PRACTICE_CONCEPTS_MISSING',
      error: 'This lesson has no approved concept labels to ground practice questions.',
    };
  }
  return { ok: true, lessonText, objectives, concepts, cached: !!lesson };
}
