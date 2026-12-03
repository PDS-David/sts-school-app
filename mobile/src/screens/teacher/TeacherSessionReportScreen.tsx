import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity } from 'react-native';
import api from '../../api/client';
import { Card, Btn, Loader, Empty, GradePill, RowItem, SectionHeader, Badge } from '../../components/UI';
import { Colors, Spacing, Fonts } from '../../theme';
import { useAuth } from '../../api/AuthContext';

export default function TeacherSessionReportScreen({ route }: any) {
  const { studentId, academic_year: academicYearParam } = route.params as { studentId: string; academic_year?: string };
  const { user } = useAuth();
  const [report, setReport] = useState<any>(null);
  const [academicYears, setAcademicYears] = useState<string[]>([]);
  const [selectedYear, setSelectedYear] = useState<string | null>(academicYearParam ?? null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchReport = async (yearOverride?: string) => {
    setError('');
    try {
      const year = yearOverride ?? selectedYear ?? academicYearParam;
      const qs = year ? `?academic_year=${encodeURIComponent(year)}` : '';
      const { data } = await api.get(`/scores/session-report/${studentId}${qs}`);
      setReport(data);
      if (data.academic_year) setSelectedYear(String(data.academic_year));
      try {
        const { data: termData } = await api.get('/academic/terms', {
          params: { school_code: data.student?.school_code ?? user?.school_code },
        });
        const years: string[] = Array.from(new Set<string>(
          (termData.terms ?? []).map((term: any) => String(term.academic_year)),
        )).sort().reverse();
        setAcademicYears(years);
      } catch {
        setAcademicYears([]);
      }
    } catch (e: any) {
      setError(e?.response?.data?.error ?? 'Could not load this session report.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setSelectedYear(academicYearParam ?? null);
    fetchReport(academicYearParam ?? '');
  }, [studentId, academicYearParam]);

  if (loading) return <Loader />;
  if (error) return (
    <View style={styles.errorWrap}>
      <Empty message={error} />
      <Btn label="Retry session report" variant="outline" onPress={() => { setLoading(true); fetchReport(); }} />
    </View>
  );
  if (!report?.student) return <Empty message="No session report available." />;

  const { student, academic_year, terms = [], terms_present, is_complete_session, subjects = [], attendance, summary = {} } = report;
  const hasAttendance = !!attendance && (attendance.days_opened != null || attendance.days_present != null);
  const subjectOnlyScope = !!attendance && attendance.days_opened == null && attendance.days_present == null;

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchReport(selectedYear ?? undefined); }} />}
    >
      <Card>
        <SectionHeader
          title={`${student.full_name} — ${academic_year}`}
          right={is_complete_session ? <Badge label="Complete" color={Colors.success} /> : <Badge label="In progress" color="#F0B429" />}
        />
        <RowItem label="Class" value={student.class_name ?? '—'} />
        <RowItem label="Terms Recorded" value={`${terms_present} / 3`} />
        <RowItem label="Subjects with scores" value={summary.subject_count ?? 0} />
        <RowItem label="Subjects expected" value={summary.expected_subject_count ?? subjects.length} />
        <RowItem label="Session Grand Total" value={summary.grand_total ?? '—'} />
        <RowItem label="Session Average" value={summary.grand_average == null ? '—' : `${summary.grand_average}%`} />
      </Card>

      {subjectOnlyScope && (
        <Card>
          <Text style={styles.pendingText}>Session completeness and totals here cover only subjects in your approved assignments. Class-level attendance remains with the approved class teacher.</Text>
        </Card>
      )}

      {user?.role === 'teacher' && academicYears.length > 0 && (
        <Card>
          <SectionHeader title="Reporting Session" />
          <View style={styles.chips}>
            {academicYears.map(year => (
              <TouchableOpacity
                key={year}
                style={[styles.chip, selectedYear === year && styles.chipActive]}
                onPress={() => {
                  if (selectedYear === year) return;
                  setLoading(true);
                  fetchReport(year);
                }}
              >
                <Text style={[styles.chipText, selectedYear === year && styles.chipTextActive]}>{year}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Card>
      )}

      {!is_complete_session && (
        <Card style={{ backgroundColor: '#FFF7E6', borderColor: '#F0B429', borderWidth: 1 }}>
          <Text style={styles.pendingText}>
            Session in progress — {terms_present} of 3 terms have scores recorded. The totals below are provisional.
          </Text>
        </Card>
      )}

      {hasAttendance && (
        <Card>
          <SectionHeader title="Session Attendance" />
          <RowItem label="Days Opened" value={attendance?.days_opened ?? '—'} />
          <RowItem label="Days Present" value={attendance?.days_present ?? '—'} />
        </Card>
      )}

      <Card>
        <SectionHeader title="Session Subject Collation" />
        {subjects.length === 0 ? <Empty message="No subjects are available in this reporting scope." /> : (
          <>
            <View style={styles.tableHeader}>
              {['Subject', ...terms.map((term: any) => term.name.replace(' Term', '')), 'Total', 'Average', 'Grade'].map((label, index) => (
                <Text key={index} style={[styles.th, index === 0 && { flex: 2 }]}>{label}</Text>
              ))}
            </View>
            {subjects.map((subject: any) => (
              <View key={subject.subject_id} style={styles.tableRow}>
                <Text style={[styles.td, { flex: 2 }]} numberOfLines={1}>{subject.subject_name}</Text>
                {subject.term_scores.map((score: any) => (
                  <Text key={score.term_id} style={styles.td}>{score.total ?? '—'}</Text>
                ))}
                <Text style={[styles.td, { fontWeight: '700' }]}>{subject.session_total ?? '—'}</Text>
                <Text style={styles.td}>{subject.session_average ?? '—'}</Text>
                {subject.session_grade ? <GradePill grade={subject.session_grade} /> : <Text style={styles.td}>—</Text>}
              </View>
            ))}
          </>
        )}
      </Card>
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
  pendingText: { color: Colors.text, fontSize: Fonts.sizes.xs, lineHeight: 18 },
});
