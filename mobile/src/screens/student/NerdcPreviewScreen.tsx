import React, { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/client';
import { Card, Loader, Empty, Btn } from '../../components/UI';
import { Colors, Spacing, Fonts, Radius } from '../../theme';

type PreviewTopic = {
  topic_index: number;
  title: string;
  theme?: string | null;
  official_page?: string | null;
  pdf_printed_page?: string | null;
  learning_outcome?: string | null;
  registered_learning_outcome?: string | null;
  completed?: boolean;
  last_practice?: { score: number; total: number; percentage: number; submitted_at?: string; results?: any[]; missed_question_indexes?: number[] } | null;
  weak_areas?: { question_index: number; question?: string; explanation?: string; topic_title?: string }[];
};

type PreviewSubject = {
  package_id: number;
  subject_name: string;
  source_id: string;
  source_title: string;
  edition: string;
  source_url?: string | null;
  source_sha256: string;
  topics: PreviewTopic[];
};

export default function NerdcPreviewScreen() {
  const [subjects, setSubjects] = useState<PreviewSubject[]>([]);
  const [expandedPackageId, setExpandedPackageId] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [className, setClassName] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [generatingTopicKey, setGeneratingTopicKey] = useState<string | null>(null);
  const [generatedTopicKey, setGeneratedTopicKey] = useState<string | null>(null);
  const [generatedLesson, setGeneratedLesson] = useState<any | null>(null);
  const [generationError, setGenerationError] = useState('');
  const [generationErrorKey, setGenerationErrorKey] = useState<string | null>(null);
  const [savingTopicKey, setSavingTopicKey] = useState<string | null>(null);
  const [progressError, setProgressError] = useState('');
  const [progressErrorKey, setProgressErrorKey] = useState<string | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string[]>>({});
  const [assessmentResult, setAssessmentResult] = useState<any | null>(null);
  const [assessmentResultKey, setAssessmentResultKey] = useState<string | null>(null);
  const [assessmentSubmittingKey, setAssessmentSubmittingKey] = useState<string | null>(null);
  const [assessmentError, setAssessmentError] = useState('');
  const [assessmentErrorKey, setAssessmentErrorKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const { data } = await api.get('/learning/nerdc/catalog', { _skipOfflineQueue: true } as any);
      setSubjects(Array.isArray(data?.subjects) ? data.subjects : []);
      setNotice(typeof data?.notice === 'string' ? data.notice : '');
      setClassName(typeof data?.class_name === 'string' ? data.class_name : '');
    } catch {
      setError('NERDC topics could not be verified right now. Check your connection and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const makeTopicKey = (subject: PreviewSubject, topic: PreviewTopic) => `${subject.source_id}:${topic.topic_index}`;

  const generateTopicLesson = async (subject: PreviewSubject, topic: PreviewTopic) => {
    const key = makeTopicKey(subject, topic);
    setGeneratingTopicKey(key);
    setGenerationError('');
    setGenerationErrorKey(null);
    setProgressError('');
    setGeneratedTopicKey(null);
    setGeneratedLesson(null);
    setSelectedAnswers(current => Object.fromEntries(Object.entries(current).filter(([answerKey]) => !answerKey.startsWith(key + ':'))));
    setAssessmentResult(null);
    setAssessmentResultKey(null);
    setAssessmentError('');
    setAssessmentErrorKey(null);
    try {
      const { data } = await api.post(
        `/learning/nerdc/topics/${encodeURIComponent(subject.source_id)}/${topic.topic_index}/lesson`,
        undefined,
        { timeout: 90_000, _skipOfflineQueue: true } as any,
      );
      if (!data?.ok || !data.lesson) throw new Error(data?.error ?? 'The AI lesson could not be generated.');
      setGeneratedTopicKey(key);
      setGeneratedLesson(data.lesson);
      if (topic.last_practice) {
        setAssessmentResult(topic.last_practice);
        setAssessmentResultKey(key);
        const previousAnswers = Object.fromEntries((topic.last_practice.results ?? []).map((result: any) => [`${key}:${result.index}`, result.selected_keys ?? []]));
        setSelectedAnswers(current => ({ ...current, ...previousAnswers }));
      }
    } catch (e: any) {
      setGenerationError(e?.response?.data?.error ?? e?.message ?? 'The AI lesson could not be generated. Check your connection and retry.');
      setGenerationErrorKey(key);
    } finally {
      setGeneratingTopicKey(null);
    }
  };

  const submitTopicAssessment = async (subject: PreviewSubject, topic: PreviewTopic) => {
    const key = makeTopicKey(subject, topic);
    const questions = generatedLesson?.practice_questions ?? [];
    const answers: Record<string, string[]> = {};
    questions.forEach((_: any, index: number) => {
      answers[String(index)] = selectedAnswers[`${key}:${index}`] ?? [];
    });
    if (!questions.length || questions.some((_: any, index: number) => answers[String(index)].length === 0)) {
      setAssessmentError('Answer every practice question before submitting.');
      setAssessmentErrorKey(key);
      return;
    }
    setAssessmentSubmittingKey(key);
    setAssessmentError('');
    setAssessmentErrorKey(null);
    try {
      const { data } = await api.post(
        `/learning/nerdc/topics/${encodeURIComponent(subject.source_id)}/${topic.topic_index}/assessment`,
        { answers },
        { timeout: 90_000, _skipOfflineQueue: true } as any,
      );
      if (!data?.ok || !Array.isArray(data.results)) throw new Error(data?.error ?? 'The assessment could not be marked.');
      setAssessmentResult(data);
      setAssessmentResultKey(key);
      setSubjects(current => current.map(item => item.source_id !== subject.source_id ? item : ({
        ...item,
        topics: item.topics.map(entry => entry.topic_index === topic.topic_index ? { ...entry, last_practice: data, weak_areas: data.weak_areas ?? [] } : entry),
      })));
    } catch (e: any) {
      setAssessmentError(e?.response?.data?.error ?? e?.message ?? 'The assessment could not be marked. Reconnect and retry.');
      setAssessmentErrorKey(key);
    } finally {
      setAssessmentSubmittingKey(null);
    }
  };

  const toggleAnswer = (topicKey: string, questionIndex: number, optionKey: string) => {
    const key = `${topicKey}:${questionIndex}`;
    setAssessmentResult(null);
    setAssessmentResultKey(null);
    setSelectedAnswers(current => {
      const existing = current[key] ?? [];
      const next = existing.includes(optionKey)
        ? existing.filter(value => value !== optionKey)
        : [...existing, optionKey];
      return { ...current, [key]: next };
    });
  };

  const retryMissedQuestions = (topicKey: string) => {
    if (assessmentResultKey !== topicKey || !assessmentResult) return;
    setSelectedAnswers(current => {
      const next = { ...current };
      assessmentResult.results.filter((result: any) => !result.correct).forEach((result: any) => {
        delete next[`${topicKey}:${result.index}`];
      });
      return next;
    });
    setAssessmentResult(null);
    setAssessmentResultKey(null);
    setAssessmentError('');
  };

  const markTopicComplete = async (subject: PreviewSubject, topic: PreviewTopic) => {
    const key = makeTopicKey(subject, topic);
    if (topic.completed || savingTopicKey) return;
    if (assessmentResultKey !== key) {
      setProgressError('Complete the practice questions before marking this lesson complete.');
      setProgressErrorKey(key);
      return;
    }
    setSavingTopicKey(key);
    setProgressError('');
    setProgressErrorKey(null);
    try {
      const { data } = await api.post(
        `/learning/nerdc/topics/${encodeURIComponent(subject.source_id)}/${topic.topic_index}/progress`,
        undefined,
        { _skipOfflineQueue: true } as any,
      );
      if (!data?.completed) throw new Error('Progress was not confirmed by the server.');
      setSubjects(current => current.map(item => item.source_id !== subject.source_id ? item : ({
        ...item,
        topics: item.topics.map(entry => entry.topic_index === topic.topic_index ? { ...entry, completed: true } : entry),
      })));
    } catch (e: any) {
      setProgressError(e?.response?.data?.error ?? e?.message ?? 'Could not save lesson progress. Reconnect and try again.');
      setProgressErrorKey(key);
    } finally {
      setSavingTopicKey(null);
    }
  };

  useFocusEffect(useCallback(() => {
    setLoading(true);
    void load();
  }, [load]));

  if (loading) return <Loader />;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}
      >
        <Card style={styles.noticeCard}>
          <View style={styles.noticeHeading}>
            <Ionicons name="information-circle" size={21} color={Colors.primary} />
            <Text style={styles.noticeTitle}>Official curriculum reference and AI study</Text>
          </View>
          <Text style={styles.noticeText}>
            {notice || 'These are official NERDC topic references. Choose the subjects you study and generate an AI lesson from a listed topic. The source contents pages do not assign terms, so the app will not guess a term or change your school\'s active sequence.'}
          </Text>
          {!!className && <Text style={styles.classText}>Your class: {className}</Text>}
        </Card>

        {!!error && (
          <View style={styles.errorWrap}>
            <Empty message={error} />
            <Btn label="Retry" variant="outline" onPress={() => { setLoading(true); void load(); }} />
          </View>
        )}

        {!error && subjects.length === 0 && (
          <Card>
            <Text style={styles.emptyTitle}>No NERDC topics found</Text>
            <Text style={styles.bodyText}>The NERDC reference catalogue is not yet available for your class. Your active legacy curriculum remains unchanged.</Text>
          </Card>
        )}

        {subjects.map((subject) => {
          const expanded = expandedPackageId === subject.package_id;
          return (
            <Card key={subject.package_id} style={styles.subjectCard}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                onPress={() => setExpandedPackageId(expanded ? null : subject.package_id)}
                style={styles.subjectHeader}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.subjectTitle}>{subject.subject_name}</Text>
                  <Text style={styles.sourceText}>{subject.source_title} · {subject.edition}</Text>
                  <Text style={styles.countText}>{subject.topics.length} topics · Official source pages shown below</Text>
                </View>
                <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={Colors.textSub} />
              </Pressable>
              {expanded && subject.topics.map((topic) => {
                const key = makeTopicKey(subject, topic);
                const showLesson = generatedTopicKey === key && !!generatedLesson;
                return (
                  <View key={topic.topic_index} style={styles.topic}>
                    <View style={styles.topicHeading}>
                      <Text style={styles.topicNumber}>{topic.topic_index}.</Text>
                      <Text style={styles.topicTitle}>{topic.title}</Text>
                    </View>
                    {!!topic.theme && <Text style={styles.themeText}>Theme: {topic.theme}</Text>}
                    {!!topic.learning_outcome && (
                      <>
                        <Text style={styles.outcomeLabel}>Learning outcome</Text>
                        <Text style={styles.bodyText}>{topic.learning_outcome}</Text>
                      </>
                    )}
                    {!!topic.registered_learning_outcome && topic.registered_learning_outcome !== topic.learning_outcome && (
                      <>
                        <Text style={styles.outcomeLabel}>Registered outcome</Text>
                        <Text style={styles.bodyText}>{topic.registered_learning_outcome}</Text>
                      </>
                    )}
                    <Text style={styles.pageText}>
                      Official page {topic.official_page || 'not listed'} · Term not assigned by source
                    </Text>
                    {!!topic.last_practice && (
                      <Text style={styles.pageText}>Previous practice: {topic.last_practice.score}/{topic.last_practice.total} ({topic.last_practice.percentage}%)</Text>
                    )}
                    {!!topic.weak_areas?.length && (
                      <Text style={styles.pageText}>Areas to review: {topic.weak_areas.map(area => `Q${area.question_index + 1}`).join(', ')}</Text>
                    )}
                    <Btn
                      label={topic.completed ? 'Review AI lesson' : 'Generate AI lesson'}
                      onPress={() => { void generateTopicLesson(subject, topic); }}
                      loading={generatingTopicKey === key}
                      disabled={!!generatingTopicKey}
                      style={{ marginTop: Spacing.sm }}
                    />
                    {generationErrorKey === key && !!generationError && <Text style={styles.errorText}>{generationError}</Text>}
                    {showLesson && (
                      <View style={styles.generatedLesson}>
                        <Text style={styles.generatedTitle}>{generatedLesson.title}</Text>
                        <Text style={styles.bodyText}>{generatedLesson.introduction}</Text>
                        {generatedLesson.sections?.map((section: any, index: number) => (
                          <View key={index} style={styles.generatedSection}>
                            <Text style={styles.outcomeLabel}>{section.heading}</Text>
                            <Text style={styles.bodyText}>{section.content}</Text>
                          </View>
                        ))}
                        <Text style={styles.outcomeLabel}>Lesson recap</Text>
                        <Text style={styles.bodyText}>{generatedLesson.summary}</Text>
                        <Text style={styles.outcomeLabel}>Practice questions</Text>
                        {generatedLesson.practice_questions?.map((question: any, index: number) => {
                          const questionKey = `${key}:${index}`;
                          const selected = selectedAnswers[questionKey] ?? [];
                          const result = assessmentResultKey === key
                            ? assessmentResult?.results?.find((entry: any) => entry.index === index)
                            : null;
                          return (
                            <View key={questionKey} style={styles.practiceQuestion}>
                              <Text style={styles.bodyText}>{index + 1}. {question.stem}</Text>
                              {question.options?.map((option: any) => (
                                <Pressable
                                  key={option.key}
                                  accessibilityRole="checkbox"
                                  accessibilityState={{ checked: selected.includes(option.key) }}
                                  onPress={() => toggleAnswer(key, index, option.key)}
                                  style={[styles.optionRow, selected.includes(option.key) && styles.optionSelected]}
                                >
                                  <Text style={[styles.optionText, selected.includes(option.key) && styles.optionSelectedText]}>
                                    {option.key}. {option.text}
                                  </Text>
                                </Pressable>
                              ))}
                              {!!result && (
                                <Text style={styles.bodyText}>
                                  {result.correct ? 'Correct.' : 'Review this answer.'} Correct option(s): {result.correct_keys.join(', ')}. {result.explanation}
                                </Text>
                              )}
                            </View>
                          );
                        })}
                        {assessmentErrorKey === key && !!assessmentError && <Text style={styles.errorText}>{assessmentError}</Text>}
                        <Btn
                          label="Submit and mark practice"
                          onPress={() => { void submitTopicAssessment(subject, topic); }}
                          loading={assessmentSubmittingKey === key}
                          disabled={!!assessmentSubmittingKey}
                          style={{ marginTop: Spacing.md }}
                        />
                        {assessmentResultKey === key && !!assessmentResult && (
                          <View style={styles.assessmentSummary}>
                            <Text style={styles.generatedTitle}>Your score: {assessmentResult.score}/{assessmentResult.total} ({assessmentResult.percentage}%)</Text>
                            {assessmentResult.missed_question_indexes?.length > 0 && (
                              <Btn
                                label="Retry missed questions"
                                variant="outline"
                                onPress={() => retryMissedQuestions(key)}
                                style={{ marginTop: Spacing.xs }}
                              />
                            )}
                          </View>
                        )}
                        <Btn
                          label={topic.completed ? 'Lesson completed' : 'Mark lesson complete'}
                          onPress={() => { void markTopicComplete(subject, topic); }}
                          loading={savingTopicKey === key}
                          disabled={!!topic.completed || !!savingTopicKey || assessmentResultKey !== key}
                          variant={topic.completed ? 'outline' : 'primary'}
                          style={{ marginTop: Spacing.md }}
                        />
                        {progressErrorKey === key && !!progressError && <Text style={styles.errorText}>{progressError}</Text>}
                      </View>
                    )}
                  </View>
                );
              })}
            </Card>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.md, paddingBottom: Spacing.xl },
  noticeCard: { borderLeftWidth: 4, borderLeftColor: Colors.primary },
  noticeHeading: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, marginBottom: Spacing.xs },
  noticeTitle: { color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '700' },
  noticeText: { color: Colors.textSub, fontSize: Fonts.sizes.sm, lineHeight: 20 },
  classText: { color: Colors.text, fontSize: Fonts.sizes.xs, fontWeight: '700', marginTop: Spacing.sm },
  errorWrap: { marginTop: Spacing.md },
  emptyTitle: { color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '700', marginBottom: Spacing.xs },
  bodyText: { color: Colors.textSub, fontSize: Fonts.sizes.sm, lineHeight: 20 },
  subjectCard: { marginTop: Spacing.md },
  subjectHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  subjectTitle: { color: Colors.text, fontSize: Fonts.sizes.lg, fontWeight: '700' },
  sourceText: { color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: 3 },
  countText: { color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: Spacing.xs },
  topic: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border, paddingTop: Spacing.sm, marginTop: Spacing.sm },
  topicHeading: { flexDirection: 'row', alignItems: 'flex-start' },
  topicNumber: { width: 28, color: Colors.primary, fontSize: Fonts.sizes.sm, fontWeight: '700' },
  topicTitle: { flex: 1, color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '700' },
  themeText: { color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: 3 },
  outcomeLabel: { color: Colors.text, fontSize: Fonts.sizes.xs, fontWeight: '700', marginTop: Spacing.xs },
  pageText: { color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: Spacing.xs },
  generatedLesson: { marginTop: Spacing.md, padding: Spacing.sm, borderRadius: Radius.md, backgroundColor: Colors.background },
  generatedTitle: { color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '700', marginBottom: Spacing.xs },
  generatedSection: { marginTop: Spacing.sm },
  practiceQuestion: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border, paddingTop: Spacing.sm, marginTop: Spacing.sm },
  optionRow: { borderRadius: Radius.sm, paddingVertical: Spacing.xs, paddingHorizontal: Spacing.sm, marginTop: 4 },
  optionSelected: { backgroundColor: Colors.primary + '18' },
  optionText: { color: Colors.text, fontSize: Fonts.sizes.xs, lineHeight: 19 },
  optionSelectedText: { color: Colors.primary, fontWeight: '700' },
  assessmentSummary: { marginTop: Spacing.sm, padding: Spacing.sm, borderRadius: Radius.md, backgroundColor: Colors.background },
  errorText: { color: Colors.error, fontSize: Fonts.sizes.xs, marginTop: Spacing.xs },
});
