import React, { useEffect, useState } from 'react';
import { Modal, View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import api from '../../api/client';
import { Card, Btn, Loader } from '../../components/UI';
import { Colors, Spacing, Fonts } from '../../theme';

type Teacher = { id: string; username: string; full_name: string | null; school_code: string | null; requested_teacher_assignments?: Array<{ class_name: string; role: Role; subject_id: number | null }> };
type Option = { id: number; name: string };
type Role = 'class_teacher' | 'subject_teacher';
type Props = { teacher: Teacher | null; onClose: () => void; onComplete: (message: string) => void };

export default function TeacherAllocationReview({ teacher, onClose, onComplete }: Props) {
  const [role, setRole] = useState<Role>('class_teacher');
  const [classes, setClasses] = useState<Option[]>([]);
  const [subjects, setSubjects] = useState<Option[]>([]);
  const [classIds, setClassIds] = useState<number[]>([]);
  const [selectedPairs, setSelectedPairs] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!teacher?.school_code) return () => { active = false; };
    setLoading(true);
    setError('');
    setClasses([]);
    setSubjects([]);
    setClassIds([]);
    setSelectedPairs([]);
    setRole(teacher.requested_teacher_assignments?.[0]?.role ?? 'class_teacher');
    api.get('/registrations/teacher-allocation-options', { params: { school_code: teacher.school_code } })
      .then(({ data }) => {
        if (!active) return;
        const classOptions: Option[] = Array.isArray(data?.classes) ? data.classes : [];
        const subjectOptions: Option[] = Array.isArray(data?.subjects) ? data.subjects : [];
        setClasses(classOptions);
        setSubjects(subjectOptions);
        const requested = teacher.requested_teacher_assignments ?? [];
        if (requested.length) {
          setRole(requested[0].role);
          const requestedNames = [...new Set(requested.map(item => item.class_name))];
          setClassIds(classOptions.filter(item => requestedNames.includes(item.name)).map(item => item.id));
          setSelectedPairs(requested.filter(item => item.subject_id != null).flatMap(item => {
            const cls = classOptions.find(option => option.name === item.class_name);
            return cls ? [String(cls.id) + ':' + String(item.subject_id)] : [];
          }));
        }
        if (!classOptions.length) setError('No classes are configured for this school.');
      })
      .catch((e: any) => {
        if (active) setError(e?.response?.data?.error ?? 'Could not load this school allocation catalogue.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [teacher?.id, teacher?.school_code]);

  // Only class/subject pairs belonging to selected classes can be submitted.
  // Keeping this derived list in one place prevents a stale pair from enabling
  // Save while the filtered request body is actually empty.
  const selectedSubjectPairs = selectedPairs.filter(pair => classIds.includes(Number(pair.split(':')[0])));

  const save = async () => {
    if (!teacher || saving) return;
    if (!classIds.length) { setError('Allocate at least one class.'); return; }
    if (role === 'subject_teacher' && !selectedSubjectPairs.length) {
      setError('Select at least one subject in an approved class.');
      return;
    }
    const assignments = role === 'class_teacher'
      ? classIds.map(class_id => ({ class_id, role, subject_id: null }))
      : selectedSubjectPairs.map(pair => {
          const parts = pair.split(':');
          return { class_id: Number(parts[0]), role, subject_id: Number(parts[1]) };
        });
    setSaving(true);
    setError('');
    try {
      await api.post('/registrations/' + teacher.id + '/allocate', { assignments });
      onComplete((teacher.full_name || teacher.username) + ' now has only the approved teaching assignments.');
    } catch (e: any) {
      setError(e?.response?.data?.error ?? 'Allocation failed. No teaching access was granted.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={!!teacher} animationType="slide" onRequestClose={() => !saving && onClose()}>
      <View style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Card>
            <Text style={styles.title}>Administrator teaching allocation</Text>
            <Text style={styles.meta}>{teacher?.full_name || teacher?.username} · {teacher?.school_code}</Text>
            <Text style={styles.meta}>Registration selections are requests only. Select the actual allocation approved by the school.</Text>
            <Text style={styles.label}>Teacher category</Text>
            <Picker selectedValue={role} onValueChange={value => {
              setRole(value as Role);
              if (value === 'class_teacher') setSelectedPairs([]);
              setError('');
            }}>
              <Picker.Item label="Class Teacher" value="class_teacher" />
              <Picker.Item label="Subject Teacher" value="subject_teacher" />
            </Picker>
            <Text style={styles.label}>Approved classes (select one or more)</Text>
            {loading ? <Loader /> : classes.map(item => (
              <Pressable key={item.id} onPress={() => {
                const selected = classIds.includes(item.id);
                setClassIds(current => selected ? current.filter(value => value !== item.id) : [...current, item.id]);
                if (selected) setSelectedPairs(current => current.filter(pair => Number(pair.split(':')[0]) !== item.id));
              }} style={styles.option}
                accessibilityRole="checkbox" accessibilityState={{ checked: classIds.includes(item.id) }}>
                <Text style={styles.optionText}>{classIds.includes(item.id) ? '☑' : '□'}  {item.name}</Text>
              </Pressable>
            ))}
            {role === 'subject_teacher' && <>
              <Text style={styles.label}>Approved subjects (select one or more)</Text>
              {classes.filter(cls => classIds.includes(cls.id)).map(cls => <View key={cls.id}>
                <Text style={styles.pairHeading}>{cls.name}</Text>
                {subjects.map(subject => {
                  const key = String(cls.id) + ':' + String(subject.id);
                  const checked = selectedPairs.includes(key);
                  return <Pressable key={key} onPress={() => setSelectedPairs(current => checked ? current.filter(value => value !== key) : [...current, key])} style={styles.option}
                    accessibilityRole="checkbox" accessibilityState={{ checked }}>
                    <Text style={styles.optionText}>{checked ? '☑' : '□'}  {subject.name}</Text>
                  </Pressable>;
                })}
              </View>)}
              <Text style={styles.meta}>Select the exact class-and-subject pairs the school is approving.</Text>
            </>}
            {!!error && <Text style={styles.error}>{error}</Text>}
            <View style={styles.actions}>
              <Btn label="Cancel" variant="outline" onPress={onClose} disabled={saving} style={{ flex: 1 }} />
              <Btn label="Allocate & approve" onPress={() => { void save(); }} loading={saving}
                disabled={saving || loading || !classIds.length || (role === 'subject_teacher' && !selectedSubjectPairs.length)}
                style={{ flex: 1 }} />
            </View>
          </Card>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.md },
  title: { fontSize: Fonts.sizes.md, fontWeight: '800', color: Colors.text },
  meta: { fontSize: Fonts.sizes.sm, color: Colors.textSub, marginTop: Spacing.xs },
  label: { fontSize: Fonts.sizes.sm, fontWeight: '700', color: Colors.text, marginTop: Spacing.md },
  option: { paddingVertical: Spacing.sm, borderBottomWidth: 1, borderBottomColor: Colors.border },
  optionText: { fontSize: Fonts.sizes.sm, color: Colors.text },
  pairHeading: { fontSize: Fonts.sizes.sm, fontWeight: '700', color: Colors.text, marginTop: Spacing.sm },
  actions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.md },
  error: { color: Colors.error, marginTop: Spacing.md },
});
