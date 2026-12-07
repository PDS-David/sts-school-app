import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/client';
import { Card, Btn, Input, SectionHeader, ActionableError } from '../../components/UI';
import { Colors, Fonts, Spacing } from '../../theme';

type Subject = { id: number; name: string; code?: string | null; selected_for_class?: boolean };
type Suggestion = { id: number; name: string; score: number };

export default function TeacherSubjectsScreen() {
  const [classes, setClasses] = useState<string[]>([]);
  const [className, setClassName] = useState('');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [schoolSubjects, setSchoolSubjects] = useState<Subject[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [classRetry, setClassRetry] = useState(0);
  const [subjectRetry, setSubjectRetry] = useState(0);

  // Suggest existing school subjects while typing so wording differences
  // ("Maths", "Eng Lang") resolve to the real subject instead of a duplicate.
  useEffect(() => {
    const typed = name.trim();
    if (typed.length < 2) { setSuggestions([]); return; }
    let cancelled = false;
    const timer = setTimeout(() => {
      api.get('/academic/subject-suggestions', { params: { q: typed } })
        .then(({ data }) => { if (!cancelled) setSuggestions((data.suggestions ?? []).filter((x: Suggestion) => x.name.toLowerCase() !== typed.toLowerCase())); })
        .catch(() => { if (!cancelled) setSuggestions([]); });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [name]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api.get('/academic/classes', { params: { scope: 'attendance' } })
      .then(({ data }) => {
        if (cancelled) return;
        const names = (data.classes ?? []).map((item: any) => String(item.name));
        setClasses(names);
        setClassName(current => current && names.includes(current) ? current : (names[0] ?? ''));
      })
      .catch((e: any) => { if (!cancelled) setError(e?.response?.data?.error ?? 'Could not load your assigned classes.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [classRetry]);

  const loadSubjects = useCallback(async () => {
    if (!className) { setSubjects([]); setSchoolSubjects([]); return; }
    setError('');
    // Do not display the previous class's selected flags while the next
    // class catalogue is loading or if its request fails.
    setSubjects([]);
    setSchoolSubjects([]);
    try {
      const { data } = await api.get('/academic/class-subjects', { params: { class_name: className } });
      setSubjects(data.subjects ?? []);
      const all = await api.get('/academic/subjects', { params: { class_name: className } });
      setSchoolSubjects(all.data.subjects ?? []);
    } catch (e: any) {
      setError(e?.response?.data?.error ?? `Could not load this class's reporting subjects.`);
    }
  }, [className, subjectRetry]);

  useEffect(() => { loadSubjects(); }, [loadSubjects]);

  const addSubject = async () => {
    if (saving || !className || !name.trim()) return;
    setSaving(true);
    setError('');
    try {
      await api.post('/academic/class-subjects', { class_name: className, name: name.trim(), code: code.trim() || undefined });
      setName('');
      setCode('');
      await loadSubjects();
    } catch (e: any) {
      setError(e?.response?.data?.error ?? 'Could not add this subject.');
    } finally { setSaving(false); }
  };

  const selectSubject = async (subject: Subject) => {
    if (saving || !className) return;
    setSaving(true);
    setError('');
    try {
      await api.post('/academic/class-subjects', { class_name: className, name: subject.name, code: subject.code || undefined });
      setName('');
      setSuggestions([]);
      await loadSubjects();
    } catch (e: any) {
      setError(e?.response?.data?.error ?? 'Could not select this subject.');
    } finally { setSaving(false); }
  };

  const removeSubject = (subject: Subject) => {
    Alert.alert('Remove subject from class?', 'This hides the subject from future entry in this class. Existing marks and reports are retained.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        try {
          await api.delete('/academic/class-subjects/' + subject.id, { params: { class_name: className } });
          await loadSubjects();
        } catch (e: any) {
          setError(e?.response?.data?.error ?? 'Could not remove this subject.');
        }
      } },
    ]);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <SectionHeader title="Manage class subjects" />
      <Card style={styles.card}>
        <Text style={styles.label}>Assigned class</Text>
        {loading ? <Text style={styles.hint}>Loading classes…</Text> : classes.length ? (
          <Picker selectedValue={className} onValueChange={setClassName} style={styles.picker}>
            {classes.map(value => <Picker.Item key={value} label={value} value={value} />)}
          </Picker>
        ) : <ActionableError message="No approved class-teacher allocation is available for subject management." context="subjects" onRetry={() => setClassRetry(value => value + 1)} retryLabel="Reload classes" />}
        <SectionHeader title="Add a subject" />
        <Input label="Subject name" value={name} onChangeText={setName} placeholder="e.g. Business Studies" />
        <Input label="Subject code (optional)" value={code} onChangeText={setCode} placeholder="e.g. BUS" />
        {suggestions.length ? (
          <View style={styles.chips}>
            <Text style={styles.hint}>Did you mean:</Text>
            {suggestions.map(item => (
              <TouchableOpacity key={item.id} style={styles.chip} onPress={() => setName(item.name)} accessibilityRole="button" accessibilityLabel={'Use ' + item.name}>
                <Text style={styles.chipText}>{item.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
        <Btn label={saving ? 'Adding…' : 'Add subject to class'} onPress={addSubject} loading={saving} disabled={saving || !className || !name.trim()} />
        {error ? <ActionableError message={error} context="subjects" onRetry={() => {
          if (!classes.length) setClassRetry(value => value + 1);
          else setSubjectRetry(value => value + 1);
        }} retryLabel="Reload subjects" /> : null}
      </Card>
      <SectionHeader title={className ? className + ' subjects' : 'Subjects'} />
      {subjects.map(subject => (
        <Card key={subject.id} style={styles.subject}>
          <View style={styles.subjectText}>
            <Text style={styles.subjectName}>{subject.name}</Text>
            {subject.code ? <Text style={styles.hint}>{subject.code}</Text> : null}
          </View>
          <TouchableOpacity onPress={() => removeSubject(subject)} accessibilityRole="button" accessibilityLabel={'Remove ' + subject.name + ' from ' + className} style={styles.remove}>
            <Ionicons name="remove-circle-outline" size={22} color={Colors.error} />
          </TouchableOpacity>
        </Card>
      ))}
      <SectionHeader title="All school subjects — tap to select for this class" />
      {schoolSubjects.filter(subject => !subject.selected_for_class).map(subject => (
        <TouchableOpacity key={subject.id} onPress={() => selectSubject(subject)} accessibilityRole="button" accessibilityLabel={'Select ' + subject.name + ' for ' + className}>
          <Card style={styles.subject}>
            <View style={styles.subjectText}>
              <Text style={styles.subjectName}>{subject.name}</Text>
              {subject.code ? <Text style={styles.hint}>{subject.code}</Text> : null}
            </View>
            <Ionicons name="add-circle-outline" size={22} color={Colors.primary} />
          </Card>
        </TouchableOpacity>
      ))}
      {!loading && className && subjects.length === 0 && !error ? <ActionableError message={`No reporting subjects are selected for ${className} yet. Select one or more school subjects above before entering marks.`} context="subjects" onRetry={() => setSubjectRetry(value => value + 1)} retryLabel="Reload subjects" /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.md, paddingBottom: Spacing.xl },
  card: { marginBottom: Spacing.md },
  label: { color: Colors.textSub, fontSize: Fonts.sizes.sm, fontWeight: '600' },
  picker: { marginBottom: Spacing.sm },
  hint: { color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: 3 },
  error: { color: Colors.error, fontSize: Fonts.sizes.sm, marginTop: Spacing.sm },
  subject: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.xs },
  subjectText: { flex: 1 },
  subjectName: { color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '600' },
  remove: { padding: Spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.xs, marginBottom: Spacing.sm },
  chip: { paddingHorizontal: Spacing.sm, paddingVertical: 4, borderRadius: 14, borderWidth: 1, borderColor: Colors.primary },
  chipText: { color: Colors.primary, fontSize: Fonts.sizes.sm, fontWeight: '600' },
});
