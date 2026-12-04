import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, Switch, Alert } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import api from '../../api/client';
import { useAuth } from '../../api/AuthContext';
import { useAdminSchool } from '../../api/AdminSchoolContext';
import { Card, Btn, Loader, Empty } from '../../components/UI';
import { Colors, Spacing, Fonts } from '../../theme';
import { AppHeader } from '../../components/AppHeader';
import { buildClassTermReportPdf, exportReportHtml, printReportHtml, shareGeneratedReportPdf } from '../../utils/reportPdf';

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
type Document = { id: string; class_name: string; term_id: number; academic_year: string; roster_student_count: number; generated_at: string; report_html?: string };

export default function ClassTermResultsScreen() {
  const { user } = useAuth();
  const { selectedSchoolCode } = useAdminSchool();
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [terms, setTerms] = useState<TermOption[]>([]);
  const [className, setClassName] = useState('');
  const [termId, setTermId] = useState('');
  const [autoGenerate, setAutoGenerate] = useState(false);
  const [students, setStudents] = useState<StudentCompleteness[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [document, setDocument] = useState<Document | null>(null);
  const [generatedPdfUri, setGeneratedPdfUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const generatedKey = useRef('');

  const loadOptions = useCallback(async () => {
    if (!selectedSchoolCode) return;
    setLoading(true);
    setError('');
    try {
      const [classResponse, termResponse, settingsResponse] = await Promise.all([
        api.get('/academic/classes', { params: { school_code: selectedSchoolCode } }),
        api.get('/academic/terms', { params: { school_code: selectedSchoolCode } }),
        api.get('/admin/class-term-report-settings', { params: { school_code: selectedSchoolCode } }),
      ]);
      const nextClasses: ClassOption[] = Array.isArray(classResponse.data?.classes) ? classResponse.data.classes : [];
      const nextTerms: TermOption[] = Array.isArray(termResponse.data?.terms) ? termResponse.data.terms : [];
      setClasses(nextClasses);
      setTerms(nextTerms);
      setAutoGenerate(settingsResponse.data?.auto_generate === true);
      setClassName(current => nextClasses.some(item => item.name === current) ? current : nextClasses[0]?.name ?? '');
      setTermId(current => nextTerms.some(item => String(item.id) === current)
        ? current
        : String(nextTerms.find(item => item.is_current)?.id ?? nextTerms[0]?.id ?? ''));
    } catch (e: any) {
      setError(e?.response?.data?.error ?? 'Could not load classes, terms or report settings.');
    } finally {
      setLoading(false);
    }
  }, [selectedSchoolCode]);

  useEffect(() => { void loadOptions(); }, [loadOptions]);

  const loadCompleteness = useCallback(async () => {
    if (!selectedSchoolCode || !className || !termId) {
      setStudents([]);
      setSummary(null);
      setDocument(null);
      return;
    }
    setLoading(true);
    setError('');
    setGeneratedPdfUri(null);
    try {
      const { data } = await api.get('/admin/class-term-report-completeness', {
        params: { school_code: selectedSchoolCode, class_name: className, term_id: Number(termId) },
      });
      setStudents(Array.isArray(data?.students) ? data.students : []);
      setSummary(data?.summary ?? null);
      setDocument(data?.document ?? null);
    } catch (e: any) {
      setError(e?.response?.data?.error ?? 'Could not check class reporting completeness.');
      setStudents([]);
      setSummary(null);
      setDocument(null);
    } finally {
      setLoading(false);
    }
  }, [selectedSchoolCode, className, termId]);

  useEffect(() => { void loadCompleteness(); }, [loadCompleteness]);

  const createConsolidatedReport = useCallback(async () => {
    if (!selectedSchoolCode || !className || !termId || !summary?.is_complete || !autoGenerate || document || generating) return;
    const key = selectedSchoolCode + ':' + className + ':' + termId;
    if (generatedKey.current === key) return;
    generatedKey.current = key;
    setGenerating(true);
    setError('');
    try {
      const reports = await Promise.all(students.map(async student => {
        const { data } = await api.get('/scores/report/' + student.student_id, {
          params: { term_id: Number(termId), pdf_gate: true },
        });
        return data;
      }));
      const built = await buildClassTermReportPdf(reports, null, user?.role);
      setGeneratedPdfUri(built.uri);
      const { data } = await api.post('/admin/class-term-reports/generate', {
        school_code: selectedSchoolCode,
        class_name: className,
        term_id: Number(termId),
        report_html: built.html,
      });
      setDocument(data.document ?? null);
    } catch (e: any) {
      generatedKey.current = '';
      setError(e?.response?.data?.error ?? 'Automatic consolidated PDF generation failed. Retry after checking the reporting records.');
    } finally {
      setGenerating(false);
    }
  }, [selectedSchoolCode, className, termId, summary, autoGenerate, document, generating, students, user?.role]);

  useEffect(() => { void createConsolidatedReport(); }, [createConsolidatedReport]);

  useEffect(() => {
    if (!autoGenerate || document || !selectedSchoolCode || !className || !termId) return;
    const interval = setInterval(() => { void loadCompleteness(); }, 30000);
    return () => clearInterval(interval);
  }, [autoGenerate, document, selectedSchoolCode, className, termId, loadCompleteness]);



  const changeAutoGenerate = async (value: boolean) => {
    if (!selectedSchoolCode) return;
    const previous = autoGenerate;
    setAutoGenerate(value);
    try {
      await api.put('/admin/class-term-report-settings', { school_code: selectedSchoolCode, auto_generate: value });
      if (!value) generatedKey.current = '';
    } catch (e: any) {
      setAutoGenerate(previous);
      Alert.alert('Setting not saved', e?.response?.data?.error ?? 'Could not update automatic report generation.');
    }
  };

  const openDocument = async (mode: 'download' | 'print') => {
    if (!document || !selectedSchoolCode) return;
    try {
      const { data } = await api.get('/admin/class-term-reports/' + document.id, {
        params: { school_code: selectedSchoolCode },
      });
      const html = data?.document?.report_html;
      if (typeof html !== 'string' || !html) throw new Error('The saved consolidated report is unavailable.');
      const filename = 'STS-' + className.replace(/[^a-z0-9]+/gi, '-') + '-' + termId;
      if (mode === 'download' && generatedPdfUri) await shareGeneratedReportPdf(generatedPdfUri, filename, user?.role);
      else if (mode === 'download') await exportReportHtml(html, filename, user?.role);
      else await printReportHtml(html, user?.role);
    } catch (e: any) {
      Alert.alert('Report unavailable', e?.response?.data?.error ?? e?.message ?? 'Could not open the consolidated report.');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <AppHeader title="Class-term results" subtitle="Completeness and consolidated result PDFs" />
      <ScrollView contentContainerStyle={{ padding: Spacing.md }}>
        <Card style={{ marginBottom: Spacing.md }}>
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800' }}>Automatic consolidated PDF generation</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Spacing.sm }}>
            <View style={{ flex: 1, paddingRight: Spacing.sm }}>
              <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700' }}>{autoGenerate ? 'Enabled' : 'Disabled'}</Text>
              <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>When enabled, the app generates one consolidated report after all active students have complete started assessments and required attendance records.</Text>
            </View>
            <Switch value={autoGenerate} onValueChange={changeAutoGenerate} disabled={!selectedSchoolCode} />
          </View>
        </Card>

        {!selectedSchoolCode && <Empty message="Select a school from the school switcher to manage its class-term results." />}
        {!!error && <Card style={{ marginBottom: Spacing.md }}><Text style={{ color: Colors.error, fontSize: Fonts.sizes.sm }}>{error}</Text><Btn label="Retry" variant="outline" onPress={() => { void loadOptions(); void loadCompleteness(); }} /></Card>}

        {!!selectedSchoolCode && <Card style={{ marginBottom: Spacing.md }}>
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700' }}>Class</Text>
          <Picker selectedValue={className} onValueChange={setClassName}>
            {classes.map(item => <Picker.Item key={item.id} label={item.name} value={item.name} />)}
          </Picker>
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700' }}>Reporting term</Text>
          <Picker selectedValue={termId} onValueChange={setTermId}>
            {terms.map(item => <Picker.Item key={item.id} label={item.name + ' · ' + item.academic_year} value={String(item.id)} />)}
          </Picker>
        </Card>}

        {loading && <Loader />}
        {!!summary && <>
          <Card style={{ marginBottom: Spacing.md }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800' }}>Reporting completeness</Text>
              <Btn label="Refresh" variant="outline" onPress={() => { void loadCompleteness(); }} />
            </View>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm, marginTop: Spacing.xs }}>
              {summary.complete_students} of {summary.student_count} active students complete · {summary.incomplete_subject_assessments} incomplete entered assessments
            </Text>
            {summary.attendance_required && <Text style={{ color: summary.attendance_incomplete_students ? Colors.error : Colors.success, fontSize: Fonts.sizes.xs, marginTop: Spacing.xs }}>
              {summary.attendance_complete_students} of {summary.student_count} attendance records complete · {summary.attendance_incomplete_students} missing
            </Text>}
            <Text style={{ color: summary.is_complete ? Colors.success : Colors.error, fontSize: Fonts.sizes.sm, fontWeight: '700', marginTop: Spacing.xs }}>
              {summary.is_complete ? 'All active students meet the current completeness rules.' : 'Incomplete reporting records remain.'}
            </Text>
          </Card>
          {students.map(student => (
            <Card key={student.student_id} style={{ marginBottom: Spacing.xs }}>
              <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700' }}>{student.student_name}</Text>
              <Text style={{ color: student.is_complete ? Colors.success : Colors.error, fontSize: Fonts.sizes.xs }}>
                {student.is_complete ? 'Complete' : 'Incomplete'} · {student.incomplete_subject_count} outstanding entered assessments
              </Text>
              {student.attendance_missing && <Text style={{ color: Colors.error, fontSize: Fonts.sizes.xs }}>Attendance record missing</Text>}
              {student.subjects.filter(subject => !subject.is_complete).map(subject => (
                <Text key={subject.subject_name} style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>
                  {subject.subject_name}: missing {subject.missing_components.join(', ')}
                </Text>
              ))}
            </Card>
          ))}
          {generating && <Card><Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm }}>Generating and saving the consolidated class report…</Text><Loader /></Card>}
          {document && <Card style={{ marginTop: Spacing.md }}>
            <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800' }}>Consolidated class result ready</Text>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>
              {document.class_name} · {document.academic_year} · {document.roster_student_count} students
            </Text>
            <View style={{ flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.md }}>
              <Btn label="Download PDF" onPress={() => { void openDocument('download'); }} style={{ flex: 1 }} />
              <Btn label="Print PDF" variant="outline" onPress={() => { void openDocument('print'); }} style={{ flex: 1 }} />
            </View>
          </Card>}
          {!document && !generating && !summary.is_complete && <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm }}>The PDF will be generated automatically only after the records are complete and the administrator has enabled the setting.</Text>}
        </>}
      </ScrollView>
    </View>
  );
}
