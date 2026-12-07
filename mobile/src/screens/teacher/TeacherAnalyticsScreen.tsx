import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, TouchableOpacity } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import api from '../../api/client';
import { Card, Btn, Loader, Empty } from '../../components/UI';
import { AppHeader } from '../../components/AppHeader';
import { openNotifications } from '../../navigation/navigationRef';
import { Colors, Fonts, Spacing } from '../../theme';

export default function TeacherAnalyticsScreen({ navigation }: any) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [classes, setClasses] = useState<Array<{ id: number; name: string }>>([]);
  const [selectedClass, setSelectedClass] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/academic/classes')
      .then(({ data }) => {
        if (!active) return;
        const available = Array.isArray(data?.classes) ? data.classes : [];
        setClasses(available);
        setSelectedClass(current => available.some((item: any) => item.name === current) ? current : available[0]?.name ?? '');
      })
      .catch((e: any) => { if (active) setLoadError(e?.response?.data?.error ?? 'Could not load your approved reporting classes.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const response = await api.get('/scores/teacher/overview', { params: selectedClass ? { class_name: selectedClass } : undefined });
      setData(response.data);
    } catch (e: any) {
      setLoadError(e?.response?.data?.error ?? 'Could not load marking analytics. Check your connection and retry.');
    } finally {
      setLoading(false);
    }
  }, [selectedClass]);

  useEffect(() => { if (selectedClass) void load(); }, [load, selectedClass]);

  if (loading && !data) return <Loader />;
  if (loadError && !data) return (
    <View style={{ flex: 1, backgroundColor: Colors.background, justifyContent: 'center', padding: Spacing.md }}>
      <Empty message={loadError} />
      <Btn label="Retry analytics" variant="outline" onPress={() => load()} />
    </View>
  );

  const summary = data?.summary ?? {};
  const subjects = data?.subjects ?? [];
  const pendingStudents = data?.pending_students ?? [];
  const pendingAttendanceStudents = data?.pending_attendance_students ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <AppHeader title="Teacher Analytics" subtitle={data?.term ? `${data.term.name} · ${data.term.academic_year}` : 'No current term'} onPressBell={() => openNotifications()} />
      <ScrollView contentContainerStyle={{ padding: Spacing.md }} refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />
      }>
        {classes.length === 0 && <Card><Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm }}>No approved reporting class is available for this account.</Text></Card>}
        <Card style={{ marginBottom: Spacing.sm }}>
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700' }}>Approved reporting class</Text>
          <Picker selectedValue={selectedClass} onValueChange={value => { setSelectedClass(String(value)); setLoading(true); }}>
            {classes.map(item => <Picker.Item key={item.id} label={item.name} value={item.name} />)}
          </Picker>
        </Card>
        {!!loadError && <Card><Text style={{ color: Colors.error, fontSize: Fonts.sizes.sm }}>{loadError}</Text><Btn label="Retry analytics" variant="outline" onPress={() => load()} style={{ marginTop: Spacing.sm }} /></Card>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }}>
          {[
            { label: 'Students', value: summary.student_count ?? '—' },
            { label: 'Marks pending', value: summary.pending_score_entries ?? 0 },
            { label: 'Marks entered', value: summary.marked_score_entries ?? 0 },
            { label: 'Assessments expected', value: summary.expected_score_entries ?? 0 },
            { label: 'Assessments started', value: summary.started_score_entries ?? 0 },
            { label: 'Attendance pending', value: summary.pending_attendance_records ?? '—' },
          ].map(item => (
            <Card key={item.label} style={{ flexGrow: 1, minWidth: '44%' }}>
              <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>{item.label}</Text>
              <Text style={{ color: Colors.text, fontSize: 26, fontWeight: '800', marginTop: 4 }}>{item.value}</Text>
            </Card>
          ))}
        </View>

        <Card style={{ marginTop: Spacing.sm }}>
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '700' }}>Academic performance</Text>
          <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm, marginTop: 8 }}>Average score: {summary.average_score ?? 'Not available'}</Text>
          <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm, marginTop: 4 }}>Pass rate (40% and above): {summary.pass_rate == null ? 'Not available' : `${summary.pass_rate}%`}</Text>
          <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm, marginTop: 4 }}>Average attendance: {summary.attendance_rate == null ? 'Not available for this assignment scope' : `${summary.attendance_rate}%`}</Text>
        </Card>

        {summary.pending_attendance_records != null && (
          <>
            <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '700', marginTop: Spacing.lg, marginBottom: Spacing.xs }}>Students with missing attendance records</Text>
            {pendingAttendanceStudents.length === 0 ? (
              <Card><Text style={{ color: Colors.success, fontSize: Fonts.sizes.sm }}>Attendance is recorded for every active student in this class.</Text></Card>
            ) : pendingAttendanceStudents.map((student: any) => (
              <Card key={student.student_id} style={{ marginBottom: Spacing.xs }}>
                <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700' }}>{student.full_name}</Text>
                <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>Admission No: {student.admission_number || 'Not recorded'}</Text>
              </Card>
            ))}
          </>
        )}
        <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '700', marginTop: Spacing.lg, marginBottom: Spacing.xs }}>Students with outstanding marks</Text>
        <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginBottom: Spacing.xs }}>Only started assessments with missing components are listed. A completely unentered assessment is not treated as an outstanding mark.</Text>
        {!data?.term ? (
          <Card><Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm }}>No current reporting term is configured. Completeness cannot be determined yet.</Text></Card>
        ) : Number(data?.reporting_subjects?.subject_count ?? data?.curriculum?.subject_count ?? 0) === 0 ? (
          <Card><Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm }}>No reporting subjects have been selected or approved for this class yet. Class teachers can select from the school subject list; subject teachers need an approved class/subject allocation.</Text></Card>
        ) : pendingStudents.length === 0 ? (
          <Card><Text style={{ color: Colors.success, fontSize: Fonts.sizes.sm }}>No outstanding subject marks are recorded for this class and reporting term.</Text></Card>
        ) : pendingStudents.map((student: any) => (
          <Card key={student.student_id} style={{ marginBottom: Spacing.xs }}>
            <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700' }}>{student.full_name}</Text>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>Admission No: {student.admission_number || 'Not recorded'} · {student.marked_subject_count}/{student.expected_subject_count} subjects complete</Text>
            <Text style={{ color: Colors.error, fontSize: Fonts.sizes.xs, marginTop: 4 }}>Outstanding: {(student.pending_subjects ?? []).join(', ')}</Text>
          </Card>
        ))}

        <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '700', marginTop: Spacing.lg, marginBottom: Spacing.xs }}>Marking by subject</Text>
        {subjects.length === 0 ? (
          <Card><Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm }}>No score-entry subjects are assigned for the current term.</Text></Card>
        ) : subjects.map((subject: any) => (
          <Card key={subject.subject_id} style={{ marginBottom: Spacing.xs }}>
            <Text style={{ color: Colors.text, fontWeight: '700', fontSize: Fonts.sizes.md }}>{subject.subject_name}</Text>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: 4 }}>
              {subject.marked_score_entries} complete · {subject.pending_score_entries} partial · {subject.started_score_entries} started / {subject.expected_score_entries} expected
            </Text>
            <View style={{ height: 7, backgroundColor: Colors.border, borderRadius: 4, overflow: 'hidden', marginTop: 8 }}>
              <View style={{ height: 7, width: `${subject.expected_score_entries ? Math.min(100, subject.started_score_entries / subject.expected_score_entries * 100) : 0}%`, backgroundColor: Colors.primary }} />
            </View>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: 5 }}>Average: {subject.average_score ?? 'Not available'}</Text>
          </Card>
        ))}

        <TouchableOpacity onPress={() => navigation.getParent()?.navigate('ReportsTab', { screen: 'ScoreEntry' })} style={{ backgroundColor: Colors.primary, padding: Spacing.md, borderRadius: 10, alignItems: 'center', marginTop: Spacing.md }}>
          <Text style={{ color: Colors.white, fontWeight: '700' }}>Open score entry</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}
