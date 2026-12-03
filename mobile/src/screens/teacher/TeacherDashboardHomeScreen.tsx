import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, TouchableOpacity } from 'react-native';
import api from '../../api/client';
import { useAuth } from '../../api/AuthContext';
import { Card, Loader } from '../../components/UI';
import { PageContainer } from '../../components/layout';
import { Colors, Spacing, Fonts } from '../../theme';
import { AppHeader } from '../../components/AppHeader';
import { startTeacherDashboardClassesLoad } from '../../utils/teacherDashboardClasses';

export default function TeacherDashboardHomeScreen({ navigation }: any) {
  const { user } = useAuth();
  const userKey = `${user?.id ?? ''}:${user?.school_code ?? ''}`;
  const classOwnerKey = useRef(userKey);
  const [teacherClasses, setTeacherClasses] = useState<string[]>([]);
  const [classError, setClassError] = useState('');
  const [classRetry, setClassRetry] = useState(0);
  const [term, setTerm] = useState<any>(null);
  const [studentCount, setStudentCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [dashboardRetry, setDashboardRetry] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  // The server's default /academic/classes scope is the union of approved class and
  // subject grants. Do not request the attendance-only subset for the dashboard.
  useEffect(() => {
    if (classOwnerKey.current !== userKey) {
      classOwnerKey.current = userKey;
      setTeacherClasses([]);
      setClassError('');
    }
    setClassError('');
    const cancel = startTeacherDashboardClassesLoad(
      api,
      names => setTeacherClasses(names),
      message => setClassError(message),
    );
    return cancel;
  }, [userKey, classRetry]);

  // Isolate term/roster results by authenticated user as well, so an old account's
  // in-flight requests cannot update the new account's dashboard.
  useEffect(() => {
    let active = true;
    setTerm(null);
    setStudentCount(null);
    setLoading(true);
    setLoadError('');
    const errors: string[] = [];
    Promise.all([
      api.get('/academic/terms/current')
        .then(({ data }) => { if (active) setTerm(data.term ?? null); })
        .catch(() => { errors.push('current term'); }),
      api.get('/students')
        .then(({ data }) => { if (active) setStudentCount((data.students ?? []).length); })
        .catch(() => { errors.push('assigned-class report roster'); }),
    ]).finally(() => {
      if (!active) return;
      if (errors.length) setLoadError(`Could not refresh ${errors.join(' and ')}. Pull down or retry.`);
      setLoading(false);
      setRefreshing(false);
    });
    return () => { active = false; };
  }, [userKey, dashboardRetry]);

  if (loading) return <Loader />;

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <AppHeader
        title={`Hi, ${user?.username ?? ''}`}
        subtitle={[teacherClasses.length ? teacherClasses.join(', ') : null, term ? `${term.name} · ${term.academic_year}` : null].filter(Boolean).join(' · ') || undefined}
      />
      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {
        setRefreshing(true);
        setClassRetry(v => v + 1);
        setDashboardRetry(v => v + 1);
      }} />}>
        <PageContainer style={{ padding: Spacing.md }}>
          {!!classError && (
            <Card style={{ marginBottom: Spacing.sm }}>
              <Text accessibilityRole="alert" style={{ color: Colors.error, fontSize: Fonts.sizes.sm }}>{classError}</Text>
              <TouchableOpacity onPress={() => setClassRetry(v => v + 1)} style={{ marginTop: Spacing.sm }}>
                <Text style={{ color: Colors.primary, fontWeight: '700' }}>Retry classes</Text>
              </TouchableOpacity>
            </Card>
          )}
          {!!loadError && (
            <Card style={{ marginBottom: Spacing.sm }}>
              <Text style={{ color: Colors.error, fontSize: Fonts.sizes.sm }}>{loadError}</Text>
              <TouchableOpacity onPress={() => setDashboardRetry(v => v + 1)} style={{ marginTop: Spacing.sm }}>
                <Text style={{ color: Colors.primary, fontWeight: '700' }}>Retry dashboard</Text>
              </TouchableOpacity>
            </Card>
          )}
          <Card>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm }}>Active physical report roster</Text>
            <Text style={{ color: Colors.text, fontSize: 30, fontWeight: '800' }}>{studentCount ?? '—'}</Text>
            <Text style={{ color: Colors.textSub, fontSize: Fonts.sizes.sm, marginTop: 6 }}>
              You can generate term and session reports for students in your assigned physical class. Online learning accounts and classes are managed separately.
            </Text>
            <TouchableOpacity onPress={() => navigation.getParent()?.navigate('ReportsTab', { screen: 'Students' })} style={{ marginTop: Spacing.md }}>
              <Text style={{ color: Colors.primary, fontWeight: '700' }}>Open student reports</Text>
            </TouchableOpacity>
          </Card>
        </PageContainer>
      </ScrollView>
    </View>
  );
}
