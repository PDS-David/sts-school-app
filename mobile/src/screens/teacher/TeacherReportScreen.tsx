import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity } from 'react-native';
import api from '../../api/client';
import { Card, Btn, Loader, Empty, GradePill, RowItem, SectionHeader } from '../../components/UI';
import { Colors, Spacing, Fonts, Radius } from '../../theme';
import { useAuth } from '../../api/AuthContext';

export default function TeacherReportScreen({ route, navigation }: any) {
  const { studentId, classTeacherScope: classTeacherScopeParam } = route.params as { studentId: string; classTeacherScope?: boolean };
  const { user } = useAuth();
  const [report, setReport] = useState<any>(null);
  const [terms, setTerms] = useState<any[]>([]);
  const [selectedTermId, setSelectedTermId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchReport = async (termId?: number) => {
    setError('');
    try {
      const url = termId
        ? `/scores/report/${studentId}?term_id=${termId}`
        : `/scores/report/${studentId}`;
      const { data } = await api.get(url);
      setReport(data);
      if (data.term?.id) setSelectedTermId(Number(data.term.id));
      try {
        const { data: termData } = await api.get('/academic/terms', {
          params: { school_code: user?.school_code },
        });
        setTerms(termData.terms ?? []);
      } catch {
        // The selected report remains readable if period metadata is unavailable.
        setTerms([]);
      }
    } catch (e: any) {
      setError(e?.response?.data?.error ?? 'Could not load this student report.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { fetchReport(); }, [studentId]);

  if (loading) return <Loader />;
  if (error) return (
    <View style={styles.errorWrap}>
      <Empty message={error} />
      <Btn label="Retry report" variant="outline" onPress={() => { setLoading(true); fetchReport(selectedTermId ?? undefined); }} />
    </View>
  );
  if (!report?.student) return <Empty message="No report available for this student." />;

  const { student, term, scores = [], attendance, class_record = {}, summary = {} } = report;
  const reportHasClassContext = !!attendance && (attendance.days_opened != null || attendance.days_present != null)
    || Object.keys(class_record ?? {}).length > 0;
  const isClassTeacherScope = typeof classTeacherScopeParam === 'boolean'
    ? classTeacherScopeParam
    : reportHasClassContext;
  const hasClassContext = isClassTeacherScope;
  const subjectOnlyScope = classTeacherScopeParam === false;

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchReport(selectedTermId ?? undefined); }} />}
    >
      <Card>
        <SectionHeader title={student.full_name} />
        <RowItem label="Class" value={student.class_name ?? '—'} />
        <RowItem label="Admission Number" value={student.admission_number ?? '—'} />
      </Card>

      {terms.length > 0 && (
        <Card>
          <SectionHeader title="Reporting Term" />
          <View style={styles.chips}>
            {terms.map((item: any) => (
              <TouchableOpacity
                key={item.id}
                style={[styles.chip, selectedTermId === item.id && styles.chipActive]}
                onPress={() => {
                  if (selectedTermId === Number(item.id)) return;
                  setLoading(true);
                  fetchReport(Number(item.id));
                }}
              >
                <Text style={[styles.chipText, selectedTermId === Number(item.id) && styles.chipTextActive]}>
                  {item.name} · {item.academic_year}{item.is_current ? ' (current)' : ''}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </Card>
      )}

      <Card>
        <SectionHeader title={term?.name ?? 'Term Report'} />
        <RowItem label="Academic Year" value={term?.academic_year ?? '—'} />
        <RowItem label="Subjects with scores" value={summary.subject_count ?? scores.length} />
        <RowItem label="Total Score" value={summary.total_score ?? 'Not entered'} />
        <RowItem label="Average" value={summary.average == null ? 'Not entered' : `${summary.average}%`} />
        {summary.overall_position != null && summary.class_size != null
          ? <RowItem label="Class Position" value={`${summary.overall_position} of ${summary.class_size}`} />
          : null}
      </Card>

      {subjectOnlyScope && (
        <Card>
          <Text style={styles.scopeNote}>This report shows only subjects covered by your approved class/subject assignments. Attendance and class-level remarks are available to the approved class teacher.</Text>
        </Card>
      )}

      {hasClassContext && (
        <Card>
          <SectionHeader title="Attendance" />
          <RowItem label="Days Opened" value={Number(attendance?.days_opened) > 0 ? attendance.days_opened : '—'} />
          <RowItem label="Days Present" value={attendance?.days_present ?? '—'} />
        </Card>
      )}

      <Card>
        <SectionHeader title="Subject Scores" />
        {scores.length === 0 ? <Empty message="No subject score records are available for this reporting period." /> : (
          <>
            <View style={styles.tableHeader}>
              {['Subject', 'CA 1', 'CA 2', 'Exam', 'Total', 'Grade'].map(label => (
                <Text key={label} style={[styles.th, label === 'Subject' && { flex: 2 }]}>{label}</Text>
              ))}
            </View>
            {scores.map((score: any) => (
              <View key={score.subject_id}>
                <View style={styles.tableRow}>
                  <Text style={[styles.td, { flex: 2 }]} numberOfLines={1}>{score.subject_name}</Text>
                  <Text style={styles.td}>{score.ca1 ?? '—'}</Text>
                  <Text style={styles.td}>{score.ca2 ?? '—'}</Text>
                  <Text style={styles.td}>{score.exam ?? '—'}</Text>
                  <Text style={[styles.td, { fontWeight: '700' }]}>{score.total ?? '—'}</Text>
                  <GradePill grade={score.grade} />
                </View>
                {score.teacher_remark?.trim() ? (
                  <Text style={styles.subjectRemark}>Subject teacher: {score.teacher_remark}</Text>
                ) : null}
              </View>
            ))}
          </>
        )}
      </Card>

      {hasClassContext && (
        <Card>
          <SectionHeader title="Class Report Remarks" />
          <RowItem label="Class Teacher" value={class_record.class_teacher_remark || 'No remark entered'} />
          <RowItem label="Head / Principal" value={class_record.admin_remark || 'No remark entered'} />
        </Card>
      )}

      <Btn
        label="View Session Report"
        variant="outline"
        onPress={() => navigation.navigate('TeacherSessionReport', {
          studentId,
          academic_year: term?.academic_year,
        })}
        style={{ marginBottom: Spacing.xl }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, padding: Spacing.sm },
  errorWrap: { flex: 1, justifyContent: 'center', backgroundColor: Colors.background, padding: Spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: Colors.border, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { color: Colors.text, fontSize: Fonts.sizes.xs },
  chipTextActive: { color: Colors.white, fontWeight: '700' },
  tableHeader: { flexDirection: 'row', backgroundColor: Colors.primary + '15', borderRadius: 4, padding: 4, marginBottom: 2 },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: Colors.border },
  th: { flex: 1, fontSize: Fonts.sizes.xs, fontWeight: '700', color: Colors.primary, textAlign: 'center' },
  td: { flex: 1, fontSize: Fonts.sizes.xs, color: Colors.text, textAlign: 'center' },
  subjectRemark: { color: Colors.textSub, fontSize: Fonts.sizes.xs, paddingHorizontal: 8, paddingVertical: 5 },
  scopeNote: { color: Colors.textSub, fontSize: Fonts.sizes.xs, lineHeight: 18 },
});
