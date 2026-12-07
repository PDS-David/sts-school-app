import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '../../components/UI';
import { Colors, Spacing, Fonts } from '../../theme';
import { AppHeader } from '../../components/AppHeader';
import { useAuth } from '../../api/AuthContext';
import { useAttendanceAccess } from '../../components/AttendanceAccess';
import api from '../../api/client';
import { hasTeacherClassReportingAccess } from '../../utils/teacherReporting';

const ITEMS: { icon: keyof typeof Ionicons.glyphMap; label: string; sub: string; screen: string; color: string }[] = [
  { icon: 'checkmark-done-circle-outline', label: 'Reporting Completeness', sub: 'See entered marks and identify outstanding student subject records for each approved class', screen: 'TeacherAnalytics', color: '#00838F' },
  { icon: 'cloud-upload-outline', label: 'Generate & Submit Reports', sub: 'Prepare report data for offline PDF generation, then upload the completed file to your administrator', screen: 'TeacherReportSubmission', color: '#5E35B1' },
  { icon: 'book-outline', label: 'Manage Subjects', sub: 'Add subjects to your assigned class or remove subjects while preserving academic history', screen: 'TeacherSubjects', color: '#4527A0' },
  { icon: 'person-add-outline', label: 'Add Student', sub: 'Create a student record in your assigned physical class', screen: 'AddStudent', color: '#2E7D32' },
  { icon: 'people-outline', label: 'Student Reports', sub: 'Select a student in your assigned physical class and generate their report', screen: 'Students', color: '#1565C0' },
  { icon: 'create-outline', label: 'Enter / Edit Scores', sub: 'Record continuous assessment and examination scores', screen: 'ScoreEntry', color: '#C62828' },
  { icon: 'chatbubble-outline', label: 'Subject Remarks', sub: 'Add or edit your subject remark for each student (marks are not changed)', screen: 'SubjectRemarks', color: '#AD1457' },
  { icon: 'calendar-outline', label: 'Attendance', sub: 'Record and correct students’ attendance', screen: 'Attendance', color: '#E65100' },
  { icon: 'chatbox-ellipses-outline', label: 'Report Remarks', sub: 'Edit the class-teacher remark and view the principal/head-teacher remark', screen: 'ReportRemarks', color: '#6A1B9A' },
  { icon: 'swap-vertical-outline', label: 'Promote / Retain / Demote', sub: "Required first step: confirm each student's current-year placement by promoting, retaining or demoting (choose the class first if you have more than one)", screen: 'PromoteStudents', color: '#00695C' },
];

export default function TeacherClassesScreen({ navigation }: any) {
  const { user } = useAuth();
  const attendanceAccess = useAttendanceAccess();
  useEffect(() => navigation.addListener?.('focus', attendanceAccess.refresh), [navigation, attendanceAccess.refresh]);
  const [classTeacherClasses, setClassTeacherClasses] = useState<string[]>([]);
  const [scopeLoaded, setScopeLoaded] = useState(user?.role !== 'teacher');

  useEffect(() => {
    let cancelled = false;
    if (user?.role !== 'teacher') {
      setClassTeacherClasses([]);
      setScopeLoaded(true);
      return;
    }
    setScopeLoaded(false);
    api.get('/academic/classes', { params: { scope: 'attendance' } })
      .then(({ data }) => {
        if (!cancelled) setClassTeacherClasses((data.classes ?? []).map((item: any) => item.name));
      })
      .catch(() => {
        if (!cancelled) setClassTeacherClasses([]);
      })
      .finally(() => { if (!cancelled) setScopeLoaded(true); });
    return () => { cancelled = true; };
  }, [user?.id, user?.role, user?.school_code]);

  const hasClassTeacherAccess = hasTeacherClassReportingAccess(classTeacherClasses);
  // Subject remarks is available to every approved subject teacher; class-level actions require class-teacher scope.
  const visibleItems = user?.role === 'teacher' && !hasClassTeacherAccess
    ? ITEMS.filter(item => item.screen === 'TeacherAnalytics' || item.screen === 'TeacherReportSubmission' || item.screen === 'Students' || item.screen === 'ScoreEntry' || item.screen === 'SubjectRemarks')
    : ITEMS;
  const menuItems = ITEMS.filter(item => item.screen === 'Attendance' ? attendanceAccess.canTakeAttendance : visibleItems.includes(item));
  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <AppHeader title="Student Reports" />
      <ScrollView contentContainerStyle={{ padding: Spacing.md }}>
        {user?.role === 'teacher' && !scopeLoaded ? <Text style={styles.sub}>Loading approved reporting access…</Text> : null}
        {menuItems.map((it) => (
          <TouchableOpacity key={it.label} onPress={() => navigation.navigate(it.screen)} activeOpacity={0.8}>
            <Card style={styles.row}>
              <View style={[styles.iconWrap, { backgroundColor: it.color + '20' }]}>
                <Ionicons name={it.icon} size={22} color={it.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{it.label}</Text>
                <Text style={styles.sub}>{it.sub}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Colors.textSub} />
            </Card>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  iconWrap: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: Fonts.sizes.md, fontWeight: '700', color: Colors.text },
  sub: { fontSize: Fonts.sizes.xs, color: Colors.textSub, marginTop: 2 },
});
