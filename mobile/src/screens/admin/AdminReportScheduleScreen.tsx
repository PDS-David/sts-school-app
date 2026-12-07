import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import api from '../../api/client';
import { useAdminSchool } from '../../api/AdminSchoolContext';
import { AppHeader } from '../../components/AppHeader';
import { Btn, Card, Empty, Loader } from '../../components/UI';
import { Colors, Fonts, Spacing } from '../../theme';

type Term = { id: number; name: string; academic_year: string; is_current?: boolean };
type Assignment = {
  teacher_id: string; teacher_name: string; teacher_username: string; class_name: string;
  submission_status: 'submitted' | 'accepted' | 'returned' | null;
  submitted_at: string | null; review_note: string | null;
};

export default function AdminReportScheduleScreen() {
  const { selectedSchoolCode } = useAdminSchool();
  const [terms, setTerms] = useState<Term[]>([]);
  const [termId, setTermId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!selectedSchoolCode) { setTerms([]); setAssignments([]); setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const { data } = await api.get('/academic/terms', { params: { school_code: selectedSchoolCode } });
      const next: Term[] = Array.isArray(data?.terms) ? data.terms : [];
      setTerms(next);
      const selected = next.find(t => String(t.id) === termId) ?? next.find(t => t.is_current) ?? next[0];
      if (!selected) { setTermId(''); setAssignments([]); setSummary(null); return; }
      setTermId(String(selected.id));
      const result = await api.get('/report-submissions/schedule', {
        params: { school_code: selectedSchoolCode, term_id: selected.id },
      });
      setAssignments(Array.isArray(result.data?.assignments) ? result.data.assignments : []);
      setSummary(result.data?.summary ?? null);
      setDueDate(result.data?.due_at ? String(result.data.due_at).slice(0, 10) : '');
    } catch (e: any) {
      setError(e?.response?.data?.error ?? 'Could not load the reporting schedule. Check your school selection and retry.');
    } finally { setLoading(false); }
  }, [selectedSchoolCode, termId]);

  useEffect(() => { void load(); }, [load]);

  const selectTerm = async (value: string) => {
    setTermId(value);
    setError('');
    setNotice('');
    if (!selectedSchoolCode || !value) return;
    try {
      const { data } = await api.get('/report-submissions/schedule', {
        params: { school_code: selectedSchoolCode, term_id: Number(value) },
      });
      setAssignments(Array.isArray(data?.assignments) ? data.assignments : []);
      setSummary(data?.summary ?? null);
      setDueDate(data?.due_at ? String(data.due_at).slice(0, 10) : '');
    } catch (e: any) { setError(e?.response?.data?.error ?? 'Could not load this term schedule.'); }
  };

  const saveDeadline = async () => {
    if (!selectedSchoolCode || !termId) return;
    if (dueDate && !/^\\d{4}-\\d{2}-\\d{2}$/.test(dueDate)) {
      setError('Enter the deadline as YYYY-MM-DD, for example 2026-12-18.');
      return;
    }
    setSaving(true); setError(''); setNotice('');
    try {
      await api.put('/report-submissions/schedule', {
        school_code: selectedSchoolCode, term_id: Number(termId), due_at: dueDate || null,
      });
      await load();
      setNotice(dueDate ? 'Reporting deadline saved. Teachers will see the deadline in their report-submission screen.' : 'Reporting deadline cleared.');
    } catch (e: any) { setError(e?.response?.data?.error ?? 'Could not save the reporting deadline.'); }
    finally { setSaving(false); }
  };

  if (loading) return <Loader />;
  const outstanding = assignments.filter(a => !a.submission_status || a.submission_status === 'returned');
  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <AppHeader title="Teacher Reporting Schedule" subtitle="Administrator-managed · No Principal action required" />
      <ScrollView contentContainerStyle={{ padding: Spacing.md }}>
        {!selectedSchoolCode && <Empty message="Select a school before managing its reporting schedule." />}
        {!!error && <Card><Text accessibilityRole="alert" style={{ color: Colors.error }}>{error}</Text><Btn label="Retry" variant="outline" onPress={() => load()} /></Card>}
        {!!notice && <Card><Text style={{ color: Colors.success }}>{notice}</Text></Card>}
        {!!selectedSchoolCode && <>
          <Card>
            <Text style={{ color: Colors.text, fontWeight: '800', fontSize: Fonts.sizes.md }}>Submission deadline</Text>
            <Text style={{ color: Colors.textSub, marginTop: 5 }}>Set one deadline for the selected school term. Leave blank to clear it.</Text>
            <Picker selectedValue={termId} onValueChange={selectTerm}>
              {terms.map(term => <Picker.Item key={term.id} label={term.name + ' · ' + term.academic_year} value={String(term.id)} />)}
            </Picker>
            <Text style={{ color: Colors.textSub, fontWeight: '700', marginTop: Spacing.sm }}>Due date (YYYY-MM-DD)</Text>
            <TextInput value={dueDate} onChangeText={setDueDate} placeholder="2026-12-18" keyboardType="numbers-and-punctuation"
              style={{ borderWidth: 1, borderColor: Colors.border, borderRadius: 8, padding: 12, color: Colors.text, marginTop: 6 }} />
            <Btn label={saving ? 'Saving…' : 'Save deadline'} onPress={saveDeadline} disabled={saving || !termId} style={{ marginTop: Spacing.sm }} />
          </Card>
          {!!summary && <Card>
            <Text style={{ color: Colors.text, fontWeight: '800', fontSize: Fonts.sizes.md }}>Submission progress</Text>
            <Text style={{ color: Colors.textSub, marginTop: 6 }}>Expected: {summary.expected} · Accepted: {summary.accepted} · Awaiting review: {summary.awaiting_review} · Returned: {summary.returned} · Outstanding: {summary.outstanding}</Text>
          </Card>}
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800', marginVertical: Spacing.sm }}>Outstanding and returned reports ({outstanding.length})</Text>
          {outstanding.length === 0 && <Empty message="All approved teacher/class allocations have submitted reports or been accepted." />}
          {outstanding.map((item, index) => <Card key={item.teacher_id + ':' + item.class_name} style={{ marginBottom: Spacing.sm }}>
            <Text style={{ color: Colors.text, fontWeight: '800' }}>{item.class_name} · {item.teacher_name}</Text>
            <Text style={{ color: Colors.textSub, marginTop: 4 }}>{item.teacher_username}</Text>
            <Text style={{ color: item.submission_status === 'returned' ? Colors.error : Colors.warning, marginTop: 5, fontWeight: '700' }}>
              {item.submission_status === 'returned' ? 'Returned — correction required' : 'Not yet submitted'}
            </Text>
            {!!item.review_note && <Text style={{ color: Colors.textSub, marginTop: 4 }}>Review note: {item.review_note}</Text>}
          </Card>)}
          <Btn label="Refresh schedule" variant="outline" onPress={() => load()} />
        </>}
      </ScrollView>
    </View>
  );
}
