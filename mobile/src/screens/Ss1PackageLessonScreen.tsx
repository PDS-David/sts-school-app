import React, { useEffect, useState } from 'react';
import api from '../api/client';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Card, SectionHeader, Btn } from '../components/UI';
import { getSecureItem } from '../api/secureTokenStorage';
import { LessonImage } from './TopicDetailScreen';
import { Colors, Spacing, Fonts, Radius } from '../theme';

export default function Ss1PackageLessonScreen({ route, navigation }: any) {
  const { lesson } = route.params as { lesson: any };
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [practiceResults, setPracticeResults] = useState<any[] | null>(null);
  const [practiceScore, setPracticeScore] = useState<{ score: number; total: number; percentage: number } | null>(null);
  const [practiceSubmitting, setPracticeSubmitting] = useState(false);
  const [practiceError, setPracticeError] = useState<string | null>(null);
  const [weakAreas, setWeakAreas] = useState<any[]>([]);
  const [practiceHistory, setPracticeHistory] = useState<any[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [assetAttempt, setAssetAttempt] = useState(0);
  const [generatedLesson, setGeneratedLesson] = useState<any | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(!!lesson.completed);
  const [completing, setCompleting] = useState(false);
  const [progressError, setProgressError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    getSecureItem('access_token').then(value => { if (active) setToken(value); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const generateLesson = async () => {
    if (lesson.locked || generating) return;
    setGenerating(true);
    setGenerationError(null);
    try {
      const { data } = await api.post(`/learning/ss1/lessons/${encodeURIComponent(lesson.id)}/generate`, undefined, { timeout: 90_000, _skipOfflineQueue: true } as any);
      if (!data?.ok || !data.lesson) throw new Error(data?.error ?? 'The AI lesson could not be generated.');
      setGeneratedLesson(data.lesson);
      setSelectedAnswers({});
      setPracticeResults(null);
      setPracticeScore(null);
      setPracticeError(null);
      try {
        const progress = await api.get(`/learning/ss1/lessons/${encodeURIComponent(lesson.id)}`);
        setPracticeHistory(progress.data?.lesson?.practice_attempts ?? []);
        setWeakAreas(progress.data?.lesson?.weak_areas ?? []);
      } catch {
        setPracticeHistory([]);
        setWeakAreas([]);
      }
    } catch (error: any) {
      setGenerationError(error?.response?.data?.error ?? error?.message ?? 'The AI lesson could not be generated. Check your connection and retry.');
    } finally {
      setGenerating(false);
    }
  };
  const submitPractice = async () => {
    if (!generatedLesson || practiceSubmitting || practiceResults !== null) return;
    setPracticeSubmitting(true);
    setPracticeError(null);
    try {
      const { data } = await api.post(
        `/learning/ss1/lessons/${encodeURIComponent(lesson.id)}/practice`,
        { answers: selectedAnswers },
        { _skipOfflineQueue: true } as any,
      );
      if (!data?.submitted || !Array.isArray(data.results)) {
        throw new Error(data?.error ?? 'Practice could not be marked.');
      }
      setPracticeResults(data.results);
      setPracticeScore({ score: data.score, total: data.total, percentage: data.percentage });
      setWeakAreas(data.weak_areas ?? []);
      setPracticeHistory(current => [...current, {
        attempted_at: data.attempted_at,
        score: data.score,
        total: data.total,
        percentage: data.percentage,
      }]);
    } catch (error: any) {
      setPracticeError(error?.response?.data?.error ?? error?.message ?? 'Could not submit practice. Reconnect and try again.');
    } finally {
      setPracticeSubmitting(false);
    }
  };

  const markComplete = async () => {
    if (!generatedLesson || completed || completing) return;
    setCompleting(true);
    setProgressError(null);
    try {
      const { data } = await api.post(`/learning/ss1/lessons/${encodeURIComponent(lesson.id)}/progress`, undefined, { _skipOfflineQueue: true } as any);
      setCompleted(!!data?.completed);
    } catch (error: any) {
      setProgressError(error?.response?.data?.error ?? 'Could not save lesson progress. Reconnect and try again.');
    } finally {
      setCompleting(false);
    }
  };

  useEffect(() => {
    if (!lesson.locked) void generateLesson();
  }, [lesson.id, lesson.locked]);

  if (lesson.locked) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: Colors.background }} contentContainerStyle={{ padding: Spacing.md }}>
        <Card>
          <Text style={styles.meta}>{lesson.canonical_subject} · {lesson.term}</Text>
          <SectionHeader title={lesson.title} />
          <View style={styles.locked}>
            <Text style={styles.lockedTitle}>This term is locked</Text>
            <Text style={styles.note}>Redeem the Term PIN issued by your school to unlock this lesson.</Text>
          </View>
          <Btn label="Enter Term PIN" onPress={() => navigation.navigate('TermPinRedeem')} />
        </Card>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: Colors.background }} contentContainerStyle={{ padding: Spacing.md }}>
      <Card>
        <Text style={styles.meta}>{lesson.canonical_subject} · {lesson.term}</Text>
        <SectionHeader title={lesson.title} />
        {lesson.classroom_verification_pending && (
          <View style={styles.reviewPending}>
            <Text style={styles.reviewPendingText}>Teacher review pending. This lesson is approved and implemented, but classroom verification has not yet been recorded. Follow your teacher's guidance for practical or oral activities.</Text>
          </View>
        )}
        {generatedLesson ? (
          <>
            <Text style={styles.body}>{generatedLesson.introduction}</Text>
            {generatedLesson.sections.map((section: any, index: number) => (
              <View key={index} style={{ marginTop: Spacing.md }}>
                <Text style={styles.heading}>{section.heading}</Text>
                <Text style={styles.body}>{section.content}</Text>
              </View>
            ))}
            <Text style={styles.heading}>Lesson recap</Text>
            <Text style={styles.body}>{generatedLesson.summary}</Text>
          </>
        ) : (
          <View style={{ marginTop: Spacing.sm }}>
            {generating ? <Text style={styles.note}>The AI curriculum engine is preparing this lesson from the approved topic and objectives…</Text> : null}
            {generationError ? (
              <>
                <Text style={styles.generationError}>{generationError}</Text>
                <Text style={styles.note}>The approved source lesson is shown below for reference; it is not the AI-generated lesson.</Text>
                <Text style={styles.body}>{lesson.body}</Text>
              </>
            ) : null}
            {!generating ? <Btn label="Generate AI lesson" onPress={generateLesson} loading={generating} /> : null}
          </View>
        )}
        {lesson.assets?.length > 0 && token ? (
          <View style={{ marginTop: Spacing.md }}>
            {lesson.assets.map((asset: any) => (
              <LessonImage key={`${asset.id}:${assetAttempt}`} asset={asset} token={token} onRetry={() => setAssetAttempt(value => value + 1)} />
            ))}
          </View>
        ) : null}
        <Text style={styles.heading}>Learning objectives</Text>
        {lesson.objectives.map((objective: string, index: number) => (
          <Text key={index} style={styles.objective}>{index + 1}. {objective}</Text>
        ))}
        <Text style={styles.heading}>AI-generated practice questions</Text>
        {generatedLesson ? (
          <>
            {generatedLesson.practice_questions.map((question: any, index: number) => (
              <View key={index} style={styles.question}>
                <Text style={styles.questionText}>{index + 1}. {question.stem}</Text>
                {question.options.map((option: any) => (
                  <TouchableOpacity
                    key={option.key}
                    onPress={() => {
                      if (practiceResults === null && !practiceSubmitting) setSelectedAnswers(current => ({ ...current, [index]: option.key }));
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: selectedAnswers[index] === option.key, disabled: practiceResults !== null || practiceSubmitting }}
                  >
                    <Text style={[styles.option, selectedAnswers[index] === option.key ? styles.selectedOption : null]}>
                      {option.key}. {option.text}{selectedAnswers[index] === option.key ? '  (Selected)' : ''}
                    </Text>
                  </TouchableOpacity>
                ))}
                {practiceResults !== null ? (
                  <View style={styles.answer}>
                    <Text style={styles.answerText}>
                      {practiceResults[index]?.is_correct ? 'Correct.' : 'Not quite.'}
                      {' '}Correct answer: {practiceResults[index]?.correct_keys.join(', ')}
                    </Text>
                    <Text style={styles.answerText}>{practiceResults[index]?.explanation}</Text>
                  </View>
                ) : null}
              </View>
            ))}
            <Btn
              label={practiceResults !== null ? 'Practice marked' : 'Submit practice for marking'}
              onPress={submitPractice}
              loading={practiceSubmitting}
              disabled={practiceResults !== null || practiceSubmitting || Object.keys(selectedAnswers).length !== generatedLesson.practice_questions.length}
              variant={practiceResults !== null ? 'outline' : 'primary'}
            />
            {practiceResults !== null && practiceScore ? (
              <>
                <Text style={styles.practiceScore}>
                  Score: {practiceScore.score} / {practiceScore.total} ({practiceScore.percentage}%)
                </Text>
                {weakAreas.length > 0 ? (
                  <View style={styles.answer}>
                    <Text style={styles.answerText}>Areas to review</Text>
                    {weakAreas.map((area: any, index: number) => (
                      <Text key={index} style={styles.note}>{area.topic}</Text>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.note}>Excellent work. No weak areas were identified in this attempt.</Text>
                )}
              </>
            ) : (
              <Text style={styles.note}>Choose one answer for every question, then mark your practice to see your score and explanations.</Text>
            )}
          </>
        ) : <Text style={styles.note}>Practice questions will appear with the generated lesson.</Text>}
        {practiceError ? <Text style={styles.generationError}>{practiceError}</Text> : null}
        {practiceHistory.length > 0 ? (
          <Text style={styles.note}>Saved practice attempts: {practiceHistory.length}. Your latest weak areas are retrieved with this lesson.</Text>
        ) : null}
        {generatedLesson ? (
          <View style={{ marginTop: Spacing.md }}>
            <Btn
              label={completed ? 'Lesson completed' : completing ? 'Saving progress…' : 'Mark lesson complete'}
              onPress={markComplete}
              loading={completing}
              disabled={completed || completing}
              variant={completed ? 'outline' : 'primary'}
            />
            {progressError ? <Text style={styles.generationError}>{progressError}</Text> : null}
          </View>
        ) : null}
        <Text style={styles.sourceHeading}>Sources and attribution</Text>
        {lesson.provenance.map((source: any, index: number) => (
          <Text key={index} style={styles.source}>{source.title} — {source.locator}{source.url ? ` · ${source.url}` : ''}{'\n'}Rights: {source.rights}{'\n'}Attribution: {source.attribution}</Text>
        ))}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  locked: { backgroundColor: Colors.primary + '10', borderRadius: Radius.sm, padding: Spacing.md, marginVertical: Spacing.md },
  lockedTitle: { color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '700' },
  reviewPending: { borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.sm, padding: Spacing.sm, marginTop: Spacing.sm },
  generationError: { color: Colors.error, fontSize: Fonts.sizes.xs, marginTop: Spacing.sm },
  note: { color: Colors.textSub, fontSize: Fonts.sizes.xs, lineHeight: 18, marginTop: Spacing.md },
  reviewPendingText: { color: Colors.textSub, fontSize: Fonts.sizes.xs, lineHeight: 18 },
  meta: { fontSize: Fonts.sizes.xs, color: Colors.textSub, marginBottom: Spacing.xs },
  body: { color: Colors.text, fontSize: Fonts.sizes.sm, lineHeight: 22, marginTop: Spacing.sm },
  heading: { color: Colors.primary, fontSize: Fonts.sizes.md, fontWeight: '700', marginTop: Spacing.lg, marginBottom: Spacing.xs },
  objective: { color: Colors.text, fontSize: Fonts.sizes.sm, lineHeight: 21, marginBottom: 4 },
  question: { borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: Spacing.sm, marginTop: Spacing.sm },
  questionText: { color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700', lineHeight: 21 },
  option: { color: Colors.text, fontSize: Fonts.sizes.sm, marginTop: 4, marginLeft: Spacing.sm },
  selectedOption: { color: Colors.primary, fontWeight: '700', backgroundColor: Colors.primary + '10', borderRadius: Radius.sm, padding: Spacing.xs },
  practiceScore: { color: Colors.primary, fontSize: Fonts.sizes.sm, fontWeight: '700', marginTop: Spacing.md },
  reveal: { color: Colors.primary, fontSize: Fonts.sizes.sm, fontWeight: '700', marginTop: Spacing.sm },
  answer: { backgroundColor: Colors.primary + '10', borderRadius: Radius.sm, padding: Spacing.sm, marginTop: Spacing.sm },
  answerText: { color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '600', marginBottom: 4 },
  criterion: { color: Colors.text, fontSize: Fonts.sizes.xs, lineHeight: 18 },
  sourceHeading: { color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700', marginTop: Spacing.lg },
  source: { color: Colors.textSub, fontSize: Fonts.sizes.xs, lineHeight: 18, marginTop: Spacing.xs },
});
