import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  RefreshControl, TextInput, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Picker } from '@react-native-picker/picker';
import api from '../api/client';
import { useAuth } from '../api/AuthContext';
import { Loader, Empty, Badge, Btn } from '../components/UI';
import { Colors, Spacing, Fonts, Radius } from '../theme';
import { useAdminSchool } from '../api/AdminSchoolContext';
import { SchoolSwitcherBar } from '../components/SchoolSwitcherBar';
import { FAB } from '../components/FAB';
import { PageContainer } from '../components/layout';
import { teacherStudentReportDestination } from '../utils/teacherReporting';

interface Student {
  id: string; full_name: string; class_name: string;
  admission_number: string; gender?: string;
}

export default function StudentsScreen({ navigation }: any) {
  const { selectedSchoolCode } = useAdminSchool();
  const { user } = useAuth();
  const [students,  setStudents]  = useState<Student[]>([]);
  const [filtered,  setFiltered]  = useState<Student[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [refreshing,setRefreshing]= useState(false);
  const [search,    setSearch]    = useState('');
  const [selectedClass, setSelectedClass] = useState('all');
  const [loadError, setLoadError] = useState('');
  // Classes this teacher is the approved class teacher of (only they may remove students).
  const [classTeacherClasses, setClassTeacherClasses] = useState<string[]>([]);

  useEffect(() => {
    if (user?.role !== 'teacher') return;
    api.get('/academic/classes', { params: { scope: 'attendance' } })
      .then(({ data }) => setClassTeacherClasses((data.classes ?? []).map((c: any) => String(c.name))))
      .catch(() => setClassTeacherClasses([]));
  }, [user?.role]);

  const removeStudent = (student: Student) => {
    Alert.alert(
      'Remove student?',
      student.full_name + ' will be removed from ' + student.class_name + '. Existing marks and reports are kept and an administrator can restore the student.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: async () => {
          try {
            await api.delete('/students/' + student.id);
            setStudents(current => current.filter(item => item.id !== student.id));
          } catch (e: any) {
            Alert.alert('Could not remove student', e?.response?.data?.error ?? 'Please try again.');
          }
        } },
      ],
    );
  };

  // Compact switcher lives in the native header now, not as a full-width
  // block in the content area — see SchoolSwitcherBar.tsx's `compact` doc.
  useEffect(() => {
    navigation.setOptions({ headerRight: user?.role === 'admin' ? () => <SchoolSwitcherBar compact /> : undefined });
  }, [navigation]);

  const fetch = async () => {
    setLoadError('');
    if (user?.role === 'admin' && !selectedSchoolCode) { setStudents([]); setFiltered([]); setLoading(false); setRefreshing(false); return; }
    try {
      // Admin has no school of their own — pass whichever one is selected in
      // the switcher, so this always shows exactly one school's students
      // rather than every student across both schools blended together.
      const { data } = await api.get('/students', { params: { school_code: selectedSchoolCode ?? undefined } });
      setStudents(data.students ?? []);
      setFiltered(data.students ?? []);
    } catch (e: any) {
      setLoadError(e?.response?.data?.error ?? 'Could not load the student roster. Check your connection and retry.');
    } finally { setLoading(false); setRefreshing(false); }
  };

  useEffect(() => { fetch(); }, [selectedSchoolCode]);

  useEffect(() => {
    if (selectedClass !== 'all' && !students.some(student => student.class_name === selectedClass)) {
      setSelectedClass('all');
    }
  }, [students, selectedClass]);

  useEffect(() => {
    const q = search.toLowerCase();
    setFiltered(students.filter(s =>
      (selectedClass === 'all' || s.class_name === selectedClass) &&
      (s.full_name.toLowerCase().includes(q) ||
      (s.admission_number ?? '').toLowerCase().includes(q) ||
      s.class_name.toLowerCase().includes(q))
    ));
  }, [search, students, selectedClass]);

  const rosterClasses = [...new Set(students.map(student => student.class_name).filter(Boolean))].sort();

  if (loading) return <Loader />;

  return (
    <View style={styles.container}>
      <PageContainer style={{ flex: 1 }}>
        {user?.role === 'admin' && !selectedSchoolCode ? <View style={{ padding: Spacing.lg }}><Text style={{ color: Colors.text, fontWeight: '700' }}>Select a school above to view its students.</Text></View> : <>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={Colors.textSub} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search name, class, admission…"
            value={search}
            onChangeText={setSearch}
            placeholderTextColor={Colors.textSub}
          />
        </View>
        {rosterClasses.length > 0 && (
          <View style={styles.classFilter}>
            <Text style={styles.classFilterLabel}>Authorized Class</Text>
            <Picker
              selectedValue={selectedClass}
              onValueChange={value => setSelectedClass(String(value))}
              accessibilityLabel="Select an authorized class"
            >
              <Picker.Item label="All authorized classes" value="all" />
              {rosterClasses.map(className => <Picker.Item key={className} label={className} value={className} />)}
            </Picker>
          </View>
        )}
        {loadError ? (
          <View style={{ padding: Spacing.md }}>
            <Empty message={loadError} />
            <Btn label="Retry student roster" variant="outline" onPress={() => { setLoading(true); fetch(); }} />
          </View>
        ) : <FlatList
          data={filtered}
          keyExtractor={s => s.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetch(); }} />}
          ListEmptyComponent={<Empty message="No students found" />}
          renderItem={({ item: s }) => (
            <TouchableOpacity
              style={styles.row}
              onPress={() => {
                const destination = teacherStudentReportDestination(user?.role);
                if (destination === 'TeacherReport') navigation.navigate('TeacherStudentRecord', { studentId: s.id });
                else navigation.navigate('StudentDetail', { studentId: s.id });
              }}
              activeOpacity={0.7}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{s.full_name[0]}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{s.full_name}</Text>
                <Text style={styles.meta}>{s.class_name}  ·  {s.admission_number ?? '—'}</Text>
              </View>
              {user?.role === 'teacher' && classTeacherClasses.includes(s.class_name) ? (
                <TouchableOpacity
                  onPress={() => removeStudent(s)}
                  accessibilityRole="button"
                  accessibilityLabel={'Remove ' + s.full_name + ' from ' + s.class_name}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="trash-outline" size={20} color={Colors.error} />
                </TouchableOpacity>
              ) : null}
              <Ionicons name="chevron-forward" size={18} color={Colors.textSub} />
            </TouchableOpacity>
          )}
        />}
        </>}
      </PageContainer>
      {user?.role === 'admin' && <FAB actions={[{ icon: 'person-add', label: 'Enroll Student', onPress: () => navigation.navigate('AddStudent') }]} />}
      {user?.role === 'teacher' && classTeacherClasses.length > 0 && <FAB actions={[{ icon: 'person-add', label: 'Add Student', onPress: () => navigation.navigate('AddStudent') }]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: Colors.background },
  searchBar:   { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.card, margin: Spacing.sm, borderRadius: Radius.md, paddingHorizontal: Spacing.md, gap: Spacing.sm, borderWidth: 1, borderColor: Colors.border },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: Fonts.sizes.md, color: Colors.text },
  classFilter: { marginHorizontal: Spacing.sm, marginBottom: Spacing.sm, paddingHorizontal: Spacing.sm, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, backgroundColor: Colors.card },
  classFilterLabel: { fontSize: Fonts.sizes.xs, color: Colors.textSub, fontWeight: '700', paddingTop: Spacing.xs },
  row:         { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.card, marginHorizontal: Spacing.sm, marginBottom: 6, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.md, elevation: 1 },
  avatar:      { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText:  { color: Colors.white, fontWeight: '800', fontSize: Fonts.sizes.lg },
  name:        { fontSize: Fonts.sizes.md, fontWeight: '700', color: Colors.text },
  meta:        { fontSize: Fonts.sizes.sm, color: Colors.textSub, marginTop: 2 },
});
