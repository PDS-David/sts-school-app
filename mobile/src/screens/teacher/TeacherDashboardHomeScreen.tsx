import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, TouchableOpacity, Modal } from 'react-native';
import api from '../../api/client';
import { useAuth } from '../../api/AuthContext';
import { Card } from '../../components/UI';
import TeacherRosterList from '../../components/TeacherRosterList';
import { Colors, Spacing, Fonts } from '../../theme';
import { AppHeader } from '../../components/AppHeader';
import type { TeacherRosterStudent } from '../../utils/teacherRoster';
import TeacherStudentRecordScreen from './TeacherStudentRecordScreen';

export default function TeacherDashboardHomeScreen({ navigation }: any) {
  const { user } = useAuth();
  const [term, setTerm] = useState<any>(null);
  const [termError, setTermError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setTermError('');
    api.get('/academic/terms/current')
      .then(({ data }) => { if (active) setTerm(data.term ?? null); })
      .catch(() => { if (active) setTermError('Current term information could not be loaded.'); })
      .finally(() => { if (active) setRefreshing(false); });
    return () => { active = false; };
  }, [user?.id, user?.school_code, refreshKey]);

  const openStudent = (student: TeacherRosterStudent) => setSelectedStudentId(student.id);
  const closeStudentRecord = useCallback(() => {
    setSelectedStudentId(null);
    setRefreshKey(value => value + 1);
  }, []);
  // Reuse the existing Reports stack for record-entry screens while keeping the
  // selected student's record in a dashboard modal. No duplicate navigation
  // stack or teacher-reporting implementation is introduced.
  const recordNavigation = useMemo(() => ({
    addListener: () => () => {},
    navigate: (screen: string, params?: any) => {
      setSelectedStudentId(null);
      navigation.getParent()?.navigate('ReportsTab', { screen, params });
    },
    goBack: closeStudentRecord,
  }), [navigation, closeStudentRecord]);

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <AppHeader
        title={`Hi, ${user?.username ?? ''}`}
        subtitle={term ? `${term.name} · ${term.academic_year}` : 'Your assigned teaching classes'}
      />
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {
          setRefreshing(true);
          setRefreshKey(value => value + 1);
        }} />}
      >
        <View style={{ padding: Spacing.md }}>
          {!!termError && <Card style={{ marginBottom: Spacing.sm }}>
            <Text style={{ color: Colors.error, fontSize: Fonts.sizes.sm }}>{termError}</Text>
            <TouchableOpacity onPress={() => setRefreshKey(value => value + 1)} style={{ marginTop: Spacing.sm }}>
              <Text style={{ color: Colors.primary, fontWeight: '700' }}>Retry</Text>
            </TouchableOpacity>
          </Card>}
          <Card style={{ marginBottom: Spacing.md }}>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm }}>Your authorised physical-class roster</Text>
            <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, marginTop: 6 }}>
              Select a student below to view their academic record, enter reporting data and make permitted class-progression decisions.
            </Text>
            <TouchableOpacity onPress={() => navigation.getParent()?.navigate('ReportsTab', { screen: 'ReportsHome' })} style={{ marginTop: Spacing.md }}>
              <Text style={{ color: Colors.primary, fontWeight: '700' }}>Open Reports and record-entry tools</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => navigation.getParent()?.navigate('ReportsTab', { screen: 'TeacherAnalytics' })} style={{ marginTop: Spacing.sm }}>
              <Text style={{ color: Colors.primary, fontWeight: '700' }}>Review reporting completeness and outstanding marks</Text>
            </TouchableOpacity>
          </Card>
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800', marginBottom: Spacing.sm }}>Assigned classes and students</Text>
          <View style={{ marginBottom: Spacing.md }}>
            <Text style={{ color: Colors.text, fontSize: Fonts.sizes.sm, fontWeight: '800' }}>Reporting sequence</Text>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.xs, marginTop: Spacing.xs }}>
              Class teachers must first confirm every student's placement for the current academic year by promoting, demoting or retaining each student. After confirmation, class teachers can enter marks, attendance and report remarks; subject teachers can enter marks and subject remarks for their approved class-subject pairs once the class teacher has confirmed the student's placement.
            </Text>
          </View>
          <TeacherRosterList
            navigation={navigation}
            refreshKey={refreshKey}
            onStudentPress={openStudent}
          />
        </View>
      </ScrollView>
      <Modal
        visible={!!selectedStudentId}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={closeStudentRecord}
      >
        <View style={{ flex: 1, backgroundColor: Colors.background }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderBottomWidth: 1, borderBottomColor: Colors.border }}>
            <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800' }}>Student record</Text>
            <TouchableOpacity onPress={closeStudentRecord} accessibilityRole="button" accessibilityLabel="Close student record">
              <Text style={{ color: Colors.primary, fontWeight: '700' }}>Close</Text>
            </TouchableOpacity>
          </View>
          {selectedStudentId && (
            <TeacherStudentRecordScreen
              route={{ params: { studentId: selectedStudentId } }}
              navigation={recordNavigation}
            />
          )}
        </View>
      </Modal>
    </View>
  );
}
