import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, TouchableOpacity } from 'react-native';
import api from '../../api/client';
import { useAuth } from '../../api/AuthContext';
import { Card } from '../../components/UI';
import TeacherRosterList from '../../components/TeacherRosterList';
import { Colors, Spacing, Fonts } from '../../theme';
import { AppHeader } from '../../components/AppHeader';
import type { TeacherRosterStudent } from '../../utils/teacherRoster';

export default function TeacherDashboardHomeScreen({ navigation }: any) {
  const { user } = useAuth();
  const [term, setTerm] = useState<any>(null);
  const [termError, setTermError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let active = true;
    setTermError('');
    api.get('/academic/terms/current')
      .then(({ data }) => { if (active) setTerm(data.term ?? null); })
      .catch(() => { if (active) setTermError('Current term information could not be loaded.'); })
      .finally(() => { if (active) setRefreshing(false); });
    return () => { active = false; };
  }, [user?.id, user?.school_code, refreshKey]);

  const openStudent = (student: TeacherRosterStudent) => {
    navigation.getParent()?.navigate('ReportsTab', {
      screen: 'TeacherStudentRecord',
      params: { studentId: student.id },
    });
  };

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
            <TouchableOpacity onPress={() => navigation.getParent()?.navigate('ReportsTab', { screen: 'TeacherRecordsHome' })} style={{ marginTop: Spacing.md }}>
              <Text style={{ color: Colors.primary, fontWeight: '700' }}>Open Reports and record-entry tools</Text>
            </TouchableOpacity>
          </Card>
          <Text style={{ color: Colors.text, fontSize: Fonts.sizes.md, fontWeight: '800', marginBottom: Spacing.sm }}>Assigned classes and students</Text>
          <TeacherRosterList
            navigation={navigation}
            refreshKey={refreshKey}
            onStudentPress={openStudent}
          />
        </View>
      </ScrollView>
    </View>
  );
}
