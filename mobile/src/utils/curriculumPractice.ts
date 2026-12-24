export type CurriculumPracticeQuestion = {
  correct_keys: string[];
  explanation: string;
};

export type CurriculumPracticeResult = {
  isCorrect: boolean;
  correctKeys: string[];
  explanation: string;
};

/** Mark the learner's selected MCQ answers and return feedback only after submission. */
export function markCurriculumPractice(
  questions: CurriculumPracticeQuestion[],
  selectedAnswers: Record<number, string>,
): CurriculumPracticeResult[] {
  return questions.map((question, index) => ({
    isCorrect: typeof selectedAnswers[index] === 'string' &&
      question.correct_keys.includes(selectedAnswers[index]),
    correctKeys: [...question.correct_keys],
    explanation: question.explanation,
  }));
}
