import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, Text, TextInput, View } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import api, { BASE_URL, getAccessTokenForFileDownload } from '../../api/client';
import { useAdminSchool } from '../../api/AdminSchoolContext';
import { AppHeader } from '../../components/AppHeader';
import { Btn, Card, Empty, Loader } from '../../components/UI';
import { Colors, Fonts, Spacing } from '../../theme';

type SubmissionStatus = 'submitted' | 'accepted' | 'returned';
const FILTERS: Array<{ value: SubmissionStatus; label: string }> = [
  { value: 'submitted', label: 'Outstanding' },
  { value: 'returned', label: 'Returned' },
  { value: 'accepted', label: 'Accepted' },
];
const safeFileName = (value: string) => value.replace(/[^a-z0-9._-]/gi, '-') || 'teacher-report.pdf';

export default function ReportSubmissionInboxScreen() {
  const { selectedSchoolCode } = useAdminSchool();
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<SubmissionStatus>('submitted');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [working, setWorking] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const loadVersion = useRef(0);

  const load = useCallback(async (silent = false) => {
    const version = ++loadVersion.current;
    if (!selectedSchoolCode) { setSubmissions([]); setLoading(false); setRefreshing(false); setError(''); return; }
    if (silent) setRefreshing(true);
    else { setLoading(true); setRefreshing(false); setSubmissions([]); }
    setError('');
    try {
      const { data } = await api.get('/report-submissions', {
        params: { school_code: selectedSchoolCode, status: statusFilter },
      });
      if (version !== loadVersion.current) return;
      setSubmissions(Array.isArray(data?.submissions) ? data.submissions : []);
    } catch (e: any) {
      if (version !== loadVersion.current) return;
      setError(e?.response?.data?.error ?? 'Could not load teacher report submissions.');
    } finally {
      if (version === loadVersion.current) {
        setRefreshing(false);
        setLoading(false);
      }
    }
  }, [selectedSchoolCode, statusFilter]);

  useEffect(() => {
    void load();
    // Ignore responses from a previous school/filter or an unmounted screen.
    return () => { ++loadVersion.current; };
  }, [load]);

  const download = async (item: any) => {
    setWorking(item.id);
    setError('');
    setNotice('');
    let partialUri = '';
    try {
      const fileName = safeFileName(item.file_name);
      if (Platform.OS === 'web') {
        const { data } = await api.get('/report-submissions/' + encodeURIComponent(item.id) + '/file', {
          params: { school_code: selectedSchoolCode },
          headers: { 'x-school-code': selectedSchoolCode ?? '' },
          responseType: 'blob',
          timeout: 120000,
        });
        const objectUrl = URL.createObjectURL(data);
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = fileName;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        // Let the browser finish consuming the object URL before releasing it.
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        setNotice('The PDF download has started.');
        return;
      }
      if (!FileSystem.documentDirectory) throw new Error('Local document storage is unavailable.');
      const folder = FileSystem.documentDirectory + 'teacher-report-submissions/';
      await FileSystem.makeDirectoryAsync(folder, { intermediates: true }).catch(() => undefined);
      const directory = await FileSystem.getInfoAsync(folder);
      if (!directory.exists) throw new Error('The report download folder could not be created.');
      partialUri = folder + item.id + '-' + fileName;
      // Reuse the API client's readiness and refresh flow before handing the
      // authenticated binary transfer to Expo FileSystem.
      await api.get('/auth/me');
      const token = await getAccessTokenForFileDownload();
      if (!token) throw new Error('Your session has expired. Sign in again before downloading this report.');
      const result = await FileSystem.downloadAsync(
        BASE_URL + '/report-submissions/' + encodeURIComponent(item.id) + '/file?school_code=' + encodeURIComponent(selectedSchoolCode ?? ''),
        partialUri,
        { headers: { Authorization: 'Bearer ' + token, 'x-school-code': selectedSchoolCode ?? '' } },
      );
      if (result.status !== 200) throw new Error(result.status === 401 ? 'Your session has expired. Sign in again and retry.' : 'The server could not complete this PDF download (HTTP ' + result.status + ').');
      const info = await FileSystem.getInfoAsync(result.uri);
      if (!info.exists || !info.size || info.size < 8) throw new Error('The downloaded PDF is incomplete. Retry the download.');
      const expectedLength = Number(result.headers?.['content-length'] ?? 0);
      if (expectedLength > 0 && info.size !== expectedLength) throw new Error('The PDF download was interrupted. Retry the download.');
      const signature = await FileSystem.readAsStringAsync(result.uri, {
        encoding: FileSystem.EncodingType.UTF8, position: 0, length: 5,
      });
      if (signature !== '%PDF-') throw new Error('The downloaded file is not a valid PDF.');
      if (!(await Sharing.isAvailableAsync())) throw new Error('The PDF is saved on this device, but file sharing is unavailable.');
      await Sharing.shareAsync(result.uri, { mimeType: 'application/pdf', dialogTitle: fileName, UTI: 'com.adobe.pdf' });
      partialUri = '';
      setNotice('The report PDF is ready to view or share.');
    } catch (e: any) {
      if (partialUri && Platform.OS !== 'web') await FileSystem.deleteAsync(partialUri, { idempotent: true }).catch(() => undefined);
      setError(e?.response?.data?.error ?? e?.message ?? 'Could not download this report. Check the connection and retry.');
    } finally { setWorking(''); }
  };

  const review = async (item: any, status: 'accepted' | 'returned') => {
    const note = notes[item.id]?.trim() ?? '';
    if (status === 'returned' && !note) {
      setError('Enter a reason before returning this report to the teacher.');
      return;
    }
    setWorking(item.id);
    setError('');
    setNotice('');
    try {
      await api.patch('/report-submissions/' + item.id + '/review', {
        school_code: selectedSchoolCode, status, review_note: note,
      });
      await load(true);
      setNotice(status === 'accepted' ? 'The report was accepted.' : 'The report was returned. The teacher can submit a corrected version linked to this record.');
    } catch (e: any) {
      setError(e?.response?.data?.error ?? 'Could not update the submission.');
    } finally { setWorking(''); }
  };

  if (loading) return <Loader />;
  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <AppHeader title="Teacher Report Submissions" subtitle="Outstanding reports first · Review uploaded PDFs" />
      <ScrollView contentContainerStyle={{ padding: Spacing.md }}>
        {!selectedSchoolCode && <Empty message="Select a school to view its report submissions." />}
        {!!error && <Card style={{ marginBottom: Spacing.sm }}><Text accessibilityRole="alert" style={{ color: Colors.error }}>{error}</Text><Btn label="Retry" variant="outline" onPress={() => load()} /></Card>}
        {!!notice && <Card style={{ marginBottom: Spacing.sm }}><Text style={{ color: Colors.success }}>{notice}</Text></Card>}
        {!!selectedSchoolCode && <Btn label={refreshing ? 'Refreshing inbox…' : 'Refresh inbox'} variant="outline" onPress={() => { void load(true); }} disabled={refreshing || !!working} style={{ marginBottom: Spacing.sm }} />}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, marginBottom: Spacing.md }}>
          {FILTERS.map(filter => <Btn key={filter.value} label={filter.label} variant={statusFilter === filter.value ? 'primary' : 'outline'} onPress={() => setStatusFilter(filter.value)} />)}
        </View>
        {selectedSchoolCode && submissions.length === 0 && <Empty message={statusFilter === 'submitted' ? 'No outstanding report submissions. Returned and accepted history is available in the other filters.' : 'No ' + statusFilter + ' report records for this school.'} />}
        {submissions.map(item => (
          <Card key={item.id} style={{ marginBottom: Spacing.sm }}>
            <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800' }}>{item.class_name} · {item.term_name} · {item.academic_year}</Text>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm, marginTop: 4 }}>{item.teacher_name} ({item.teacher_username})</Text>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: 3 }}>{item.file_name} · {item.roster_student_count} students · {(Number(item.file_size) / 1024).toFixed(1)} KB</Text>
            <Text style={{ color: item.status === 'submitted' ? Colors.primary : item.status === 'accepted' ? Colors.success : Colors.error, fontWeight: '700', marginTop: Spacing.xs }}>Status: {item.status}</Text>
            {!!item.supersedes_submission_id && <Text style={{ color: Colors.primary, fontSize: Fonts.sizes.xs }}>Corrected resubmission · replaces {item.supersedes_submission_id}</Text>}
            {!!item.superseded_by_submission_id && <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>Earlier version · superseded by {item.superseded_by_submission_id}</Text>}
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>Submitted: {new Date(item.submitted_at).toLocaleString()}</Text>
            {!!item.review_note && <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm, marginTop: 5 }}>Review note: {item.review_note}</Text>}
            <Btn label={working === item.id ? 'Downloading…' : 'Download / view PDF'} variant="outline" onPress={() => download(item)} disabled={!!working} style={{ marginTop: Spacing.sm }} />
            {item.status === 'submitted' && <>
              <TextInput
                value={notes[item.id] ?? ''}
                onChangeText={value => setNotes(current => ({ ...current, [item.id]: value }))}
                placeholder="Review note (required if returning)"
                multiline
                style={{ minHeight: 70, borderWidth: 1, borderColor: Colors.border, borderRadius: 8, padding: 10, color: Colors.text, marginTop: Spacing.sm, textAlignVertical: 'top' }}
              />
              <View style={{ flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.sm }}>
                <View style={{ flex: 1 }}><Btn label="Accept" onPress={() => review(item, 'accepted')} disabled={!!working} /></View>
                <View style={{ flex: 1 }}><Btn label="Return" variant="outline" onPress={() => review(item, 'returned')} disabled={!!working} /></View>
              </View>
            </>}
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}
