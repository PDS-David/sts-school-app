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
  official_page: string;
  pdf_printed_page?: string | null;
  learning_outcome?: string | null;
  registered_learning_outcome?: string | null;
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
            <Text style={styles.noticeTitle}>Reference preview only</Text>
          </View>
          <Text style={styles.noticeText}>
            {notice || 'These NERDC topics are for reference only. They are not the active school curriculum.'}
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
              {expanded && subject.topics.map((topic) => (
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
                    Official page {topic.official_page}{topic.pdf_printed_page ? ' · PDF page ' + topic.pdf_printed_page : ''}
                  </Text>
                </View>
              ))}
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
});
