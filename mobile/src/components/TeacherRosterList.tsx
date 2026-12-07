import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/client';
import { useAuth } from '../api/AuthContext';
import { Card, Btn, Empty, Loader } from './UI';
import { Colors, Fonts, Spacing } from '../theme';
import { getTeacherRosterClassNames, groupTeacherRoster, type TeacherRosterClass, type TeacherRosterStudent } from '../utils/teacherRoster';

export default function TeacherRosterList({
  navigation,
  onStudentPress,
  refreshKey = 0,
}: {
  navigation: any;
  onStudentPress: (student: TeacherRosterStudent) => void;
  refreshKey?: number;
}) {
  const { user } = useAuth();
  const [classes, setClasses] = useState<TeacherRosterClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [classTeacherClasses, setClassTeacherClasses] = useState<string[]>([]);
  const [confirmingClass, setConfirmingClass] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      // Both endpoints derive the teacher's exact school and approved assignment scope.
      // No client-supplied school or legacy assigned_class value can widen this roster.
      const [classResponse, rosterResponse, attendanceClassesResponse] = await Promise.all([
        api.get('/academic/classes'),
        api.get('/students'),
        api.get('/academic/classes', { params: { scope: 'attendance' } }),
      ]);
      const names = getTeacherRosterClassNames(classResponse.data ?? {});
      setClasses(groupTeacherRoster(names, rosterResponse.data?.students ?? []));
      setClassTeacherClasses((attendanceClassesResponse.data.classes ?? []).map((item: any) => item.name));
    } catch (e: any) {
      setError(e?.response?.data?.error ?? 'Could not load your assigned classes and students. Check your connection and retry.');
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.school_code]);

  useEffect(() => {
    void load();
    const unsubscribe = navigation?.addListener?.('focus', () => { void load(); });
    return () => { if (typeof unsubscribe === 'function') unsubscribe(); };
  }, [load, navigation, retry, refreshKey]);

  const confirmClassList = (className: string, undecidedCount: number) => {
    Alert.alert(
      'Confirm class list?',
      `You are choosing to confirm the current active list for ${className}. This will retain the placement of ${undecidedCount} student(s) who do not yet have a decision for the current academic year. Existing decisions will not change. Continue?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Confirm class list', onPress: () => {
          setConfirmingClass(className);
          api.post('/students/report-roster/confirm-class', { class_name: className })
            .then(({ data }) => {
              Alert.alert('Class list confirmed', `${data.confirmed} confirmed; ${data.already_decided} already had a decision.`);
              void load();
            })
            .catch((e: any) => Alert.alert('Could not confirm class list', e?.response?.data?.error ?? 'Check your connection and try again.'))
            .finally(() => setConfirmingClass(null));
        } },
      ],
    );
  };

  if (loading) return <Loader />;
  if (error) return (
    <Card style={{ marginBottom: Spacing.md }}>
      <Empty message={error} />
      <Btn label="Retry assigned roster" variant="outline" onPress={() => setRetry(value => value + 1)} />
    </Card>
  );
  if (!classes.length) return (
    <Card style={{ marginBottom: Spacing.md }}>
      <Empty message="No approved teaching classes are currently assigned to this account. Contact the school if this is unexpected." />
    </Card>
  );

  return (
    <View>
      {classes.map(group => (
        <Card key={group.name} style={{ marginBottom: Spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.sm }}>
            <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800' }}>{group.name}</Text>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>{group.students.length} student{group.students.length === 1 ? '' : 's'}</Text>
          </View>
          {classTeacherClasses.includes(group.name) && group.students.some(student => !(student as any).roster_progression_saved && !(student as any).roster_decision) && (
            <View style={{ marginBottom: Spacing.sm }}>
              <Btn
                label={confirmingClass === group.name ? 'Confirming…' : `Confirm class list (${group.students.filter(student => !(student as any).roster_progression_saved && !(student as any).roster_decision).length} undecided)`}
                onPress={() => confirmClassList(group.name, group.students.filter(student => !(student as any).roster_progression_saved && !(student as any).roster_decision).length)}
                disabled={!!confirmingClass}
              />
              <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: 4 }}>Optional: review this class, then choose to confirm placements in one action.</Text>
            </View>
          )}
          {group.students.length === 0 ? (
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm }}>No active students in this class yet.</Text>
          ) : group.students.map(student => (
            <TouchableOpacity
              key={student.id}
              onPress={() => onStudentPress(student)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Open records for ${student.full_name}, admission number ${student.admission_number ?? 'not supplied'}`}
              style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.sm, borderTopWidth: 1, borderTopColor: Colors.border, gap: Spacing.sm }}
            >
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.primary + '18', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: Colors.primary, fontWeight: '800' }}>{student.full_name?.trim()?.[0]?.toUpperCase() ?? '?'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700' }}>{student.full_name}</Text>
                <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs }}>Admission No: {student.admission_number || 'Not recorded'}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Colors.textSub} />
            </TouchableOpacity>
          ))}
        </Card>
      ))}
    </View>
  );
}
