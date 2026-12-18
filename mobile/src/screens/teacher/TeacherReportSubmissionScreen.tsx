import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, ScrollView, Text, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import api from '../../api/client';
import { useAuth } from '../../api/AuthContext';
import { AppHeader } from '../../components/AppHeader';
import { Btn, Card, Empty, Loader } from '../../components/UI';
import { Colors, Fonts, Spacing } from '../../theme';
import { buildTeacherSubmissionReportPdf } from '../../utils/reportPdf';
import { getOutbox } from '../../offline';
import { getFailedWrites } from '../../offline/storage';

type ClassOption = { id: number; name: string };
type TermOption = { id: number; name: string; academic_year: string; is_current?: boolean };
type LocalJob = {
  submission_key: string;
  class_name: string;
  term_id: number;
  academic_year: string;
  report_scope: 'class_teacher' | 'subject_only';
  roster_student_count: number;
  file_name: string;
  file_uri: string;
  status: 'ready_to_submit' | 'submitted' | 'needs_reprepare';
  server_submission_id?: string;
  submitted_at?: string;
  supersedes_submission_id?: string;
};

const localKey = (userId: string) => 'sts.teacher-report-jobs.v1.' + userId;
const preparedPath = (userId: string, className: string, termId: number) =>
  (FileSystem.documentDirectory ?? '') + 'teacher-report-prepared-' + userId + '-' +
  encodeURIComponent(className) + '-' + termId + '.json';
const safeName = (value: string) => value.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
const pendingReportWrites = async (userId: string) => {
  const [queued, failed] = await Promise.all([getOutbox(userId), getFailedWrites(userId)]);
  const isReportWrite = (item: { url: string }) => {
    const path = item.url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
    return path === '/scores' || path.startsWith('/scores/') ||
      path === '/attendance' || path.startsWith('/attendance/') ||
      path === '/students' || path.startsWith('/students/');
  };
  return {
    pending: queued.filter(isReportWrite).length,
    failed: failed.filter(isReportWrite).length,
  };
};

const pendingReportWritesMessage = (pending: number, failed: number) =>
  `There are ${pending} pending and ${failed} rejected record change(s) on this device. Connect to the internet. Open the Sync status banner at the top and tap Retry for pending changes. If it shows “NOT saved”, tap Review. If the error says your session expired, sign in again and tap Retry; if it is a validation error, correct the record on its screen and tap Retry. If you have already re-entered that record, Discard the old rejected copy. Return here only when the banner shows no pending or rejected record changes, then prepare the report data again.`;

const UPLOAD_TIMEOUT_MS = 180000;

export default function TeacherReportSubmissionScreen() {
  const { user } = useAuth();
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [terms, setTerms] = useState<TermOption[]>([]);
  const [className, setClassName] = useState('');
  const [termId, setTermId] = useState('');
  const [jobs, setJobs] = useState<LocalJob[]>([]);
  const [serverSubmissions, setServerSubmissions] = useState<any[]>([]);
  const [refreshingHistory, setRefreshingHistory] = useState(false);
  const [reportDeadline, setReportDeadline] = useState<string | null>(null);
  const [scheduleError, setScheduleError] = useState('');
  const [prepared, setPrepared] = useState(false);
  const [reprepareRequired, setReprepareRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [preparing, setPreparing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [uploadingKey, setUploadingKey] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const persistJobs = useCallback(async (next: LocalJob[]) => {
    if (!user?.id) return;
    setJobs(next);
    await AsyncStorage.setItem(localKey(user.id), JSON.stringify(next));
  }, [user?.id]);

  const load = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setError('');
    try {
      const savedJobs = await AsyncStorage.getItem(localKey(user.id));
      setJobs(savedJobs ? JSON.parse(savedJobs) : []);
      const [classResult, termResult, submissionResult] = await Promise.allSettled([
        api.get('/academic/classes'),
        api.get('/academic/terms'),
        api.get('/report-submissions/mine'),
      ]);
      const loadErrors: string[] = [];
      if (classResult.status === 'fulfilled') {
        const next = Array.isArray(classResult.value.data?.classes) ? classResult.value.data.classes : [];
        setClasses(next);
        setClassName(current => next.some((item: ClassOption) => item.name === current) ? current : next[0]?.name ?? '');
      } else {
        setClasses([]);
        setClassName('');
        loadErrors.push('Could not load approved classes: ' + (classResult.reason?.response?.data?.error ?? classResult.reason?.message ?? 'connect and retry.'));
      }
      if (termResult.status === 'fulfilled') {
        const next = Array.isArray(termResult.value.data?.terms) ? termResult.value.data.terms : [];
        setTerms(next);
        setTermId(current => next.some((item: TermOption) => String(item.id) === current)
          ? current : String(next.find((item: TermOption) => item.is_current)?.id ?? next[0]?.id ?? ''));
      } else {
        setTerms([]);
        setTermId('');
        loadErrors.push('Could not load reporting terms: ' + (termResult.reason?.response?.data?.error ?? termResult.reason?.message ?? 'connect and retry.'));
      }
      if (submissionResult.status === 'fulfilled') {
        setServerSubmissions(submissionResult.value.data?.submissions ?? []);
      } else {
        loadErrors.push('Could not load submission history: ' + (submissionResult.reason?.response?.data?.error ?? submissionResult.reason?.message ?? 'refresh to retry.'));
      }
      if (loadErrors.length) setError(loadErrors.join('\n'));
    } catch (e: any) {
      setError(e?.message ?? 'Could not load report submission details.');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  const refreshSubmissionHistory = async () => {
    setRefreshingHistory(true);
    setError('');
    try {
      const { data } = await api.get('/report-submissions/mine');
      setServerSubmissions(Array.isArray(data?.submissions) ? data.submissions : []);
    } catch (e: any) {
      setError(e?.response?.data?.error ?? e?.message ?? 'Could not refresh administrator review status. Check your connection and retry.');
    } finally {
      setRefreshingHistory(false);
    }
  };

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    let active = true;
    if (!className || !termId) {
      setReportDeadline(null);
      setScheduleError('');
      return () => { active = false; };
    }
    api.get('/report-submissions/mine/schedule', { params: { class_name: className, term_id: Number(termId) } })
      .then(({ data }) => {
        if (!active) return;
        setReportDeadline(data?.schedule?.due_at ?? null);
        setScheduleError('');
      })
      .catch((e: any) => {
        if (!active) return;
        setReportDeadline(null);
        setScheduleError(e?.response?.data?.error ?? 'Could not load the submission deadline. Refresh when connected.');
      });
    return () => { active = false; };
  }, [className, termId]);


  useEffect(() => {
    if (!user?.id || !className || !termId || !FileSystem.documentDirectory) { setPrepared(false); return; }
    FileSystem.getInfoAsync(preparedPath(user.id, className, Number(termId)))
      .then(info => setPrepared(info.exists))
      .catch(() => setPrepared(false));
  }, [user?.id, className, termId]);

  const prepareOfflineData = async () => {
    if (!user?.id || !className || !termId) return;
    setPreparing(true);
    setError('');
    try {
      const pendingWrites = await pendingReportWrites(user.id);
      if (pendingWrites.pending > 0 || pendingWrites.failed > 0) {
        throw new Error(pendingReportWritesMessage(pendingWrites.pending, pendingWrites.failed));
      }
      const { data } = await api.get('/students', { params: { class_name: className } });
      const roster = (Array.isArray(data?.students) ? data.students : [])
        .filter((student: any) => student.class_name === className);
      if (!roster.length) throw new Error('There are no active report-roster students in this class.');
      const reports: any[] = [];
      const problems: string[] = [];
      let daysOpenedNotConfigured = false;
      for (const student of roster) {
        try {
          const response = await api.get('/scores/report/' + student.id, {
            params: { term_id: Number(termId), pdf_gate: true },
          });
          const report = response.data;
          if (!report?.student?.id || report.student.id !== student.id) {
            problems.push(student.full_name + ': report could not be verified.');
            continue;
          }
          let studentHasProblems = false;
          if (report.completeness?.status === 'incomplete') {
            problems.push(student.full_name + ': one or more started assessments have missing components.');
            studentHasProblems = true;
          }
          if (report.report_scope === 'class_teacher' && Number(report.term?.days_opened) < 1) {
            daysOpenedNotConfigured = true;
          } else if (report.report_scope === 'class_teacher' &&
              (report.attendance?.days_present === null || report.attendance?.days_present === undefined)) {
            problems.push(student.full_name + ': attendance has not been entered for this term.');
            studentHasProblems = true;
          }
          if (!studentHasProblems) {
            reports.push({ ...report, student: { ...report.student, school_code: user.school_code } });
          }
        } catch (studentError: any) {
          problems.push(student.full_name + ': ' + (studentError?.response?.data?.error ?? studentError?.message ?? 'report could not be loaded.'));
        }
      }
      if (daysOpenedNotConfigured) {
        problems.push('Attendance cannot be completed because Days School Opened is not configured for this term. Ask the administrator to set it to at least 1, then enter attendance for the class.');
      }
      if (problems.length) {
        throw new Error('Report preparation found ' + problems.length + ' issue(s):\n' +
          problems.map((problem, index) => (index + 1) + '. ' + problem).join('\n'));
      }
      const scope = reports[0]?.report_scope;
      if (!reports.some(report => Array.isArray(report.scores) && report.scores.length > 0)) {
        throw new Error('No subject marks have been entered for this class and term yet. Enter and save the records before generating reports.');
      }
      if (!['class_teacher', 'subject_only'].includes(scope) || reports.some(report => report.report_scope !== scope)) {
        throw new Error('The report scope is inconsistent. Check your approved teacher allocation.');
      }
      const path = preparedPath(user.id, className, Number(termId));
      await FileSystem.writeAsStringAsync(path, JSON.stringify(reports), { encoding: FileSystem.EncodingType.UTF8 });
      setPrepared(true);
      setReprepareRequired(false);
      setNotice(reports.length + ' student reports are saved on this device. You can now generate the PDF without internet access.');
    } catch (e: any) {
      setError(e?.response?.data?.error ?? e?.message ?? 'Could not prepare offline report data. Check your connection and reporting records.');
    } finally {
      setPreparing(false);
    }
  };

  const generateOfflinePdf = async () => {
    if (!user?.id || !className || !termId) return;
    if (Platform.OS === 'web') {
      setError('Offline PDF generation is supported in the Android/iOS app, not the web version.');
      return;
    }
    setGenerating(true);
    setError('');
    try {
      const pendingWrites = await pendingReportWrites(user.id);
      if (pendingWrites.pending > 0 || pendingWrites.failed > 0) {
        throw new Error(pendingReportWritesMessage(pendingWrites.pending, pendingWrites.failed));
      }
      const path = preparedPath(user.id, className, Number(termId));
      const info = await FileSystem.getInfoAsync(path);
      if (!info.exists) throw new Error('Prepare the report data while connected before generating the offline PDF.');
      const reports = JSON.parse(await FileSystem.readAsStringAsync(path));
      if (!Array.isArray(reports) || !reports.length) throw new Error('The prepared report data is empty. Prepare it again.');
      const scope = reports[0].report_scope;
      const built = await buildTeacherSubmissionReportPdf(reports);
      if (!FileSystem.documentDirectory) throw new Error('Local document storage is unavailable on this device.');
      const folder = FileSystem.documentDirectory + 'teacher-report-submissions/';
      await FileSystem.makeDirectoryAsync(folder, { intermediates: true }).catch(() => undefined);
      const fileName = 'STS-' + safeName(className) + '-' + safeName(reports[0].term?.name ?? 'term') + '-' + Number(termId) + '-' + Date.now() + '.pdf';
      const destination = folder + fileName;
      await FileSystem.copyAsync({ from: built.uri, to: destination });
      const job: LocalJob = {
        submission_key: user.id + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 12),
        class_name: className,
        term_id: Number(termId),
        academic_year: String(reports[0].term?.academic_year ?? ''),
        report_scope: scope,
        roster_student_count: reports.length,
        file_name: fileName,
        file_uri: destination,
        status: 'ready_to_submit',
      };
      await persistJobs([job, ...jobs]);
      setNotice(fileName + ' is saved on this device. Upload it when you are connected.');
    } catch (e: any) {
      setError(e?.response?.data?.error ?? e?.message ?? 'Could not generate the report PDF.');
    } finally {
      setGenerating(false);
    }
  };

  const submitJob = async (job: LocalJob) => {
    if (job.status !== 'ready_to_submit') return;
    setUploadingKey(job.submission_key);
    setError('');
    try {
      const fileInfo = await FileSystem.getInfoAsync(job.file_uri);
      if (!fileInfo.exists) throw new Error('The locally saved PDF is missing. Generate the report again.');
      const form = new FormData();
      form.append('class_name', job.class_name);
      form.append('term_id', String(job.term_id));
      form.append('academic_year', job.academic_year);
      form.append('report_scope', job.report_scope);
      form.append('roster_student_count', String(job.roster_student_count));
      form.append('submission_key', job.submission_key);
      const priorReturned = serverSubmissions.find((item: any) =>
        item.status === 'returned' && !item.superseded_by_submission_id &&
        item.class_name === job.class_name && Number(item.term_id) === job.term_id &&
        item.report_scope === job.report_scope,
      );
      if (priorReturned?.id) form.append('supersedes_submission_id', String(priorReturned.id));
      form.append('report', { uri: job.file_uri, name: job.file_name, type: 'application/pdf' } as any);
      // A class PDF can be several MB on a slow mobile network; the shared 15 s API timeout
      // would abort a valid upload. The server still persists exactly once (submission_key).
      const { data } = await api.post('/report-submissions', form, { timeout: UPLOAD_TIMEOUT_MS });
      if (!data?.submission?.id) throw new Error('The server did not confirm that your report was saved. Please try again.');
      const updated: LocalJob = {
        ...job, status: 'submitted',
        server_submission_id: data?.submission?.id,
        supersedes_submission_id: data?.submission?.supersedes_submission_id ?? priorReturned?.id,
        submitted_at: data?.submission?.submitted_at ?? new Date().toISOString(),
      };
      await persistJobs(jobs.map(item => item.submission_key === job.submission_key ? updated : item));
      const remote = await api.get('/report-submissions/mine').catch(() => null);
      if (remote) setServerSubmissions(remote.data?.submissions ?? []);
      setNotice(priorReturned ? 'Corrected report submitted and linked to the returned version.' : 'The administrator has received your report file.');
    } catch (e: any) {
      const serverMessage = e?.response?.data?.error ?? e?.message ?? 'Upload failed. Your PDF remains saved on this device for retry.';
      if (e?.response?.status === 409 && /roster count no longer matches|prepare the report again/i.test(String(serverMessage))) {
        setReprepareRequired(true);
        setPrepared(false);
        await persistJobs(jobs.map(item => item.submission_key === job.submission_key
          ? { ...item, status: 'needs_reprepare' as const }
          : item));
        setError('The active class roster changed after this PDF was prepared. The old PDF is now blocked from submission. Tap “Prepare report again”, then generate a new PDF and submit it.');
      } else {
        setError(serverMessage);
      }
    } finally {
      setUploadingKey('');
    }
  };

  if (loading) return <Loader />;

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <AppHeader title="Generate & Submit Reports" subtitle="Prepare offline · Upload online" />

      <ScrollView contentContainerStyle={{ padding: Spacing.md }}>
        <Card style={{ marginBottom: Spacing.md }}>
          <Text style={{ color: Colors.text, fontWeight: '800' }}>School reporting deadline</Text>
          {!!reportDeadline
            ? <Text style={{ color: Colors.primary, marginTop: 5 }}>Submit this class report by {new Date(reportDeadline).toLocaleDateString()}.</Text>
            : <Text style={{ color: Colors.textSub, marginTop: 5 }}>No deadline has been set for this term yet. The school administrator manages the reporting schedule; no Principal approval or action is required.</Text>}
          {!!scheduleError && <Text style={{ color: Colors.error, marginTop: 5 }}>{scheduleError}</Text>}
        </Card>

        <Card style={{ marginBottom: Spacing.md }}>
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, lineHeight: 20 }}>
            Prepare student report data while connected and let all pending record changes sync first. The app keeps the snapshot on this device so you can create the PDF offline. When internet returns, submit the saved PDF to your administrator.
          </Text>
          <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, lineHeight: 18, marginTop: Spacing.sm }}>
            Teachers can view student reports in My Results and Session Report, but cannot print or download submitted report PDFs. Only administrators can download and print submitted PDFs.
          </Text>
          <Text style={{ color: Colors.text, fontWeight: '700', marginTop: Spacing.md }}>Approved class</Text>
          <Picker selectedValue={className} onValueChange={setClassName}>
            {classes.map(item => <Picker.Item key={item.id} label={item.name} value={item.name} />)}
          </Picker>
          <Text style={{ color: Colors.text, fontWeight: '700' }}>Reporting term</Text>
          <Picker selectedValue={termId} onValueChange={setTermId}>
            {terms.map(item => <Picker.Item key={item.id} label={item.name + ' · ' + item.academic_year} value={String(item.id)} />)}
          </Picker>
          {!classes.length && <Text style={{ color: Colors.error, fontSize: Fonts.sizes.xs }}>No approved classes are available to this teacher account. Ask the administrator to approve a class assignment.</Text>}
          {!terms.length && <Text style={{ color: Colors.error, fontSize: Fonts.sizes.xs }}>No reporting terms are configured for this school. Ask the administrator to create a reporting term.</Text>}
          <Btn label={preparing ? 'Preparing records…' : 'Prepare offline report data'} onPress={prepareOfflineData} disabled={preparing || generating || !className || !termId} style={{ marginTop: Spacing.sm }} />
          <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: Spacing.xs }}>
            {prepared ? 'Prepared report data is available on this device.' : 'No offline report snapshot has been prepared for this class and term yet.'}
          </Text>
          <Btn label={generating ? 'Generating PDF…' : 'Generate PDF offline'} variant="outline" onPress={generateOfflinePdf} disabled={!prepared || preparing || generating || !className || !termId} style={{ marginTop: Spacing.sm }} />
        </Card>
        {!!notice && <Card style={{ marginBottom: Spacing.md }}><Text style={{ color: Colors.success, fontSize: Fonts.sizes.sm }}>{notice}</Text></Card>}
        {!!error && <Card style={{ marginBottom: Spacing.md }}>
          <Text style={{ color: Colors.error, fontSize: Fonts.sizes.sm }}>{error}</Text>
          {reprepareRequired && <Btn label={preparing ? 'Preparing records…' : 'Prepare report again'} onPress={() => { void prepareOfflineData(); }} disabled={preparing || generating} style={{ marginTop: Spacing.sm }} />}
          <Btn label="Refresh" variant="outline" onPress={() => { void load(); }} style={{ marginTop: Spacing.sm }} />
        </Card>}
        <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800', marginBottom: Spacing.sm }}>Reports saved on this device</Text>
        {jobs.length === 0 ? <Empty message="No generated report files yet." /> : jobs.map(job => (
          <Card key={job.submission_key} style={{ marginBottom: Spacing.sm }}>
            <Text style={{ color: Colors.text, fontWeight: '800' }}>{job.class_name} · {job.academic_year}</Text>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: 3 }}>{job.file_name} · {job.roster_student_count} students</Text>
            <Text style={{ color: job.status === 'submitted' ? Colors.primary : Colors.warning, fontSize: Fonts.sizes.xs, marginTop: Spacing.xs }}>
              {job.status === 'submitted' ? 'Submitted to administrator' : job.status === 'needs_reprepare' ? 'Roster changed · generate a fresh PDF before upload' : 'Saved offline · Awaiting upload'}
            </Text>
            {job.status === 'ready_to_submit' && <Btn label={uploadingKey === job.submission_key ? 'Uploading…' : 'Submit report online'} onPress={() => submitJob(job)} disabled={!!uploadingKey} style={{ marginTop: Spacing.sm }} />}
          </Card>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: Spacing.sm }}>
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800' }}>Server submission history</Text>
          <Btn label={refreshingHistory ? 'Refreshing…' : 'Refresh status'} variant="outline" onPress={() => { void refreshSubmissionHistory(); }} disabled={refreshingHistory} />
        </View>
        {serverSubmissions.length === 0 ? <Empty message="No report submissions have reached the administrator yet." /> : serverSubmissions.map(item => (
          <Card key={item.id} style={{ marginBottom: Spacing.xs }}>
            <Text style={{ color: Colors.text, fontWeight: '700' }}>{item.class_name} · {item.academic_year}</Text>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>{item.file_name} · {item.status} · {new Date(item.submitted_at).toLocaleString()}{item.supersedes_submission_id ? ' · corrected version' : ''}</Text>
            {!!item.review_note && <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: 4 }}>Administrator: {item.review_note}</Text>}
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}
