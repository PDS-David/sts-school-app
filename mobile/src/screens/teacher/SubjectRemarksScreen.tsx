import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, ScrollView, StyleSheet } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import api from '../../api/client';
import { Card, Btn, Loader, Empty } from '../../components/UI';
import { PageContainer } from '../../components/layout';
import { Colors, Spacing, Fonts, Radius } from '../../theme';
import {
  applySaveOutcome, buildRemarkRows, isRemarkDirty, saveSubjectRemark, MAX_REMARK_LENGTH,
  type RemarkRow, type SaveOutcome,
} from '../../utils/subjectRemarks';
import { startTeacherSubjectsLoad } from '../../utils/teacherSubjectLoading';

export default function SubjectRemarksScreen({ route }: any) {
  const selectedStudentId = typeof route?.params?.studentId === 'string' ? route.params.studentId : null;
  const requestedClassName = typeof route?.params?.className === 'string' ? route.params.className : null;
  const [classes, setClasses] = useState<string[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [terms, setTerms] = useState<any[]>([]);
  const [selClass, setSelClass] = useState('');
  const [selSub, setSelSub] = useState<number | ''>('');
  const [selTerm, setSelTerm] = useState<number | ''>('');
  const [rows, setRows] = useState<RemarkRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [rowsLoading, setRowsLoading] = useState(false);
  const [setupError, setSetupError] = useState('');
  const [subjectError, setSubjectError] = useState('');
  const [rowsError, setRowsError] = useState('');
  const [retry, setRetry] = useState(0);
  const [subjectRetry, setSubjectRetry] = useState(0);
  const [rowsRetry, setRowsRetry] = useState(0);
  const [savingId, setSavingId] = useState('');
  const [outcomes, setOutcomes] = useState<Record<string, SaveOutcome>>({});

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setSetupError('');
    Promise.all([api.get('/academic/classes'), api.get('/academic/terms')])
      .then(([c, t]) => {
        if (cancelled) return;
        const names: string[] = [...new Set<string>((c.data.classes ?? []).map((x: any) => String(x.name)))].sort();
        setClasses(names);
        setSelClass(requestedClassName && names.includes(requestedClassName) ? requestedClassName : (names[0] ?? ''));
        setTerms(t.data.terms ?? []);
        const cur = (t.data.terms ?? []).find((x: any) => x.is_current) ?? (t.data.terms ?? [])[0];
        setSelTerm(cur?.id ?? '');
      })
      .catch(() => { if (!cancelled) setSetupError('Could not load your classes and terms. Check your connection and try again.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [retry, requestedClassName]);

  // Subject loading has its own error and retry path; it never reloads setup data.
  useEffect(() => {
    setSubjectError('');
    if (!selClass) {
      setSubjects([]);
      setSelSub('');
      return;
    }
    return startTeacherSubjectsLoad(
      api,
      selClass,
      nextSubjects => {
        setSubjects(nextSubjects);
        setSelSub(current => nextSubjects.some(subject => subject.id === current)
          ? current
          : (nextSubjects[0]?.id ?? ''));
        setSubjectError('');
      },
      message => setSubjectError(message),
    );
  }, [selClass, subjectRetry]);

  // Retrieval: existing marks and remarks for the selected class, subject and term.
  useEffect(() => {
    setOutcomes({});
    if (!selClass || !selSub || !selTerm) { setRows([]); return; }
    let cancelled = false;
    setRowsLoading(true);
    setRowsError('');
    setRows([]);
    api.get('/scores/remarks', { params: { class_name: selClass, subject_id: selSub, term_id: selTerm } })
      .then(({ data }) => {
        if (cancelled) return;
        const loadedRows = buildRemarkRows(data.scores ?? []);
        setRows(selectedStudentId ? loadedRows.filter(row => row.student_id === selectedStudentId) : loadedRows);
      })
      .catch((e: any) => { if (!cancelled) setRowsError(e?.response?.data?.error ?? 'Could not load saved remarks. Retry before editing.'); })
      .finally(() => { if (!cancelled) setRowsLoading(false); });
    return () => { cancelled = true; };
  }, [selClass, selSub, selTerm, rowsRetry, selectedStudentId]);

  const save = async (row: RemarkRow) => {
    if (savingId || !selSub || !selTerm || !isRemarkDirty(row)) return;
    setSavingId(row.student_id);
    setOutcomes(o => { const { [row.student_id]: _drop, ...rest } = o; return rest; });
    const outcome = await saveSubjectRemark(api, {
      student_id: row.student_id, subject_id: Number(selSub), term_id: Number(selTerm), teacher_remark: row.draft,
    });
    setRows(current => applySaveOutcome(current, row.student_id, outcome));
    setOutcomes(o => ({ ...o, [row.student_id]: outcome }));
    setSavingId('');
  };

  if (loading) return <Loader />;
  if (setupError && !classes.length) return (
    <PageContainer style={{ padding: Spacing.md }}>
      <Empty message={setupError} />
      <Btn label="Retry" variant="outline" onPress={() => setRetry(v => v + 1)} />
    </PageContainer>
  );

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      <PageContainer style={{ padding: Spacing.md }}>
        <Card>
          <Text style={styles.label}>Class</Text>
          <View style={styles.picker}>
            <Picker selectedValue={selClass} onValueChange={v => {
              const nextClass = String(v);
              if (nextClass !== selClass) {
                setSubjects([]);
                setSelSub('');
                setSubjectError('');
                setSelClass(nextClass);
              }
            }} accessibilityLabel="Select class for subject remarks">
              {classes.map(c => <Picker.Item key={c} label={c} value={c} />)}
            </Picker>
          </View>
          <Text style={styles.label}>Subject</Text>
          <View style={styles.picker}>
            <Picker selectedValue={selSub} onValueChange={v => setSelSub(Number(v))}>
              {subjects.map(s => <Picker.Item key={s.id} label={s.name} value={s.id} />)}
            </Picker>
          </View>
          {!!subjectError && (
            <View accessibilityRole="alert" style={{ marginBottom: Spacing.sm }}>
              <Text style={styles.error}>{subjectError}</Text>
              <Btn label="Retry subjects" variant="outline" onPress={() => setSubjectRetry(v => v + 1)} />
            </View>
          )}
          <Text style={styles.label}>Term</Text>
          <View style={styles.picker}>
            <Picker selectedValue={selTerm} onValueChange={v => setSelTerm(Number(v))}>
              {terms.map(t => <Picker.Item key={t.id} label={`${t.name} – ${t.academic_year}`} value={t.id} />)}
            </Picker>
          </View>
          <Text style={styles.hint}>Only the remark is saved here; marks are never changed. Students with no recorded mark yet are not listed.</Text>
        </Card>

        {rowsLoading ? <Loader /> : rowsError ? (
          <Card style={{ marginTop: Spacing.md }}>
            <Text style={styles.error}>{rowsError}</Text>
            <Btn label="Retry loading remarks" variant="outline" onPress={() => setRowsRetry(v => v + 1)} />
          </Card>
        ) : rows.length === 0 ? (
          <Card style={{ marginTop: Spacing.md }}><Empty message="No marks recorded yet for this class, subject and term." /></Card>
        ) : rows.map(row => {
          const outcome = outcomes[row.student_id];
          return (
            <Card key={row.student_id} style={{ marginTop: Spacing.md }}>
              <Text style={styles.name}>{row.name}</Text>
              <TextInput
                value={row.draft}
                onChangeText={v => setRows(cur => cur.map(r => (r.student_id === row.student_id ? { ...r, draft: v } : r)))}
                multiline textAlignVertical="top" style={styles.textArea} maxLength={MAX_REMARK_LENGTH}
                placeholder="Subject remark"
                accessibilityLabel={`${row.name} subject remark`}
              />
              <Btn
                label={savingId === row.student_id ? 'Saving…' : 'Save Remark'}
                onPress={() => save(row)}
                loading={savingId === row.student_id}
                disabled={!!savingId || !isRemarkDirty(row)}
              />
              {outcome?.kind === 'saved' && <Text style={styles.success}>Remark saved successfully.</Text>}
              {outcome?.kind === 'unconfirmed' && <Text style={styles.pending}>{`${outcome.title}. ${outcome.message}`}</Text>}
              {outcome?.kind === 'error' && <Text style={styles.error}>{outcome.message}</Text>}
            </Card>
          );
        })}
      </PageContainer>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  label: { fontSize: Fonts.sizes.sm, color: Colors.text, fontWeight: '700', marginBottom: Spacing.xs, marginTop: Spacing.sm },
  picker: { borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, marginBottom: Spacing.sm, overflow: 'hidden' },
  hint: { fontSize: Fonts.sizes.xs, color: Colors.textSub, marginTop: Spacing.sm },
  name: { fontSize: Fonts.sizes.md, fontWeight: '700', color: Colors.text, marginBottom: Spacing.xs },
  textArea: { minHeight: 80, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: Spacing.sm, color: Colors.text, backgroundColor: Colors.white, marginBottom: Spacing.sm },
  success: { color: '#2E7D32', marginTop: Spacing.sm },
  error: { color: '#C62828', marginTop: Spacing.sm },
  pending: { color: '#E65100', marginTop: Spacing.sm },
});
