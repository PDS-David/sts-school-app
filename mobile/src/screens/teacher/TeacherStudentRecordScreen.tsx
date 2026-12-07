import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/client';
import { useAuth } from '../../api/AuthContext';
import { Card, Btn, Empty, Loader, GradePill } from '../../components/UI';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Colors, Fonts, Spacing } from '../../theme';

type Progression = {
  current_class: string;
  previous_class: string | null;
  next_class: string | null;
  promote_requires_admin: boolean;
  can_promote: boolean;
  can_demote: boolean;
  can_retain: boolean;
};
type RosterAction = 'promote' | 'demote' | 'retain';

export default function TeacherStudentRecordScreen({ route, navigation }: any) {
  const { studentId } = route.params as { studentId: string };
  const { user } = useAuth();
  const [student, setStudent] = useState<any>(null);
  const [report, setReport] = useState<any>(null);
  const [terms, setTerms] = useState<any[]>([]);
  const [termId, setTermId] = useState<number | ''>('');
  const [progression, setProgression] = useState<Progression | null>(null);
  const [progressionError, setProgressionError] = useState('');
  const [rosterDecision, setRosterDecision] = useState<string | null>(null);
  const [rosterProgressionSaved, setRosterProgressionSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [confirmAction, setConfirmAction] = useState<RosterAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string; goBack?: boolean } | null>(null);

  const fetchReport = useCallback(async (selectedTerm?: number) => {
    const url = selectedTerm
      ? `/scores/report/${studentId}?term_id=${selectedTerm}`
      : `/scores/report/${studentId}`;
    const { data } = await api.get(url);
    setReport(data);
    if (data.term?.id) setTermId(Number(data.term.id));
  }, [studentId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [studentResponse, reportResponse] = await Promise.all([
        api.get(`/students/${studentId}`),
        api.get(`/scores/report/${studentId}`),
      ]);
      const nextStudent = studentResponse.data.student;
      setStudent(nextStudent);
      setReport(reportResponse.data);
      if (reportResponse.data.term?.id) setTermId(Number(reportResponse.data.term.id));

      const [termsResult, progressionResult, rosterResult] = await Promise.allSettled([
        api.get('/academic/terms'),
        api.get(`/students/${studentId}/progression-options`),
        api.get('/students', { params: { class_name: nextStudent.class_name } }),
      ]);
      if (termsResult.status === 'fulfilled') {
        const available = termsResult.value.data.terms ?? [];
        setTerms(available);
        const current = available.find((term: any) => term.is_current) ?? available[0];
        if (current && !reportResponse.data.term?.id) setTermId(Number(current.id));
      } else {
        setTerms([]);
      }
      setProgression(progressionResult.status === 'fulfilled' ? progressionResult.value.data : null);
      setProgressionError(progressionResult.status === 'rejected' && reportResponse.data.report_scope === 'class_teacher'
        ? 'Could not load the configured progression destinations. Retry before making a decision.' : '');
      if (rosterResult.status === 'fulfilled') {
        const row = (rosterResult.value.data.students ?? []).find((item: any) => item.id === studentId);
        setRosterDecision(row?.roster_decision ?? null);
        setRosterProgressionSaved(!!row?.roster_progression_saved || !!row?.roster_decision);
      } else {
        setRosterDecision(null);
        setRosterProgressionSaved(false);
      }
    } catch (e: any) {
      setError(e?.response?.data?.error ?? 'Could not load this student record. Check your connection and retry.');
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    void load();
    const unsubscribe = navigation.addListener?.('focus', () => { void load(); });
    return () => { if (typeof unsubscribe === 'function') unsubscribe(); };
  }, [load, navigation, retry]);

  const selectTerm = async (value: number) => {
    setTermId(value);
    setError('');
    try {
      await fetchReport(value);
    } catch (e: any) {
      setError(e?.response?.data?.error ?? 'Could not load the selected reporting period.');
    }
  };

  const classTeacherScope = user?.role === 'teacher' && report?.report_scope === 'class_teacher';
  const subjectScope = user?.role === 'teacher' && report?.report_scope === 'subject_only';

  const confirmText = (action: RosterAction) => {
    if (!progression) return '';
    if (action === 'retain') return `Retain ${student.full_name} in ${progression.current_class} for the next academic progression cycle?`;
    const destination = action === 'promote' ? progression.next_class : progression.previous_class;
    return `${action === 'promote' ? 'Promote' : 'Demote'} ${student.full_name} from ${progression.current_class} to ${destination}? This changes the active physical report roster and preserves the student's historical academic records.`;
  };

  const runProgression = async () => {
    if (!confirmAction || !progression || busy) return;
    const action = confirmAction;
    // Close the confirmation immediately so a rapid second tap cannot submit
    // another progression request before React has rendered the busy state.
    setConfirmAction(null);
    setBusy(true);
    try {
      const { data } = await api.post(`/students/${studentId}/promotion`, {
        action,
        expected_class_name: progression.current_class,
      });
      setNotice({
        title: action === 'promote' ? 'Student promoted' : action === 'demote' ? 'Student demoted' : 'Student retained',
        message: action === 'retain'
          ? `${student.full_name} remains in ${data.class_name ?? progression.current_class}.`
          : `${student.full_name} moved from ${data.from_class} to ${data.to_class}. The destination class roster will include the student on its next refresh.`,
        goBack: action !== 'retain',
      });
      if (action === 'retain') { setRosterDecision('retain'); setRosterProgressionSaved(true); }
    } catch (e: any) {
      setConfirmAction(null);
      setNotice({
        title: 'Progression was not saved',
        message: e?.response?.data?.error ?? 'The connection failed. Refresh the student record before trying again.',
      });
      if (e?.response?.status === 409) void load();
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loader />;
  if (error && !student) return (
    <View style={{ flex: 1, justifyContent: 'center', padding: Spacing.md, backgroundColor: Colors.background }}>
      <Empty message={error} />
      <Btn label="Retry student record" variant="outline" onPress={() => setRetry(value => value + 1)} />
    </View>
  );
  if (!student) return <Empty message="Student record is unavailable." />;

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <ScrollView contentContainerStyle={{ padding: Spacing.md, paddingBottom: Spacing.xl }}>
        <Card style={{ marginBottom: Spacing.md }}>
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.lg, fontWeight: '800' }}>{student.full_name}</Text>
          <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm, marginTop: 5 }}>Admission No: {student.admission_number || 'Not recorded'}</Text>
          <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm, marginTop: 3 }}>Current class: {student.class_name}</Text>
          {subjectScope && <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: Spacing.sm }}>Subject-teacher access: only records for your approved subjects are shown or editable.</Text>}
        </Card>

        {classTeacherScope && (
          <Card style={{ marginBottom: Spacing.md }}>
            <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800', marginBottom: Spacing.xs }}>Class progression</Text>
            {progressionError ? <>
              <Text style={{ color: Colors.error, fontSize: Fonts.sizes.sm, marginBottom: Spacing.sm }}>{progressionError}</Text>
              <Btn label="Retry progression preview" variant="outline" onPress={() => setRetry(value => value + 1)} />
            </> : progression ? <>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm, marginBottom: Spacing.sm }}>Current class: {progression.current_class}</Text>
            {!!rosterDecision && <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginBottom: Spacing.sm }}>Latest decision this academic year: {rosterDecision === 'promoted_in' ? 'promoted into this class' : rosterDecision === 'retain' ? 'retained' : rosterDecision === 'promote' ? 'promoted' : rosterDecision === 'demote' ? 'demoted' : rosterDecision}. You can still promote, demote or retain this student.</Text>}
            {!rosterDecision && rosterProgressionSaved && <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginBottom: Spacing.sm }}>A demotion movement has been saved. You can still promote, demote or retain this student.</Text>}
            {progression.can_promote && progression.next_class && (
              <Btn label={`Promote to ${progression.next_class}`} onPress={() => setConfirmAction('promote')} style={{ marginBottom: Spacing.xs }} />
            )}
            {progression.promote_requires_admin && progression.next_class && (
              <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginBottom: Spacing.sm }}>Proposed next class: {progression.next_class}. This transition crosses the school boundary and must be completed by an administrator.</Text>
            )}
            {progression.can_demote && progression.previous_class && (
              <Btn label={`Demote to ${progression.previous_class}`} variant="outline" onPress={() => setConfirmAction('demote')} style={{ marginBottom: Spacing.xs }} />
            )}
            {progression.can_retain && rosterDecision !== 'retain' && (
              <Btn label={`Retain in ${progression.current_class}`} variant="outline" onPress={() => setConfirmAction('retain')} />
            )}
            {!progression.can_promote && !progression.can_demote && !progression.promote_requires_admin && (
              <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>No adjacent class transition is configured for this class.</Text>
            )}
            </> : <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm }}>Progression options are unavailable for this student.</Text>}
          </Card>
        )}

        <>
        {rosterProgressionSaved ? <Card style={{ marginBottom: Spacing.md }}>
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800', marginBottom: Spacing.sm }}>Enter or correct this student's records</Text>
          <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, lineHeight: 18, marginBottom: Spacing.sm }}>
            Each form opens with this student and class preselected. You can still change the selection where your approved assignment allows it; the server independently enforces class and subject permissions.
          </Text>
          <ActionRow label="CA and examination marks" icon="create-outline" onPress={() => navigation.navigate('ScoreEntry', { studentId, className: student.class_name })} />
          <ActionRow label="Subject remarks" icon="chatbubble-outline" onPress={() => navigation.navigate('SubjectRemarks', { studentId, className: student.class_name })} />
          {classTeacherScope && <>
            <ActionRow label="Attendance" icon="calendar-outline" onPress={() => navigation.navigate('Attendance', { studentId, className: student.class_name })} />
            <ActionRow label="Class teacher remarks" icon="chatbox-ellipses-outline" onPress={() => navigation.navigate('ReportRemarks', { studentId, className: student.class_name })} />
          </>}
        </Card> : <Card style={{ marginBottom: Spacing.md }}>
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800', marginBottom: Spacing.xs }}>Confirm this student's placement first</Text>
          <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm, lineHeight: 19 }}>
            The class teacher must promote, demote or retain this student for the current academic year before any teacher can enter attendance, marks or remarks. This is a required once-per-academic-year step. Once the placement is confirmed, the record-entry tools will become available.
          </Text>
          {!classTeacherScope && <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: Spacing.sm }}>Please ask the class teacher to complete the placement confirmation.</Text>}
          <Btn label="Refresh placement status" variant="outline" onPress={() => setRetry(value => value + 1)} style={{ marginTop: Spacing.sm }} />
        </Card>}

        <Card style={{ marginBottom: Spacing.md }}>
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800', marginBottom: Spacing.sm }}>Academic record</Text>
          {terms.length > 0 && (
            <View style={{ borderWidth: 1, borderColor: Colors.border, borderRadius: 8, marginBottom: Spacing.sm }}>
              <Picker selectedValue={termId} onValueChange={value => { void selectTerm(Number(value)); }} accessibilityLabel="Select academic term">
                {terms.map(term => <Picker.Item key={term.id} label={`${term.name} · ${term.academic_year}`} value={Number(term.id)} />)}
              </Picker>
            </View>
          )}
          {error ? <Text accessibilityRole="alert" style={{ color: Colors.error, marginBottom: Spacing.sm }}>{error}</Text> : null}
          {report ? <>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginBottom: Spacing.sm }}>{report.term?.name ?? 'Current reporting period'} · {report.term?.academic_year ?? 'Academic year unavailable'}</Text>
            <Text style={{ color: Colors.text, fontWeight: '700', marginBottom: Spacing.xs }}>Subject scores</Text>
            {report.scores?.length ? report.scores.map((score: any) => (
              <View key={score.subject_id} style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: Colors.border, paddingVertical: Spacing.sm, gap: 5 }}>
                <View style={{ flex: 1.5 }}>
                  <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700' }}>{score.subject_name}</Text>
                  {!!score.teacher_remark && <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>{score.teacher_remark}</Text>}
                </View>
                <Text style={{ color: Colors.text, fontSize: Fonts.sizes.xs }}>CA1 {score.ca1 ?? '—'}</Text>
                <Text style={{ color: Colors.text, fontSize: Fonts.sizes.xs }}>CA2 {score.ca2 ?? '—'}</Text>
                <Text style={{ color: Colors.text, fontSize: Fonts.sizes.xs }}>Exam {score.exam ?? '—'}</Text>
                <Text style={{ color: Colors.text, fontSize: Fonts.sizes.xs, fontWeight: '700' }}>Total {score.total ?? '—'}</Text>
                <GradePill grade={score.grade ?? '—'} />
              </View>
            )) : <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm }}>No marks recorded for this term yet.</Text>}
            {classTeacherScope && <>
              <View style={{ borderTopWidth: 1, borderTopColor: Colors.border, marginTop: Spacing.sm, paddingTop: Spacing.sm }}>
                <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>Attendance: {report.attendance?.days_present ?? 0} present out of {report.attendance?.days_opened ?? 0} days opened</Text>
                <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: 5 }}>Class teacher remark: {report.class_record?.class_teacher_remark || 'Not entered'}</Text>
                <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: 5 }}>Head / principal remark (view only): {report.class_record?.admin_remark || 'Not entered'}</Text>
              </View>
            </>}
            {report.summary && <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700', marginTop: Spacing.sm }}>Average: {report.summary.average == null ? 'Not available' : `${report.summary.average}%`}</Text>}
          </> : <Text style={{ color: Colors.textSub }}>No report data is available.</Text>}
        </Card>


        </>
      </ScrollView>

      {confirmAction && progression && (
        <ConfirmDialog
          visible
          title={confirmAction === 'promote' ? 'Confirm promotion' : confirmAction === 'demote' ? 'Confirm demotion' : 'Confirm retention'}
          message={confirmText(confirmAction)}
          confirmLabel={confirmAction === 'promote' ? 'Promote' : confirmAction === 'demote' ? 'Demote' : 'Retain'}
          destructive={confirmAction === 'demote'}
          onConfirm={runProgression}
          onCancel={() => setConfirmAction(null)}
        />
      )}
      {notice && (
        <ConfirmDialog
          visible
          title={notice.title}
          message={notice.message}
          hideCancel
          onConfirm={() => {
            const goBack = notice.goBack;
            setNotice(null);
            if (goBack) navigation.goBack();
            else void load();
          }}
          onCancel={() => {
            const goBack = notice.goBack;
            setNotice(null);
            if (goBack) navigation.goBack();
            else void load();
          }}
        />
      )}
      {busy && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#00000010', justifyContent: 'center', alignItems: 'center' }}><Loader /></View>}
    </View>
  );
}

function ActionRow({ label, icon, onPress }: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.75}
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.sm, borderTopWidth: 1, borderTopColor: Colors.border, gap: Spacing.sm }}>
      <Ionicons name={icon} size={20} color={Colors.primary} />
      <Text style={{ flex: 1, color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700' }}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={Colors.textSub} />
    </TouchableOpacity>
  );
}
