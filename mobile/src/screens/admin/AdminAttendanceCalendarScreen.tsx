import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import api from '../../api/client';
import { useAdminSchool } from '../../api/AdminSchoolContext';
import { AppHeader } from '../../components/AppHeader';
import { Btn, Card, Empty, Loader } from '../../components/UI';
import { Colors, Spacing } from '../../theme';

type Term = { id: number; name: string; academic_year: string; start_date: string | null; end_date: string | null; is_current?: boolean };
const parseDates = (value: string) => [...new Set(value.split(/[\s,;]+/).map(x => x.trim()).filter(Boolean))];
export default function AdminAttendanceCalendarScreen() {
  const { selectedSchoolCode } = useAdminSchool();
  const [terms, setTerms] = useState<Term[]>([]);
  const [termId, setTermId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [openDays, setOpenDays] = useState('');
  const [holidays, setHolidays] = useState('');
  const [closedDays, setClosedDays] = useState('');
  const [summary, setSummary] = useState<any>(null);
  const [term, setTerm] = useState<Term | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const load = useCallback(async (preferredTermId?: string) => {
    if (!selectedSchoolCode) { setTerms([]); setLoading(false); setError('Select a school to configure its attendance calendar.'); return; }
    setLoading(true); setError('');
    try {
      const { data } = await api.get('/academic/terms', { params: { school_code: selectedSchoolCode } });
      const next: Term[] = Array.isArray(data.terms) ? data.terms : [];
      setTerms(next);
      const selected = next.find(t => String(t.id) === (preferredTermId ?? termId)) ?? next.find(t => t.is_current) ?? next[0];
      if (!selected) { setTerm(null); setTermId(''); setStartDate(''); setEndDate(''); setOpenDays(''); setHolidays(''); setClosedDays(''); setSummary(null); return; }
      setTermId(String(selected.id));
      const result = await api.get('/attendance-calendar', { params: { school_code: selectedSchoolCode, term_id: selected.id } });
      setTerm(result.data.term);
      setStartDate(String(result.data.term.start_date ?? '').slice(0,10));
      setEndDate(String(result.data.term.end_date ?? '').slice(0,10));
      setOpenDays((result.data.days ?? []).filter((x: any) => x.day_type === 'open').map((x: any) => String(x.date).slice(0,10)).join('\n'));
      setHolidays((result.data.days ?? []).filter((x: any) => x.day_type === 'holiday').map((x: any) => String(x.date).slice(0,10)).join('\n'));
      setClosedDays((result.data.days ?? []).filter((x: any) => x.day_type === 'closed').map((x: any) => String(x.date).slice(0,10)).join('\n'));
      setSummary(result.data.summary ?? null);
    } catch (e: any) { setError(e?.response?.data?.error ?? 'Could not load this attendance calendar.'); }
    finally { setLoading(false); }
  }, [selectedSchoolCode, termId]);
  useEffect(() => { void load(); }, [selectedSchoolCode]);
  const selectTerm = (value: string) => { setTermId(value); void load(value); };
  const save = async () => {
    if (!selectedSchoolCode || !termId) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const datePattern = /^\\d{4}-\\d{2}-\\d{2}$/;
      if (!datePattern.test(startDate) || !datePattern.test(endDate)) {
        setError('Enter the school-approved term start and end dates in YYYY-MM-DD format. No dates will be assumed.');
        return;
      }
      const { data: termData } = await api.put(`/academic/terms/${termId}`, { start_date: startDate, end_date: endDate });
      setTerm(termData.term);
      const { data } = await api.put('/attendance-calendar', { school_code: selectedSchoolCode, term_id: Number(termId), open_days: parseDates(openDays), holidays: parseDates(holidays), closed_days: parseDates(closedDays) });
      setNotice(`Calendar saved. ${data.days_opened} school day(s) have opened so far; future opening dates remain scheduled.`);
      await load(termId);
    } catch (e: any) { setError(e?.response?.data?.error ?? 'Could not save the attendance calendar. Check the dates and try again.'); }
    finally { setSaving(false); }
  };
  if (loading) return <Loader />;
  return <View style={{ flex: 1, backgroundColor: Colors.background }}>
    <AppHeader title="Attendance Calendar" subtitle="Configure approved school days separately for each school and term" />
    <ScrollView contentContainerStyle={{ padding: Spacing.md, gap: Spacing.sm }}>
      {!selectedSchoolCode && <Empty message="Select Primary or Secondary using the school switcher before continuing." />}
      {!!error && <Card><Text accessibilityRole="alert" style={{ color: Colors.error }}>{error}</Text><Btn label="Retry" variant="outline" onPress={() => load()} /></Card>}
      {!!notice && <Card><Text style={{ color: Colors.success }}>{notice}</Text></Card>}
      {!!selectedSchoolCode && <>
        <Card>
          <Text style={{ color: Colors.text, fontWeight: '800' }}>School and term</Text>
          <Text style={{ color: Colors.textSub, marginTop: 5 }}>School: {selectedSchoolCode === 'primary' ? 'Primary' : 'Secondary'}</Text>
          <Picker selectedValue={termId} onValueChange={selectTerm}>{terms.map(t => <Picker.Item key={t.id} label={t.name + ' · ' + t.academic_year} value={String(t.id)} />)}</Picker>
          <Text style={{ color: Colors.textSub }}>Approved term dates: {term?.start_date ? String(term.start_date).slice(0,10) : 'Not set'} to {term?.end_date ? String(term.end_date).slice(0,10) : 'Not set'}</Text>
                    <Text style={{ color: Colors.text, marginTop: 10, fontWeight: '800' }}>Approved term start date (YYYY-MM-DD)</Text>
          <TextInput value={startDate} onChangeText={setStartDate} placeholder="Enter approved start date" style={{ borderWidth: 1, borderColor: Colors.border, borderRadius: 8, padding: 10, color: Colors.text, marginTop: 6 }} />
          <Text style={{ color: Colors.text, marginTop: 10, fontWeight: '800' }}>Approved term end date (YYYY-MM-DD)</Text>
          <TextInput value={endDate} onChangeText={setEndDate} placeholder="Enter approved end date" style={{ borderWidth: 1, borderColor: Colors.border, borderRadius: 8, padding: 10, color: Colors.text, marginTop: 6 }} />
          <Text style={{ color: Colors.text, marginTop: 10, fontWeight: '800' }}>Opening days (YYYY-MM-DD, one per line)</Text>
          <TextInput multiline value={openDays} onChangeText={setOpenDays} placeholder={'2026-09-01\n2026-09-02'} style={{ minHeight: 110, borderWidth: 1, borderColor: Colors.border, borderRadius: 8, padding: 10, color: Colors.text, marginTop: 6 }} />
          <Text style={{ color: Colors.text, marginTop: 10, fontWeight: '800' }}>Holidays (YYYY-MM-DD, one per line)</Text>
          <TextInput multiline value={holidays} onChangeText={setHolidays} placeholder={'2026-10-01\n2026-12-25'} style={{ minHeight: 80, borderWidth: 1, borderColor: Colors.border, borderRadius: 8, padding: 10, color: Colors.text, marginTop: 6 }} />
          <Text style={{ color: Colors.text, marginTop: 10, fontWeight: '800' }}>Other non-school days (YYYY-MM-DD, one per line)</Text>
          <TextInput multiline value={closedDays} onChangeText={setClosedDays} placeholder={'2026-09-05'} style={{ minHeight: 70, borderWidth: 1, borderColor: Colors.border, borderRadius: 8, padding: 10, color: Colors.text, marginTop: 6 }} />
          <Text style={{ color: Colors.textSub, marginTop: 8 }}>Only explicitly listed opening days count. Weekends are not assumed open or closed. Holidays and other closed days are excluded.</Text>
          {!(Number(summary?.scheduled_open_days ?? 0) > 0) && <Text style={{ color: Colors.error, marginTop: 8 }}>No approved opening days are configured for this term. Attendance remains blocked until the administrator enters the school's approved dates.</Text>}
          <Btn label={saving ? 'Saving calendar…' : 'Save approved calendar'} onPress={save} disabled={saving || !termId} style={{ marginTop: Spacing.md }} />
        </Card>
        <Card><Text style={{ color: Colors.text, fontWeight: '800' }}>Attendance day summary</Text><Text style={{ color: Colors.textSub, marginTop: 6 }}>Days already opened: {summary?.days_opened ?? 0} · Scheduled opening days: {summary?.scheduled_open_days ?? 0} · Holidays: {summary?.holidays ?? 0} · Other closed days: {summary?.closed_days ?? 0}</Text><Text style={{ color: Colors.textSub, marginTop: 6 }}>Days already opened are counted through today in Nigeria time; future opening dates remain scheduled and are not counted until their date arrives.</Text></Card>
      </>}
    </ScrollView>
  </View>;
}
