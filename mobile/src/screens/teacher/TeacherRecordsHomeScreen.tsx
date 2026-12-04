import React, { useEffect, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/client';
import { useAuth } from '../../api/AuthContext';
import { AppHeader } from '../../components/AppHeader';
import TeacherRosterList from '../../components/TeacherRosterList';
import { Card } from '../../components/UI';
import { Colors, Fonts, Spacing } from '../../theme';
import type { TeacherRosterStudent } from '../../utils/teacherRoster';

const ENTRY_ACTIONS = [
  { label: 'Enter / edit CA and examination marks', screen: 'ScoreEntry', icon: 'create-outline' as const },
  { label: 'Enter / edit subject remarks', screen: 'SubjectRemarks', icon: 'chatbubble-outline' as const },
];

export default function TeacherRecordsHomeScreen({ navigation }: any) {
  const { user } = useAuth();
  const [classTeacherAccess, setClassTeacherAccess] = useState(false);
  const [scopeLoading, setScopeLoading] = useState(user?.role === 'teacher');

  useEffect(() => {
    let active = true;
    if (user?.role !== 'teacher') {
      setClassTeacherAccess(true);
      setScopeLoading(false);
      return;
    }
    setScopeLoading(true);
    api.get('/academic/classes', { params: { scope: 'attendance' } })
      .then(({ data }) => { if (active) setClassTeacherAccess((data.classes ?? []).length > 0); })
      .catch(() => { if (active) setClassTeacherAccess(false); })
      .finally(() => { if (active) setScopeLoading(false); });
    return () => { active = false; };
  }, [user?.id, user?.school_code, user?.role]);

  const openStudent = (student: TeacherRosterStudent) => {
    navigation.navigate('TeacherStudentRecord', { studentId: student.id });
  };

  const actions = [
    ...ENTRY_ACTIONS,
    ...(classTeacherAccess ? [
      { label: 'Record / correct attendance', screen: 'Attendance', icon: 'calendar-outline' as const },
      { label: 'Enter class teacher remarks', screen: 'ReportRemarks', icon: 'chatbox-ellipses-outline' as const },
    ] : []),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <AppHeader title="Student Records" subtitle="Your approved classes, students and reporting tools" />
      <ScrollView contentContainerStyle={{ padding: Spacing.md, paddingBottom: Spacing.xl }}>
        <Card style={{ marginBottom: Spacing.md }}>
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800', marginBottom: Spacing.xs }}>Enter or correct academic records</Text>
          <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm, lineHeight: 19, marginBottom: Spacing.sm }}>
            These open the existing reporting forms. The server limits each teacher to the classes and subjects approved for their account.
          </Text>
          {scopeLoading ? <Text style={{ color: Colors.textSub }}>Checking your approved reporting permissions…</Text> : actions.map(action => (
            <TouchableOpacity key={action.screen} onPress={() => navigation.navigate(action.screen)} activeOpacity={0.75}
              style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.sm, borderTopWidth: 1, borderTopColor: Colors.border, gap: Spacing.sm }}>
              <Ionicons name={action.icon} size={20} color={Colors.primary} />
              <Text style={{ flex: 1, color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '700' }}>{action.label}</Text>
              <Ionicons name="chevron-forward" size={18} color={Colors.textSub} />
            </TouchableOpacity>
          ))}
        </Card>

        <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800', marginBottom: Spacing.sm }}>Select an individual student</Text>
        <TeacherRosterList navigation={navigation} onStudentPress={openStudent} />
        <TouchableOpacity onPress={() => navigation.navigate('ReportsHome')} style={{ padding: Spacing.md, alignItems: 'center' }}>
          <Text style={{ color: Colors.primary, fontWeight: '700' }}>Open additional reporting tools</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}
