import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import api from '../../api/client';
import { useAdminSchool } from '../../api/AdminSchoolContext';
import { AppHeader } from '../../components/AppHeader';
import { Btn, Card, Empty, Loader } from '../../components/UI';
import { Colors, Fonts, Spacing } from '../../theme';

function bytesToBase64(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const hasB = i + 1 < bytes.length;
    const hasC = i + 2 < bytes.length;
    const b = hasB ? bytes[i + 1] : 0;
    const c = hasC ? bytes[i + 2] : 0;
    output += alphabet[a >> 2];
    output += alphabet[((a & 3) << 4) | (b >> 4)];
    output += hasB ? alphabet[((b & 15) << 2) | (c >> 6)] : '=';
    output += hasC ? alphabet[c & 63] : '=';
  }
  return output;
}

export default function ReportSubmissionInboxScreen() {
  const { selectedSchoolCode } = useAdminSchool();
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!selectedSchoolCode) { setSubmissions([]); setLoading(false); return; }
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/report-submissions', { params: { school_code: selectedSchoolCode } });
      setSubmissions(Array.isArray(data?.submissions) ? data.submissions : []);
    } catch (e: any) {
      setError(e?.response?.data?.error ?? 'Could not load teacher report submissions.');
    } finally { setLoading(false); }
  }, [selectedSchoolCode]);

  useEffect(() => { void load(); }, [load]);

  const download = async (item: any) => {
    setWorking(item.id);
    try {
      const { data } = await api.get('/report-submissions/' + item.id + '/file', { responseType: 'arraybuffer' });
      if (!FileSystem.documentDirectory) throw new Error('Local document storage is unavailable.');
      const folder = FileSystem.documentDirectory + 'teacher-report-submissions/';
      await FileSystem.makeDirectoryAsync(folder, { intermediates: true }).catch(() => undefined);
      const uri = folder + item.file_name.replace(/[^a-z0-9._-]/gi, '-');
      const bytes = new Uint8Array(data);
      await FileSystem.writeAsStringAsync(uri, bytesToBase64(bytes), { encoding: FileSystem.EncodingType.Base64 });
      if (!(await Sharing.isAvailableAsync())) throw new Error('File sharing is not available on this device.');
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: item.file_name, UTI: 'com.adobe.pdf' });
    } catch (e: any) {
      Alert.alert('Download failed', e?.response?.data?.error ?? e?.message ?? 'Could not download this report.');
    } finally { setWorking(''); }
  };

  const review = async (item: any, status: 'accepted' | 'returned') => {
    const note = notes[item.id]?.trim() ?? '';
    if (status === 'returned' && !note) {
      Alert.alert('Reason required', 'Enter a reason before returning this report to the teacher.');
      return;
    }
    setWorking(item.id);
    setError('');
    try {
      await api.patch('/report-submissions/' + item.id + '/review', {
        school_code: selectedSchoolCode, status, review_note: note,
      });
      await load();
      Alert.alert(status === 'accepted' ? 'Report accepted' : 'Report returned',
        status === 'accepted' ? 'The submission has been accepted.' : 'The teacher can see the return reason and submit a corrected report.');
    } catch (e: any) {
      setError(e?.response?.data?.error ?? 'Could not update the submission.');
    } finally { setWorking(''); }
  };

  if (loading) return <Loader />;
  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <AppHeader title="Teacher Report Submissions" subtitle="Administrator inbox · Review uploaded PDFs" />
      <ScrollView contentContainerStyle={{ padding: Spacing.md }}>
        {!selectedSchoolCode && <Empty message="Select a school to view its report submissions." />}
        {!!error && <Card style={{ marginBottom: Spacing.sm }}><Text style={{ color: Colors.error }}>{error}</Text><Btn label="Retry" variant="outline" onPress={() => load()} /></Card>}
        {selectedSchoolCode && submissions.length === 0 && <Empty message="No teacher reports have been submitted for this school." />}
        {submissions.map(item => (
          <Card key={item.id} style={{ marginBottom: Spacing.sm }}>
            <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800' }}>{item.class_name} · {item.term_name} · {item.academic_year}</Text>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm, marginTop: 4 }}>{item.teacher_name} ({item.teacher_username})</Text>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: 3 }}>{item.file_name} · {item.roster_student_count} students · {(Number(item.file_size) / 1024).toFixed(1)} KB</Text>
            <Text style={{ color: item.status === 'submitted' ? Colors.primary : Colors.error, fontWeight: '700', marginTop: Spacing.xs }}>Status: {item.status}</Text>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>Submitted: {new Date(item.submitted_at).toLocaleString()}</Text>
            {!!item.review_note && <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm, marginTop: 5 }}>Review note: {item.review_note}</Text>}
            <Btn label={working === item.id ? 'Working…' : 'Download / view PDF'} variant="outline" onPress={() => download(item)} disabled={!!working} style={{ marginTop: Spacing.sm }} />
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
