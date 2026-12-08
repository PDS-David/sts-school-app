import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, Alert, Modal } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import api from '../../api/client';
import { useAuth } from '../../api/AuthContext';
import { useAdminSchool } from '../../api/AdminSchoolContext';
import { Card, Btn, Loader, Empty } from '../../components/UI';
import { Colors, Spacing, Fonts } from '../../theme';
import { AppHeader } from '../../components/AppHeader';
import { ClassPdfPreview } from '../../components/ClassPdfPreview';
import { SCHOOL_BRAND_TEXT } from '../../schoolBrandText';
import { buildOnDemandClassTermHtml, exportOnDemandClassTermPdf, printReportHtml } from '../../utils/reportPdf';
import { canPrintOrExportReports } from '../../utils/reportAccess';
import {
  classPdfFileName,
  collectClassReports,
  createRunGuard,
  planClassPdf,
  selectionKey,
  statusLabel,
  studentPdfStatus,
  type FailedReport,
} from '../../utils/classTermPdf';

type ClassOption = { id: number; name: string };
type TermOption = { id: number; name: string; academic_year: string; is_current?: boolean };
type StudentCompleteness = {
  student_id: string;
  student_name: string;
  admission_number: string | null;
  is_complete: boolean;
  attendance_recorded: boolean;
  attendance_missing: boolean;
  expected_subject_count: number;
  incomplete_subject_count: number;
  subjects: Array<{ subject_name: string; missing_components: string[]; is_complete: boolean }>;
};
type ActionMode = 'download' | 'print';
type Preview = {
  key: string;
  html: string;
  fileName: string;
  pageCount: number;
  noScoreNames: string[];
  incompleteNames: string[];
};

export default function ClassTermResultsScreen() {
  const { user } = useAuth();
  const { selectedSchoolCode } = useAdminSchool();
  // Class PDFs are an administrator function. Every handler re-checks this, and
  // reportPdf.ts refuses any role outside the print/export policy.
  const isAdmin = user?.role === 'admin' && canPrintOrExportReports(user?.role);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [terms, setTerms] = useState<TermOption[]>([]);
  const [className, setClassName] = useState('');
  const [termId, setTermId] = useState('');
  const [students, setStudents] = useState<StudentCompleteness[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ stage: string; loaded: number; total: number } | null>(null);
  const [failed, setFailed] = useState<FailedReport[]>([]);
  const [actionError, setActionError] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [lastMode, setLastMode] = useState<ActionMode>('download');

  const busyRef = useRef(false);
  const guard = useRef(createRunGuard()).current;
  const currentKey = selectionKey(selectedSchoolCode, className, termId);
  const keyRef = useRef(currentKey);
  keyRef.current = currentKey;

  // A new school, class or term never reuses an earlier preview, file or run.
  useEffect(() => {
    guard.invalidate();
    busyRef.current = false;
    setBusy(false);
    setProgress(null);
    setFailed([]);
    setActionError('');
    setPreview(null);
  }, [currentKey, guard]);

  const loadOptions = useCallback(async () => {
    if (!selectedSchoolCode) return;
    setLoading(true);
    setError('');
    try {
      const [classResponse, termResponse] = await Promise.all([
        api.get('/academic/classes', { params: { school_code: selectedSchoolCode } }),
        api.get('/academic/terms', { params: { school_code: selectedSchoolCode } }),
      ]);
      const nextClasses: ClassOption[] = Array.isArray(classResponse.data?.classes) ? classResponse.data.classes : [];
      const nextTerms: TermOption[] = Array.isArray(termResponse.data?.terms) ? termResponse.data.terms : [];
      setClasses(nextClasses);
      setTerms(nextTerms);
      setClassName(current => nextClasses.some(item => item.name === current) ? current : nextClasses[0]?.name ?? '');
      setTermId(current => nextTerms.some(item => String(item.id) === current)
        ? current
        : String(nextTerms.find(item => item.is_current)?.id ?? nextTerms[0]?.id ?? ''));
    } catch (e: any) {
      setError(e?.response?.data?.error ?? 'Could not load classes or terms.');
    } finally {
      setLoading(false);
    }
  }, [selectedSchoolCode]);

  useEffect(() => { void loadOptions(); }, [loadOptions]);

  const fetchCompleteness = useCallback(async (): Promise<StudentCompleteness[]> => {
    const { data } = await api.get('/admin/class-term-report-completeness', {
      params: { school_code: selectedSchoolCode, class_name: className, term_id: Number(termId) },
    });
    return Array.isArray(data?.students) ? data.students : [];
  }, [selectedSchoolCode, className, termId]);

  const loadCompleteness = useCallback(async () => {
    if (!selectedSchoolCode || !className || !termId) {
      setStudents([]);
      setLoaded(false);
      return;
    }
    const key = selectionKey(selectedSchoolCode, className, termId);
    setLoading(true);
    setError('');
    try {
      const next = await fetchCompleteness();
      if (keyRef.current !== key) return;
      setStudents(next);
      setLoaded(true);
    } catch (e: any) {
      if (keyRef.current !== key) return;
      setError(e?.response?.data?.error ?? 'Could not check class reporting completeness.');
      setStudents([]);
      setLoaded(false);
    } finally {
      if (keyRef.current === key) setLoading(false);
    }
  }, [selectedSchoolCode, className, termId, fetchCompleteness]);

  useEffect(() => { void loadCompleteness(); }, [loadCompleteness]);

  const plan = useMemo(() => planClassPdf(students), [students]);
  const termOption = terms.find(item => String(item.id) === termId);

  /**
   * Every tap: fetch the latest completeness list, then every included student's
   * report, build the HTML on this device and open the preview. Nothing is saved
   * to or reloaded from the server.
   */
  const preparePreview = async (mode: ActionMode) => {
    if (!isAdmin || busyRef.current || !selectedSchoolCode || !className || !termId) return;
    busyRef.current = true;
    setBusy(true);
    setLastMode(mode);
    setFailed([]);
    setActionError('');
    const key = selectionKey(selectedSchoolCode, className, termId);
    const token = guard.start(key);
    const stillCurrent = () => guard.isCurrent(token, keyRef.current);
    try {
      setProgress({ stage: 'Checking the latest records…', loaded: 0, total: 0 });
      const latest = await fetchCompleteness();
      if (!stillCurrent()) return;
      setStudents(latest);
      setLoaded(true);
      const latestPlan = planClassPdf(latest);
      if (!latestPlan.canGenerate) {
        setActionError(latestPlan.disabledReason);
        return;
      }
      const result = await collectClassReports(latestPlan.included, student =>
        api.get('/scores/report/' + student.student_id, { params: { term_id: Number(termId), pdf_gate: true } })
          .then(response => response.data), {
        batchSize: 5,
        isCancelled: () => !stillCurrent(),
        onProgress: (done, total) => { if (stillCurrent()) setProgress({ stage: 'Loading student reports', loaded: done, total }); },
      });
      if (!stillCurrent() || result.status === 'cancelled') return;
      if (result.status === 'failed') {
        setFailed(result.failed);
        return;
      }
      if (!result.reports.length) {
        setActionError('No student in this class has any scores entered for this term, so there is nothing to print or download.');
        return;
      }
      setProgress({ stage: 'Building the class PDF preview…', loaded: result.reports.length, total: result.reports.length });
      const html = await buildOnDemandClassTermHtml(result.reports, user?.role);
      if (!stillCurrent()) return;
      const first = result.reports[0] ?? {};
      const schoolName = SCHOOL_BRAND_TEXT[first?.student?.school_code ?? selectedSchoolCode]?.name ?? selectedSchoolCode;
      const termName = String(first?.term?.name ?? termOption?.name ?? '').trim();
      const session = String(first?.term?.academic_year ?? termOption?.academic_year ?? '').trim();
      const lateNoScoreIds = new Set(result.noScoresAfterFetch.map(item => item.student_id));
      const noScoreNames = [...latestPlan.noScores.map(item => item.student_name), ...result.noScoresAfterFetch.map(item => item.student_name)]
        .sort((a, b) => a.localeCompare(b));
      setPreview({
        key,
        html,
        fileName: classPdfFileName(schoolName, className, termName, session),
        pageCount: result.reports.length,
        noScoreNames,
        incompleteNames: latestPlan.incomplete.filter(item => !lateNoScoreIds.has(item.student_id)).map(item => item.student_name),
      });
    } catch (e: any) {
      if (stillCurrent()) setActionError(e?.response?.data?.error ?? e?.message ?? 'Could not prepare the class PDF.');
    } finally {
      if (stillCurrent() || keyRef.current !== key) {
        busyRef.current = false;
        setBusy(false);
        setProgress(null);
      }
    }
  };

  const runConfirmed = async (mode: ActionMode) => {
    const current = preview;
    if (!isAdmin || !current || busyRef.current) return;
    if (current.key !== keyRef.current) { setPreview(null); return; }
    busyRef.current = true;
    setBusy(true);
    try {
      if (mode === 'download') await exportOnDemandClassTermPdf(current.html, current.fileName, user?.role);
      else await printReportHtml(current.html, user?.role);
    } catch (e: any) {
      Alert.alert(mode === 'download' ? 'Download failed' : 'Print failed', e?.message ?? 'Please try again.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const confirmAction = (mode: ActionMode) => {
    if (!preview) return;
    if (!preview.incompleteNames.length) { void runConfirmed(mode); return; }
    Alert.alert(
      'Incomplete assessments',
      preview.incompleteNames.length + ' student(s) have incomplete assessments or attendance. Their cards will carry the INCOMPLETE notice.\n\n'
        + preview.incompleteNames.join('\n'),
      [
        { text: 'Cancel', style: 'cancel' },
        { text: mode === 'download' ? 'Download anyway' : 'Print anyway', onPress: () => { void runConfirmed(mode); } },
      ],
    );
  };

  const buttonsDisabled = busy || loading || !loaded || !plan.canGenerate;

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <AppHeader title="Class-term results" subtitle="Completeness, class PDF download and print" />
      <ScrollView contentContainerStyle={{ padding: Spacing.md }}>
        {!selectedSchoolCode && <Empty message="Select a school from the school switcher to manage its class-term results." />}
        {!!error && <Card style={{ marginBottom: Spacing.md }}><Text style={{ color: Colors.error, fontSize: Fonts.sizes.sm }}>{error}</Text><Btn label="Retry" variant="outline" onPress={() => { void loadOptions(); void loadCompleteness(); }} /></Card>}

        {!!selectedSchoolCode && <Card style={{ marginBottom: Spacing.md }}>
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700' }}>Class</Text>
          <Picker selectedValue={className} onValueChange={setClassName} enabled={!busy}>
            {classes.map(item => <Picker.Item key={item.id} label={item.name} value={item.name} />)}
          </Picker>
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700' }}>Reporting term</Text>
          <Picker selectedValue={termId} onValueChange={setTermId} enabled={!busy}>
            {terms.map(item => <Picker.Item key={item.id} label={item.name + ' · ' + item.academic_year} value={String(item.id)} />)}
          </Picker>
        </Card>}

        {loading && <Loader />}
        {loaded && <>
          {isAdmin && <Card style={{ marginBottom: Spacing.md }}>
            <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800' }}>Class PDF</Text>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: Spacing.xs }}>
              Each tap loads the latest marks and opens a preview. Check it, then download or print.
            </Text>
            <View style={{ flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.md }}>
              <Btn label="Download class PDF" onPress={() => { void preparePreview('download'); }} disabled={buttonsDisabled} loading={busy && lastMode === 'download'} style={{ flex: 1 }} />
              <Btn label="Print" variant="outline" onPress={() => { void preparePreview('print'); }} disabled={buttonsDisabled} loading={busy && lastMode === 'print'} style={{ flex: 1 }} />
            </View>
            {!plan.canGenerate && <Text style={{ color: Colors.error, fontSize: Fonts.sizes.xs, marginTop: Spacing.sm }}>{plan.disabledReason}</Text>}
            {!!progress && <View style={{ marginTop: Spacing.sm }}>
              <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm }}>
                {progress.stage}{progress.total ? ' ' + progress.loaded + ' of ' + progress.total : ''}
              </Text>
              <Loader />
            </View>}
            {!!actionError && <Text style={{ color: Colors.error, fontSize: Fonts.sizes.sm, marginTop: Spacing.sm }}>{actionError}</Text>}
            {failed.length > 0 && <View style={{ marginTop: Spacing.sm }}>
              <Text style={{ color: Colors.error, fontSize: Fonts.sizes.sm, fontWeight: '700' }}>
                No PDF was produced. These reports could not be loaded:
              </Text>
              {failed.map(item => (
                <Text key={item.student_id} style={{ color: Colors.error, fontSize: Fonts.sizes.xs }}>{item.student_name}: {item.message}</Text>
              ))}
              <Btn label="Retry" variant="outline" onPress={() => { void preparePreview(lastMode); }} disabled={busy} style={{ marginTop: Spacing.sm }} />
            </View>}
          </Card>}
          {!isAdmin && <Card style={{ marginBottom: Spacing.md }}><Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm }}>Only administrators can download or print class PDFs.</Text></Card>}

          <Card style={{ marginBottom: Spacing.md }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800' }}>Reporting completeness</Text>
              <Btn label="Refresh" variant="outline" onPress={() => { void loadCompleteness(); }} disabled={busy} />
            </View>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm, marginTop: Spacing.xs }}>
              {students.length} active students · {plan.completeCount} complete · {plan.incomplete.length} incomplete · {plan.noScores.length} no scores entered
            </Text>
            {plan.noScores.length > 0 && <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: Spacing.xs }}>
              Students with no scores are left out of the class PDF.
            </Text>}
          </Card>
          {plan.included.concat(plan.noScores).map(student => {
            const status = studentPdfStatus(student);
            return (
              <Card key={student.student_id} style={{ marginBottom: Spacing.xs }}>
                <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700' }}>{student.student_name}</Text>
                <Text style={{ color: status === 'complete' ? Colors.success : status === 'no_scores' ? Colors.textSub : Colors.error, fontSize: Fonts.sizes.xs }}>
                  {statusLabel(status)}{status === 'incomplete' ? ' · ' + student.incomplete_subject_count + ' outstanding entered assessments' : ''}
                </Text>
                {student.attendance_missing && <Text style={{ color: Colors.error, fontSize: Fonts.sizes.xs }}>Attendance record missing</Text>}
                {status !== 'no_scores' && student.subjects.filter(subject => !subject.is_complete).map(subject => (
                  <Text key={subject.subject_name} style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>
                    {subject.subject_name}: missing {subject.missing_components.join(', ')}
                  </Text>
                ))}
              </Card>
            );
          })}
        </>}
      </ScrollView>

      <Modal visible={!!preview && isAdmin} animationType="slide" onRequestClose={() => setPreview(null)}>
        {!!preview && <View style={{ flex: 1, backgroundColor: Colors.background }}>
          <AppHeader title="Preview class PDF" subtitle={preview.fileName} />
          <View style={{ padding: Spacing.sm }}>
            <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700' }}>
              {preview.pageCount} page{preview.pageCount === 1 ? '' : 's'}, one per student, in name order.
            </Text>
            {preview.noScoreNames.length > 0 && <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: Spacing.xs }}>
              Left out (no scores entered): {preview.noScoreNames.join(', ')}
            </Text>}
            {preview.incompleteNames.length > 0 && <Text style={{ color: Colors.error, fontSize: Fonts.sizes.xs, marginTop: Spacing.xs }}>
              Incomplete (cards marked INCOMPLETE): {preview.incompleteNames.join(', ')}
            </Text>}
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: Spacing.xs }}>
              Spotted a mistake? Correct it in marks entry or remarks, then tap Refresh here.
            </Text>
          </View>
          <View style={{ flex: 1 }}><ClassPdfPreview html={preview.html} /></View>
          <View style={{ flexDirection: 'row', gap: Spacing.sm, padding: Spacing.sm }}>
            <Btn label="Close" variant="ghost" onPress={() => setPreview(null)} disabled={busy} style={{ flex: 1 }} />
            <Btn label="Refresh" variant="outline" onPress={() => { setPreview(null); void preparePreview(lastMode); }} disabled={busy} style={{ flex: 1 }} />
            <Btn label="Print" variant="outline" onPress={() => confirmAction('print')} disabled={busy} loading={busy} style={{ flex: 1 }} />
            <Btn label="Download" onPress={() => confirmAction('download')} disabled={busy} loading={busy} style={{ flex: 1 }} />
          </View>
        </View>}
      </Modal>
    </View>
  );
}
