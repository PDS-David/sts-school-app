// ── ClassSummaryScreen.tsx ────────────────────────────────────────────────────
import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import api from '../api/client';
import { Card, Btn, Loader, Empty, SectionHeader, GradePill } from '../components/UI';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Colors, Spacing, Fonts, Radius } from '../theme';
import { useAdminSchool } from '../api/AdminSchoolContext';
import { SchoolSwitcherBar } from '../components/SchoolSwitcherBar';
import { PageContainer, useIsWide } from '../components/layout';
import { getSchoolBrand } from '../schoolBranding';
import { buildClassTermReportPdf, printReportHtml, exportReportHtml, shareGeneratedReportPdf } from '../utils/reportPdf';

export function ClassSummaryScreen({ navigation }: any) {
  const { selectedSchoolCode } = useAdminSchool();
  const isWide = useIsWide();
  const [classes,   setClasses]   = useState<string[]>([]);
  const [subjects,  setSubjects]  = useState<any[]>([]);
  const [terms,     setTerms]     = useState<any[]>([]);
  const [selClass,  setSelClass]  = useState('');
  const [selTerm,   setSelTerm]   = useState<number | ''>('');
  const [completeness, setCompleteness] = useState<any[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [setupError, setSetupError] = useState('');
  const [scoresLoading, setScoresLoading] = useState(false);
  const [scoresError, setScoresError] = useState('');
  const [scoresRetry, setScoresRetry] = useState(0);
  const [classPdfHtml, setClassPdfHtml] = useState('');
  const [classPdfUri, setClassPdfUri] = useState<string | null>(null);
  const [classPdfStatus, setClassPdfStatus] = useState<'idle' | 'checking' | 'ready' | 'incomplete' | 'error'>('idle');
  const [classPdfMessage, setClassPdfMessage] = useState('');
  const [pdfBusy, setPdfBusy] = useState<'print' | 'export' | null>(null);
  const [setupRetry, setSetupRetry] = useState(0);
  const [refreshing,setRefreshing]= useState(false);
  const scoresRequestRef = useRef(0);

  // Compact switcher lives in the native header now, not as a full-width
  // block in the content area — see SchoolSwitcherBar.tsx's `compact` doc.
  // This screen is admin-only, so no role check needed here.
  useEffect(() => {
    navigation.setOptions({ headerRight: () => <SchoolSwitcherBar compact /> });
  }, [navigation]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setSetupError('');
    setClasses([]); setTerms([]); setSubjects([]); setCompleteness([]);
    setSelClass(''); setSelTerm('');
    const sc = selectedSchoolCode ?? undefined;
    Promise.all([
      api.get('/students', { params: { school_code: sc } }),
      api.get('/academic/terms', { params: { school_code: sc } }),
      api.get('/academic/subjects', { params: { school_code: sc } }),
    ]).then(([s, t, sub]) => {
      if (cancelled) return;
      const cls = [...new Set((s.data.students as any[]).map((x: any) => x.class_name))].sort();
      setClasses(cls);
      setSelClass(cls[0] ?? '');
      setTerms(t.data.terms ?? []);
      setSubjects(sub.data.subjects ?? []);
      const cur = (t.data.terms ?? []).find((x: any) => x.is_current);
      setSelTerm(cur ? cur.id : '');
    }).catch((e: any) => {
      if (!cancelled) setSetupError(e?.response?.data?.error ?? 'Could not load classes, terms and subjects for this school.');
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [selectedSchoolCode, setupRetry]);

  const fetchScores = useCallback(async () => {
    const requestId = ++scoresRequestRef.current;
    if (!selClass || !selTerm) { setCompleteness([]); setScoresError(''); setScoresLoading(false); setRefreshing(false); return; }
    setScoresLoading(true);
    setScoresError('');
    setCompleteness([]);
    try {
      // school_code is required here, not optional — class names aren't
      // unique across schools ("JSS 1" can exist in more than one), so
      // without this an admin viewing one school's ranking could silently
      // pick up another school's same-named class too.
      const sc = selectedSchoolCode ?? undefined;
      const { data } = await api.get('/scores', {
        params: { class_name: selClass, term_id: selTerm, school_code: sc, pdf_gate: true },
      });
      if (requestId === scoresRequestRef.current) {
        setCompleteness(data.completeness ?? []);
      }
    } catch (e: any) {
      if (requestId === scoresRequestRef.current) setScoresError(e?.response?.data?.error ?? 'Could not load scores for this class and term.');
    } finally { if (requestId === scoresRequestRef.current) { setScoresLoading(false); setRefreshing(false); } }
  }, [selClass, selTerm, selectedSchoolCode]);
  useEffect(() => { fetchScores(); }, [fetchScores, scoresRetry]);

  // Prepare the consolidated class PDF automatically once every active roster
  // student has completed every assessment they actually started and has an
  // attendance record. Blank curriculum subjects do not block this gate.
  useEffect(() => {
    let cancelled = false;
    setClassPdfHtml('');
    setClassPdfUri(null);
    setClassPdfMessage('');
    if (!selClass || !selTerm || scoresLoading || !completeness.length) {
      setClassPdfStatus('idle');
      return () => { cancelled = true; };
    }
    const incomplete = completeness.filter(item => !item.is_complete);
    if (incomplete.length) {
      setClassPdfStatus('incomplete');
      setClassPdfMessage(`${incomplete.length} student(s) still have incomplete teacher-entered assessments.`);
      return () => { cancelled = true; };
    }

    setClassPdfStatus('checking');
    setClassPdfMessage('Checking attendance records and preparing the class report…');
    (async () => {
      const reports: any[] = [];
      // Keep the number of simultaneous requests modest for larger classes.
      for (let i = 0; i < completeness.length; i += 5) {
        const batch = completeness.slice(i, i + 5);
        const results = await Promise.all(batch.map(async item => {
          const { data } = await api.get(`/scores/report/${item.student_id}`, { params: { term_id: selTerm, pdf_gate: true } });
          return data;
        }));
        reports.push(...results);
        if (cancelled) return;
      }
      const missingAttendance = reports.filter(report =>
        report?.attendance?.days_present === null || report?.attendance?.days_present === undefined,
      );
      if (missingAttendance.length) {
        if (cancelled) return;
        setClassPdfStatus('incomplete');
        setClassPdfMessage(`${missingAttendance.length} student(s) still need attendance records for this term.`);
        return;
      }
      const pdf = await buildClassTermReportPdf(reports, getSchoolBrand(selectedSchoolCode ?? ''), 'admin');
      if (cancelled) return;
      setClassPdfHtml(pdf.html);
      setClassPdfUri(pdf.uri);
      setClassPdfStatus('ready');
      setClassPdfMessage(`Consolidated report ready for ${reports.length} students.`);
    })().catch((error: any) => {
      if (cancelled) return;
      setClassPdfStatus('error');
      setClassPdfMessage(error?.response?.data?.error ?? error?.message ?? 'Could not prepare the consolidated class PDF.');
    });
    return () => { cancelled = true; };
  }, [selClass, selTerm, selectedSchoolCode, completeness, scoresLoading]);

  const printClassPdf = async () => {
    if (!classPdfHtml || pdfBusy) return;
    setPdfBusy('print');
    try { await printReportHtml(classPdfHtml, 'admin'); }
    catch (error: any) { setClassPdfMessage(error?.message ?? 'Could not open the print dialog.'); }
    finally { setPdfBusy(null); }
  };
  const exportClassPdf = async () => {
    if (!classPdfHtml || pdfBusy) return;
    setPdfBusy('export');
    try {
      const base = `${selClass}-${terms.find(t => Number(t.id) === Number(selTerm))?.name ?? 'Term'}-Class-Reports`.replace(/[^a-z0-9_-]+/gi, '_');
      if (classPdfUri) await shareGeneratedReportPdf(classPdfUri, base, 'admin');
      else await exportReportHtml(classPdfHtml, base, 'admin');
    } catch (error: any) { setClassPdfMessage(error?.message ?? 'Could not export the class PDF.'); }
    finally { setPdfBusy(null); }
  };

  // Rank only students whose every expected class-curriculum subject is complete.
  const rankedBase = completeness
    .filter(item => item.status === 'complete' && item.expected_subject_count > 0)
    .map(item => {
      const completed = item.subjects.filter((subject: any) => subject.is_complete);
      const total = completed.reduce((sum: number, subject: any) => sum + Number(subject.total), 0);
      return {
        id: item.student_id, name: item.student_name, total,
        subjects: item.complete_subject_count, expectedSubjects: item.expected_subject_count,
        avg: item.expected_subject_count ? +(total / item.expected_subject_count).toFixed(1) : 0,
      };
    })
    .sort((a, b) => b.total - a.total);
  let previousTotal: number | null = null;
  let previousPosition = 0;
  const ranked = rankedBase.map((item, index) => {
    const position = previousTotal === item.total ? previousPosition : index + 1;
    previousTotal = item.total;
    previousPosition = position;
    return { ...item, position };
  });
  const incompleteStudents = completeness.filter(item => item.status !== 'complete');

  if (loading) return <Loader />;
  if (setupError) return (
    <View style={{ flex: 1, backgroundColor: Colors.background, justifyContent: 'center', padding: Spacing.md }}>
      <Empty message={setupError} />
      <Btn label='Retry school setup' variant='outline' onPress={() => { setLoading(true); setSetupError(''); /* effect reruns when school changes; retry counter handled below */ setSetupRetry(v => v + 1); }} />
    </View>
  );

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchScores(); }} />}
    >
      <PageContainer style={{ padding: Spacing.sm }}>
        {classes.length === 0 ? <Card><Empty message='No student classes are available for this school.' /></Card> : <Card>
          <View style={isWide ? styles.filterRow : undefined}>
            <View style={isWide ? styles.filterCol : undefined}>
              <View style={styles.pickerWrap}>
                <Picker selectedValue={selClass} onValueChange={setSelClass}>
                  {classes.map(c => <Picker.Item key={c} label={c} value={c} />)}
                </Picker>
              </View>
            </View>
            <View style={isWide ? styles.filterCol : undefined}>
              <View style={styles.pickerWrap}>
                <Picker selectedValue={selTerm} onValueChange={v => setSelTerm(Number(v))}>
                  {terms.map(t => <Picker.Item key={t.id} label={`${t.name} – ${t.academic_year}`} value={t.id} />)}
                </Picker>
              </View>
            </View>
          </View>
        </Card>}

        <Card>
          <SectionHeader title="Consolidated Class Report PDF" />
          <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginBottom: Spacing.sm }}>{classPdfMessage || 'The class PDF is prepared automatically when all required scores and attendance records are complete.'}</Text>
          {classPdfStatus === 'ready' && (
            <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
              <Btn label={pdfBusy === 'print' ? 'Opening…' : 'Print'} onPress={printClassPdf} variant="outline" style={{ flex: 1 }} disabled={pdfBusy !== null} />
              <Btn label={pdfBusy === 'export' ? 'Preparing…' : 'Download / Share PDF'} onPress={exportClassPdf} style={{ flex: 1 }} disabled={pdfBusy !== null} />
            </View>
          )}
          {classPdfStatus === 'checking' && <Text style={{ color: Colors.primary, fontSize: Fonts.sizes.xs }}>Checking each student's attendance and assembling the PDF…</Text>}
          {classPdfStatus === 'incomplete' && <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>The PDF gate is not yet met. It will be prepared automatically when the missing records are saved.</Text>}
          {classPdfStatus === 'error' && <Btn label="Retry PDF preparation" variant="outline" onPress={() => setScoresRetry(v => v + 1)} />}
        </Card>

        <Card>
          <SectionHeader title={`${selClass} Rankings`} />
          {scoresLoading ? <Loader /> : scoresError ? (
            <View><Empty message={scoresError} /><Btn label='Retry scores' variant='outline' onPress={() => setScoresRetry(v => v + 1)} /></View>
          ) : ranked.length === 0 ? <Empty message='No scores for this selection' /> : (
            <>
              <View style={styles.tableHeader}>
                {['Pos','Student','Subjects','Total','Avg'].map(h => (
                  <Text key={h} style={[styles.th, h === 'Student' && { flex: 2, textAlign: 'left' }]}>{h}</Text>
                ))}
              </View>
              {ranked.map((r, i) => (
                <View key={r.id} style={[styles.row, i % 2 === 0 && { backgroundColor: '#F5F7FA' }, i < 3 && { borderLeftWidth: 3, borderLeftColor: ['#FFD700','#C0C0C0','#CD7F32'][i] }]}>
                  <Text style={styles.td}>{r.position}</Text>
                  <Text style={[styles.td, { flex: 2, textAlign: 'left' }]} numberOfLines={1}>{r.name}</Text>
                  <Text style={styles.td}>{r.subjects}/{r.expectedSubjects}</Text>
                  <Text style={[styles.td, { fontWeight: '700' }]}>{r.total}</Text>
                  <Text style={[styles.td, { color: Colors.primary }]}>{r.avg}%</Text>
                </View>
              ))}
            </>
          )}
          {incompleteStudents.length > 0 && (
            <View style={{ marginTop: Spacing.md }}>
              <Text style={{ fontWeight: '700', color: Colors.text, marginBottom: Spacing.xs }}>Not ranked — incomplete assessments</Text>
              {incompleteStudents.map(item => (
                <Text key={item.student_id} style={{ color: Colors.textSub, paddingVertical: 3 }}>
                  {item.student_name}: {item.complete_subject_count}/{item.expected_subject_count} subjects complete
                  {item.status === 'curriculum_unavailable' ? ' (class curriculum not configured)' : ''}
                </Text>
              ))}
            </View>
          )}
        </Card>
      </PageContainer>
    </ScrollView>
  );
}

// ── AuditLogScreen.tsx ────────────────────────────────────────────────────────
export function AuditLogScreen({ navigation }: any) {
  const { selectedSchoolCode } = useAdminSchool();
  const [logs,    setLogs]    = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    navigation.setOptions({ headerRight: () => <SchoolSwitcherBar compact /> });
  }, [navigation]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError('');
    setLogs([]);
    api.get('/admin/audit-log', { params: { school_code: selectedSchoolCode ?? undefined } })
      .then(({ data }) => { if (!cancelled) setLogs(data.audit_log ?? []); })
      .catch((e: any) => { if (!cancelled) setLoadError(e?.response?.data?.error ?? 'Could not load the audit log for this school.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [selectedSchoolCode, retry]);

  if (loading) return <Loader />;
  if (loadError) return (
    <View style={{ flex: 1, backgroundColor: Colors.background, justifyContent: 'center', padding: Spacing.md }}>
      <Empty message={loadError} />
      <Btn label='Retry audit log' variant='outline' onPress={() => setRetry(v => v + 1)} />
    </View>
  );

  return (
    <ScrollView style={styles.container}>
      <PageContainer style={{ padding: Spacing.sm }}>
        {logs.length === 0 ? <Empty message="No audit log entries" /> : logs.map(l => (
          <View key={l.id} style={styles.logRow}>
            <View style={styles.logDot} />
            <View style={{ flex: 1 }}>
              <Text style={styles.logAction}>{l.action} → {l.entity}</Text>
              <Text style={styles.logMeta}>{l.actor_name} · {new Date(l.created_at).toLocaleString()}</Text>
              {l.detail && <Text style={styles.logDetail}>{l.detail}</Text>}
            </View>
          </View>
        ))}
      </PageContainer>
    </ScrollView>
  );
}

// ── DeletedStudentsScreen.tsx ──────────────────────────────────────────────────
// Admin-only. Lists every soft-deleted student (see backend/schema.sql —
// students.deleted_at/deleted_by) for the currently-selected school, with a
// one-tap Restore. This is the "bring back deleted records" side of the
// teacher-delete change: a teacher can delete a student under their own
// class/subject care without asking admin first, but nothing is ever gone
// for good — it just moves here until an admin restores it (or leaves it
// here indefinitely; nothing auto-purges it).
export function DeletedStudentsScreen({ navigation }: any) {
  const { selectedSchoolCode } = useAdminSchool();
  const [students,  setStudents]  = useState<any[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [refreshing,setRefreshing]= useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [restoreConfirm, setRestoreConfirm] = useState<{ id: string; name: string } | null>(null);
  const [infoDialog, setInfoDialog] = useState<{ title: string; message: string } | null>(null);
  const deletedRequestRef = useRef(0);

  useEffect(() => {
    navigation.setOptions({ headerRight: () => <SchoolSwitcherBar compact /> });
  }, [navigation]);

  const fetchDeleted = async () => {
    const requestId = ++deletedRequestRef.current;
    setLoading(true);
    setLoadError('');
    try {
      const { data } = await api.get('/students/deleted', {
        params: { school_code: selectedSchoolCode ?? undefined },
      });
      if (requestId === deletedRequestRef.current) setStudents(data.students ?? []);
    } catch (e: any) {
      if (requestId === deletedRequestRef.current) setLoadError(e?.response?.data?.error ?? 'Could not load deleted students for this school.');
    } finally { if (requestId === deletedRequestRef.current) { setLoading(false); setRefreshing(false); } }
  };

  useEffect(() => { setLoading(true); setStudents([]); fetchDeleted(); }, [selectedSchoolCode]);

  const restore = (id: string, name: string) => setRestoreConfirm({ id, name });

  const confirmRestore = async () => {
    if (!restoreConfirm || restoringId !== null) return;
    const target = restoreConfirm;
    setRestoreConfirm(null);
    setRestoringId(target.id);
    try {
      await api.post(`/students/${target.id}/restore`);
      await fetchDeleted();
      setInfoDialog({ title: 'Student restored', message: `${target.name} has been restored and is available in the student list again.` });
    } catch (e: any) {
      setInfoDialog({ title: 'Could not restore student', message: e?.response?.data?.error ?? 'Check your connection and try again.' });
    } finally { setRestoringId(null); }
  };

  if (loading && students.length === 0) return <Loader />;
  if (loadError && students.length === 0) return (
    <View style={{ flex: 1, backgroundColor: Colors.background, justifyContent: 'center', padding: Spacing.md }}>
      <Empty message={loadError} />
      <Btn label='Retry deleted students' variant='outline' onPress={() => fetchDeleted()} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchDeleted(); }} />}
    >
      <PageContainer style={{ padding: Spacing.sm }}>
        {!!loadError && <View style={{ marginBottom: Spacing.sm }}><Text style={{ color: Colors.error, fontSize: Fonts.sizes.sm }}>{loadError}</Text><Btn label='Retry deleted students' variant='outline' onPress={() => fetchDeleted()} /></View>}
        {students.length === 0 ? <Empty message="No deleted students for this school" /> : students.map(s => (
          <Card key={s.id} style={{ marginBottom: Spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.deletedName}>{s.full_name}</Text>
                <Text style={styles.logMeta}>{s.class_name} · {s.admission_number ?? 'No Adm. No.'}</Text>
                <Text style={styles.logMeta}>
                  Deleted {new Date(s.deleted_at).toLocaleString()}
                  {s.deleted_by_name ? ` by ${s.deleted_by_name} (${s.deleted_by_role})` : ''}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => restore(s.id, s.full_name)}
                disabled={restoringId === s.id}
                style={styles.restoreBtn}
                accessibilityRole='button'
                accessibilityLabel={`Restore ${s.full_name}`}
              >
                <Text style={styles.restoreBtnTxt}>{restoringId === s.id ? 'Restoring…' : 'Restore'}</Text>
              </TouchableOpacity>
            </View>
          </Card>
        ))}
      </PageContainer>
    </ScrollView>
    <ConfirmDialog visible={!!restoreConfirm} title='Restore student?' message={`${restoreConfirm?.name ?? 'This student'} will reappear in the student list and their scores/attendance history will be reachable again.`} confirmLabel='Restore' onConfirm={confirmRestore} onCancel={() => setRestoreConfirm(null)} />
    <ConfirmDialog visible={!!infoDialog} title={infoDialog?.title ?? ''} message={infoDialog?.message ?? ''} hideCancel onConfirm={() => setInfoDialog(null)} onCancel={() => setInfoDialog(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: Colors.background },
  pickerWrap:  { borderWidth: 1.5, borderColor: Colors.border, borderRadius: Radius.sm, backgroundColor: Colors.white, marginBottom: Spacing.sm },
  filterRow:   { flexDirection: 'row', gap: Spacing.md, alignItems: 'flex-start' },
  filterCol:   { flex: 1, minWidth: 0 },
  tableHeader: { flexDirection: 'row', backgroundColor: Colors.primary, borderRadius: Radius.sm, padding: 6, marginBottom: 4 },
  th:          { flex: 1, color: Colors.white, fontWeight: '700', fontSize: Fonts.sizes.xs, textAlign: 'center' },
  row:         { flexDirection: 'row', alignItems: 'center', paddingVertical: 5, borderBottomWidth: 1, borderColor: Colors.border },
  td:          { flex: 1, fontSize: Fonts.sizes.xs, color: Colors.text, textAlign: 'center' },
  logRow:      { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm, backgroundColor: Colors.card, borderRadius: Radius.sm, padding: Spacing.md, marginBottom: 6, elevation: 1 },
  logDot:      { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary, marginTop: 5 },
  logAction:   { fontSize: Fonts.sizes.sm, fontWeight: '700', color: Colors.text },
  logMeta:     { fontSize: Fonts.sizes.xs, color: Colors.textSub, marginTop: 2 },
  logDetail:   { fontSize: Fonts.sizes.xs, color: Colors.textSub, marginTop: 2, fontStyle: 'italic' },
  deletedName: { fontSize: Fonts.sizes.md, fontWeight: '700', color: Colors.text },
  restoreBtn:    { backgroundColor: Colors.primary, borderRadius: Radius.sm, paddingVertical: 8, paddingHorizontal: 14 },
  restoreBtnTxt: { color: Colors.white, fontWeight: '700', fontSize: Fonts.sizes.sm },
});
