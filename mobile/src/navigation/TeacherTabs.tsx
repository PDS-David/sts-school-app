// Teacher navigation exposes physical-class record entry, editing and report generation.
import React, { useState } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator, NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme';
import { SidebarLayout, SidebarItem, SidebarAction } from '../components/Sidebar';
import { navigationRef } from './navigationRef';
import { useIsWide } from '../components/layout';
import { AttendanceAccessProvider, useAttendanceAccess } from '../components/AttendanceAccess';

import TeacherDashboardHomeScreen from '../screens/teacher/TeacherDashboardHomeScreen';
import TeacherStudentRecordScreen from '../screens/teacher/TeacherStudentRecordScreen';
import TeacherClassesScreen from '../screens/teacher/TeacherClassesScreen';
import TeacherSubjectsScreen from '../screens/teacher/TeacherSubjectsScreen';
import TeacherAnalyticsScreen from '../screens/teacher/TeacherAnalyticsScreen';
import TeacherReportSubmissionScreen from '../screens/teacher/TeacherReportSubmissionScreen';
import TeacherMoreScreen from '../screens/teacher/TeacherMoreScreen';
import TeacherQuestionReviewScreen from '../screens/teacher/TeacherQuestionReviewScreen';
import TeacherAnnouncementsScreen from '../screens/teacher/TeacherAnnouncementsScreen';
import ChatsScreen from '../screens/chats/ChatsScreen';
import ChatThreadScreen from '../screens/chats/ChatThreadScreen';
import StudentsScreen from '../screens/StudentsScreen';
import AddStudentScreen from '../screens/AddStudentScreen';
import TeacherReportScreen from '../screens/teacher/TeacherReportScreen';
import TeacherSessionReportScreen from '../screens/teacher/TeacherSessionReportScreen';
import MyResultsScreen from '../screens/MyResultsScreen';
import SessionReportScreen from '../screens/SessionReportScreen';
import ScoreEntryScreen from '../screens/ScoreEntryScreen';
import AttendanceScreen from '../screens/AttendanceScreen';
import ReportRemarksScreen from '../screens/teacher/ReportRemarksScreen';
import SubjectRemarksScreen from '../screens/teacher/SubjectRemarksScreen';
import PromoteStudentsScreen from '../screens/PromoteStudentsScreen';
import PinSetupScreen from '../screens/PinSetupScreen';

const Tab = createBottomTabNavigator();
const DashStack = createNativeStackNavigator();
const ReportsStack = createNativeStackNavigator();
const MoreStack = createNativeStackNavigator();
const ChatsStack = createNativeStackNavigator();

const opts: NativeStackNavigationOptions = {
  headerStyle: { backgroundColor: Colors.primary },
  headerTintColor: Colors.white,
};

function DashStackNavigator() {
  return (
    <DashStack.Navigator id={undefined} screenOptions={{ headerShown: false }}>
      <DashStack.Screen name="Dashboard" component={TeacherDashboardHomeScreen} />
    </DashStack.Navigator>
  );
}

function ReportsStackNavigator() {
  const { canTakeAttendance } = useAttendanceAccess();
  return (
    <ReportsStack.Navigator id={undefined} screenOptions={{ headerShown: false }}>
      <ReportsStack.Screen name="ReportsHome" component={TeacherClassesScreen} />
      <ReportsStack.Screen name="TeacherAnalytics" component={TeacherAnalyticsScreen} options={{ headerShown: false }} />
      <ReportsStack.Screen name="TeacherReportSubmission" component={TeacherReportSubmissionScreen} options={{ headerShown: true, title: "Report Submission", ...opts }} />
      <ReportsStack.Screen name="Students" component={StudentsScreen} options={{ headerShown: true, title: 'Report Roster', ...opts }} />
      <ReportsStack.Screen name="TeacherStudentRecord" component={TeacherStudentRecordScreen} options={{ headerShown: true, title: 'Student Record', ...opts }} />
      <ReportsStack.Screen name="TeacherReport" component={TeacherReportScreen} options={{ headerShown: true, title: 'Student Term Report', ...opts }} />
      <ReportsStack.Screen name="TeacherSessionReport" component={TeacherSessionReportScreen} options={{ headerShown: true, title: 'Student Session Report', ...opts }} />
      <ReportsStack.Screen name="MyResults" component={MyResultsScreen} options={{ headerShown: true, title: 'Term Report', ...opts }} />
      <ReportsStack.Screen name="SessionReport" component={SessionReportScreen} options={{ headerShown: true, title: 'Session Report', ...opts }} />
      <ReportsStack.Screen name="TeacherSubjects" component={TeacherSubjectsScreen} options={{ headerShown: true, title: "Manage Class Subjects", ...opts }} />
      <ReportsStack.Screen name="AddStudent" component={AddStudentScreen} options={{ headerShown: true, title: 'Add Physical-Class Student', ...opts }} />
      <ReportsStack.Screen name="ScoreEntry" component={ScoreEntryScreen} options={{ headerShown: true, title: 'Enter / Edit Scores', ...opts }} />
      <ReportsStack.Screen name="SubjectRemarks" component={SubjectRemarksScreen} options={{ headerShown: true, title: 'Subject Remarks', ...opts }} />
      {canTakeAttendance && <ReportsStack.Screen name="Attendance" component={AttendanceScreen} options={{ headerShown: true, title: 'Attendance', ...opts }} />}
      <ReportsStack.Screen name="ReportRemarks" component={ReportRemarksScreen} options={{ headerShown: true, title: 'Report Remarks', ...opts }} />
      <ReportsStack.Screen name="PromoteStudents" component={PromoteStudentsScreen} options={{ headerShown: true, title: 'Progression Decisions', ...opts }} />
    </ReportsStack.Navigator>
  );
}

function ChatsStackNavigator() {
  return (
    <ChatsStack.Navigator id={undefined} screenOptions={{ headerShown: false }}>
      <ChatsStack.Screen name="ChatsList" component={ChatsScreen} />
      <ChatsStack.Screen name="ChatThread" component={ChatThreadScreen} />
    </ChatsStack.Navigator>
  );
}

function MoreStackNavigator() {
  return (
    <MoreStack.Navigator id={undefined} screenOptions={{ headerShown: false }}>
      <MoreStack.Screen name="More" component={TeacherMoreScreen} />
      <MoreStack.Screen name="TeacherQuestionReview" component={TeacherQuestionReviewScreen} options={{ headerShown: false }} />
      <MoreStack.Screen name="ChangePin" component={PinSetupScreen} options={{ headerShown: true, title: 'Change PIN', ...opts }} />
      <MoreStack.Screen name="TeacherAnnouncements" component={TeacherAnnouncementsScreen} options={{ headerShown: false }} />
    </MoreStack.Navigator>
  );
}

const SIDEBAR_ITEMS: SidebarItem[] = [
  { routeName: 'DashboardTab', label: 'Dashboard', icon: 'grid' },
  { routeName: 'ReportsTab', label: 'Student Reports', icon: 'document-text' },
  { routeName: 'ChatsTab', label: 'Chats', icon: 'chatbubbles' },
  { routeName: 'MoreTab', label: 'More', icon: 'menu' },
];

const QUICK_ACTIONS: SidebarAction[] = [
  {
    icon: 'document-text-outline',
    label: 'Generate Reports',
    onPress: () => navigationRef.isReady() && navigationRef.navigate('ReportsTab', { screen: 'Students' }),
  },
];

export default function TeacherTabs() {
  const [tabState, setTabState] = useState<any>(null);
  const activeRouteName = tabState?.routeNames?.[tabState.index];
  const isWide = useIsWide();

  return (
    <AttendanceAccessProvider>
    <SidebarLayout items={SIDEBAR_ITEMS} activeRouteName={activeRouteName} quickActions={QUICK_ACTIONS}>
      <Tab.Navigator
        id={undefined}
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: Colors.primary,
          tabBarInactiveTintColor: Colors.textSub,
          tabBarStyle: isWide ? { display: 'none' } : undefined,
        }}
        screenListeners={{ state: (e: any) => setTabState(e.data.state) }}
      >
        <Tab.Screen name="DashboardTab" component={DashStackNavigator} options={{ title: 'Dashboard', tabBarIcon: ({ color, size }) => <Ionicons name="grid" size={size} color={color} /> }} />
        <Tab.Screen name="ReportsTab" children={() => <ReportsStackNavigator />} options={{ title: 'Reports', tabBarIcon: ({ color, size }) => <Ionicons name="document-text" size={size} color={color} /> }} />
        <Tab.Screen name="ChatsTab" component={ChatsStackNavigator} options={{ title: 'Chats', tabBarIcon: ({ color, size }) => <Ionicons name="chatbubbles" size={size} color={color} /> }} />
        <Tab.Screen name="MoreTab" component={MoreStackNavigator} options={{ title: 'More', tabBarIcon: ({ color, size }) => <Ionicons name="menu" size={size} color={color} /> }} />
      </Tab.Navigator>
    </SidebarLayout>
    </AttendanceAccessProvider>
  );
}
