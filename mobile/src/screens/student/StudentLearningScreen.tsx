import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/client';
import { Card, Loader, Empty, Btn } from '../../components/UI';
import { Colors, Spacing, Fonts, Radius } from '../../theme';
import { AppHeader } from '../../components/AppHeader';
import { openNotifications } from '../../navigation/navigationRef';
import { buildStudentLearningSubjects } from '../../api/studentLearningSubjects';

const SHORTCUTS: { icon: keyof typeof Ionicons.glyphMap; label: string; typeFilter?: string; color: string }[] = [
  { icon: 'document-text', label: 'Resources', color: '#6A1B9A' },
  { icon: 'videocam',      label: 'Videos',    typeFilter: 'video', color: '#1565C0' },
  { icon: 'download',      label: 'Downloads', typeFilter: 'download', color: '#2E7D32' },
];

export default function StudentLearningScreen({ navigation }: any) {
  const [subjects, setSubjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError('');
    Promise.all([
      api.get('/academic/subjects'),
      // This endpoint already enforces the authenticated student's school and
      // class. A school-wide catalogue entry alone is not proof that this
      // learner has an available topic in that subject.
      api.get('/learning/topics'),
    ])
      .then(async ([catalogue, topicResponse]) => {
        let ss1Lessons: any[] = [];
        let ss23Subjects: any[] = [];
        try {
          // The server returns only SS1 lessons from implemented, verified,
          // rights-cleared packages for this student's SS1 profile.
          const packageRes: any = await api.get('/learning/ss1/lessons');
          ss1Lessons = packageRes.data.lessons ?? [];
        } catch {
          // Database-backed topics remain available if package discovery fails.
        }
        try {
          // SS2/SS3 subjects are derived from the same package delivery gate as
          // their lessons, not from an unverified database subject row.
          const packageRes: any = await api.get('/learning/ss23/subjects');
          ss23Subjects = packageRes.data.subjects ?? [];
        } catch {
          // Verified database topics and SS1 packages remain available.
        }
        const available = buildStudentLearningSubjects({
          schoolSubjects: catalogue.data.subjects ?? [],
          availableTopics: topicResponse.data.topics ?? [],
          ss1Lessons,
          ss23Subjects,
        });
        if (!cancelled) setSubjects(available);
      })
      .catch(() => { if (!cancelled) setLoadError('Could not verify your available subjects. Check your connection and try again.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [retry]);

  if (loading) return <Loader />;

  if (loadError) return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <AppHeader title="Learning" onPressBell={() => openNotifications()} />
      <View style={{ flex: 1, justifyContent: 'center', padding: Spacing.md }}>
        <Empty message={loadError} />
        <Btn label="Retry loading subjects" variant="outline" onPress={() => { setLoading(true); setRetry(v => v + 1); }} />
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <AppHeader title="Learning" onPressBell={() => openNotifications()} />
      <ScrollView>
        <TouchableOpacity onPress={() => navigation.navigate('StudyPlan')} activeOpacity={0.85} style={{ marginHorizontal: Spacing.md, marginTop: Spacing.md }}>
          <Card style={styles.studyPlanBanner}>
            <View style={styles.tileIcon}><Ionicons name="calendar" size={22} color={Colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.studyPlanTitle}>My Study Timetable</Text>
              <Text style={styles.studyPlanSub}>Let Brainee split your day across subjects</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Colors.textSub} />
          </Card>
        </TouchableOpacity>

        <Text style={styles.sectionLabel}>Subjects</Text>
        <View style={styles.grid}>
          {subjects.length === 0 && (
            <Card style={{ marginHorizontal: Spacing.md, flex: 1 }}>
              <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm }}>No subjects assigned yet.</Text>
            </Card>
          )}
          {subjects.map((s) => (
            <TouchableOpacity key={s.id ?? s.subject_slug ?? s.name} style={styles.tile} onPress={() => navigation.navigate('SubjectTopics', { subjectId: s.id ?? null, subjectName: s.name })} activeOpacity={0.8}>
              <View style={styles.tileIcon}><Ionicons name="school" size={22} color={Colors.primary} /></View>
              <Text style={styles.tileLabel} numberOfLines={2}>{s.name}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.sectionLabel}>Lessons & Resources</Text>
        <View style={styles.grid}>
          {SHORTCUTS.map((sc) => (
            <TouchableOpacity
              key={sc.label}
              style={styles.tile}
              onPress={() => navigation.navigate('Materials', { typeFilter: sc.typeFilter })}
              activeOpacity={0.8}
            >
              <View style={[styles.tileIcon, { backgroundColor: sc.color + '18' }]}>
                <Ionicons name={sc.icon} size={22} color={sc.color} />
              </View>
              <Text style={styles.tileLabel}>{sc.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={{ height: Spacing.xl }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionLabel: { fontSize: Fonts.sizes.md, fontWeight: '700', color: Colors.textSub, marginHorizontal: Spacing.md, marginTop: Spacing.md, marginBottom: Spacing.xs },
  studyPlanBanner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  studyPlanTitle: { fontSize: Fonts.sizes.md, fontWeight: '700', color: Colors.text },
  studyPlanSub: { fontSize: Fonts.sizes.xs, color: Colors.textSub, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: Spacing.sm },
  tile: { width: '30%', margin: '1.5%', backgroundColor: Colors.card, borderRadius: Radius.md, padding: Spacing.sm, alignItems: 'center', elevation: 1, minHeight: 90, justifyContent: 'center' },
  tileIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.primary + '18', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  tileLabel: { fontSize: Fonts.sizes.xs, fontWeight: '600', color: Colors.text, textAlign: 'center' },
});
