import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(path, 'utf8');

test('message notification destinations match role navigation', () => {
  const adminTabs = read('mobile/src/navigation/AdminTabs.tsx');
  const parentTabs = read('mobile/src/navigation/ParentTabs.tsx');
  const studentTabs = read('mobile/src/navigation/StudentTabs.tsx');
  const teacherTabs = read('mobile/src/navigation/TeacherTabs.tsx');
  const financeTabs = read('mobile/src/navigation/FinanceAdminTabs.tsx');
  const navigationRef = read('mobile/src/navigation/navigationRef.ts');
  const notifications = read('mobile/src/components/NotificationsContext.tsx');
  assert.ok(adminTabs.includes('ChatsStack.Screen name="Messages"'));
  for (const tabs of [parentTabs, studentTabs]) {
    assert.ok(tabs.includes('ChatsStack.Screen name="ChatThread"'));
  }
  assert.ok(teacherTabs.includes('ChatsStack.Screen name="ChatThread"'));
  assert.ok(!financeTabs.includes('Screen name="Messages"'));
  assert.ok(!financeTabs.includes('Screen name="ChatThread"'));
  assert.ok(notifications.includes("if (user.role !== 'finance_admin')"));
  assert.ok(notifications.includes("screen: user.role === 'admin' ? 'Messages' : 'ChatThread'"));
  assert.ok(navigationRef.includes('navigationRef.navigate(screen, { contact })'));
});

test('assessment and results notification targets are registered', () => {
  const studentTabs = read('mobile/src/navigation/StudentTabs.tsx');
  const parentTabs = read('mobile/src/navigation/ParentTabs.tsx');
  const navigationRef = read('mobile/src/navigation/navigationRef.ts');
  const notificationsScreen = read('mobile/src/screens/NotificationsScreen.tsx');
  assert.ok(studentTabs.includes('AssessmentsStack.Screen name="TakeAssessment"'));
  assert.ok(studentTabs.includes('AssessmentsStack.Screen name="MyResults"'));
  assert.ok(parentTabs.includes('Stack.Screen name="MyResults"'));
  assert.ok(navigationRef.includes("navigationRef.navigate('TakeAssessment'"));
  assert.ok(navigationRef.includes("navigationRef.navigate('MyResults'"));
  assert.ok(notificationsScreen.includes('openAssessment(notification.target.assessmentId'));
  assert.ok(notificationsScreen.includes('openMyResults()'));
});

test('report inbox uses cross-platform feedback and avoids browser-incompatible native alerts', () => {
  const inbox = read('mobile/src/screens/admin/ReportSubmissionInboxScreen.tsx');
  assert.ok(inbox.includes("Platform.OS === 'web'"));
  assert.ok(inbox.includes("responseType: 'blob'"));
  assert.ok(inbox.includes('URL.createObjectURL(data)'));
  assert.ok(inbox.includes('setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)'));
  assert.ok(inbox.includes('FileSystem.downloadAsync'));
  assert.ok(inbox.includes('setError(') && inbox.includes('setNotice('));
  assert.ok(!inbox.includes('Alert.alert('));
  assert.ok(!inbox.includes('window.alert('));
  assert.ok(!inbox.includes('window.confirm('));
});

test('teacher report submission retains server history and links corrected versions', () => {
  const screen = read('mobile/src/screens/teacher/TeacherReportSubmissionScreen.tsx');
  assert.ok(screen.includes("api.get('/report-submissions/mine'"));
  assert.ok(screen.includes('serverSubmissions'));
  assert.ok(screen.includes("form.append('supersedes_submission_id'"));
  assert.ok(screen.includes('supersedes_submission_id: data?.submission?.supersedes_submission_id'));
  assert.ok(screen.includes('Administrator: {item.review_note}'));
});

test('student Downloads shortcut includes PDF and DOC resources', () => {
  const learning = read('mobile/src/screens/student/StudentLearningScreen.tsx');
  const materials = read('mobile/src/screens/MaterialsScreen.tsx');
  assert.ok(learning.includes("label: 'Downloads', typeFilter: 'download'"));
  assert.ok(materials.includes("typeFilter === 'download'"));
  assert.ok(materials.includes("m.type === 'pdf' || m.type === 'doc'"));
});

test('admin message drafts are isolated by recipient', () => {
  const messages = read('mobile/src/screens/MessagesScreen.tsx');
  assert.ok(messages.includes('draftsByContactRef = useRef<Record<string, string>>({})'));
  assert.ok(messages.includes('draftsByContactRef.current[activeContact.id] = body'));
  assert.ok(messages.includes('draftsByContactRef.current[c.id]'));
  assert.ok(messages.includes('draftsByContactRef.current[recipientId]'));
});

test('attendance and score fields identify the learner and component', () => {
  const attendance = read('mobile/src/screens/AttendanceScreen.tsx');
  const scores = read('mobile/src/screens/ScoreEntryScreen.tsx');
  assert.ok(attendance.includes('accessibilityLabel=') && attendance.includes('days present'));
  assert.ok(scores.includes('accessibilityLabel=') && scores.includes(' score'));
});


test('student detail progression controls use live approved assignments, not cached class fields', () => {
  const screen = read('mobile/src/screens/StudentDetailScreen.tsx');
  assert.ok(screen.includes('student?.can_manage_roster === true'));
  assert.ok(!screen.includes('student.class_name === user?.assigned_class'));
  assert.ok(!screen.includes('(user?.assigned_class_names ?? []).includes(student.class_name)'));
});

test('class lock administration is presented only to administrators', () => {
  const screen = read('mobile/src/screens/ClassLockScreen.tsx');
  const backend = read('backend/src/routes/academic.ts');
  assert.ok(screen.includes("if (!isAdmin)"));
  assert.ok(screen.includes('Only an administrator can view or change class locks.'));
  assert.ok(!screen.includes("if (user?.assigned_class)"));
  assert.ok(backend.includes("router.get('/class-locks', requireRole('admin')"));
  assert.ok(backend.includes("router.put('/class-locks', requireRole('admin')"));
});

test('teacher placement-decision screen is reachable and only offers teacher-permitted actions', () => {
  const teacherTabs = read('mobile/src/navigation/TeacherTabs.tsx');
  const classesMenu = read('mobile/src/screens/teacher/TeacherClassesScreen.tsx');
  const screen = read('mobile/src/screens/PromoteStudentsScreen.tsx');
  assert.ok(teacherTabs.includes("import PromoteStudentsScreen from '../screens/PromoteStudentsScreen'"));
  assert.ok(teacherTabs.includes('ReportsStack.Screen name="PromoteStudents"'));
  assert.ok(classesMenu.includes("screen: 'PromoteStudents'"));
  assert.ok(screen.includes('/promotion'));
  // Class teachers can promote, retain and demote; reinstatement and the removed list remain restricted.
  assert.ok(
    screen.includes("'demote'") &&
    !screen.includes("'reinstate'") &&
    !screen.includes('report-roster/removed'),
    'teacher screen exposes demotion but not administrator-only reinstatement or removed-list actions'
  );
});


test('teacher report remarks require an explicit class context for multi-class rosters', () => {
  const screen = read('mobile/src/screens/teacher/ReportRemarksScreen.tsx');
  assert.ok(screen.includes('const [selectedClass, setSelectedClass] = useState'));
  assert.ok(screen.includes('Select class for report remarks'));
  assert.ok(screen.includes('student.class_name === selectedClass'));
  assert.ok(screen.includes('students.find(student => student.class_name === String(value))'));
  assert.ok(screen.includes('classStudents.map(s =>'));
  assert.ok(screen.includes('classStudents.some(student => student.id === studentId)'));
});


test('multi-class teachers can enroll students into any approved class-teacher assignment', () => {
  const screen = read('mobile/src/screens/AddStudentScreen.tsx');
  assert.ok(screen.includes("scope: 'attendance'"));
  assert.doesNotMatch(screen, /user\?\.(?:assigned_class|assigned_class_names)/);
});

test('teachers can read full announcements and page back to older ones', () => {
  const teacherTabs = read('mobile/src/navigation/TeacherTabs.tsx');
  const more = read('mobile/src/screens/teacher/TeacherMoreScreen.tsx');
  const screen = read('mobile/src/screens/teacher/TeacherAnnouncementsScreen.tsx');
  const notifications = read('mobile/src/screens/NotificationsScreen.tsx');
  assert.ok(teacherTabs.includes('MoreStack.Screen name="TeacherAnnouncements"'));
  assert.ok(more.includes("navigation.navigate('TeacherAnnouncements')"));
  assert.ok(screen.includes("api.get('/announcements'") && screen.includes('next_cursor'), 'older pages load through the backend cursor');
  assert.ok(screen.includes('numberOfLines={open ? undefined : 3}'), 'a tapped announcement shows its full text');
  assert.ok(notifications.includes('numberOfLines={expanded.has(n.id) ? undefined : 2}'), 'notification announcements expand to full text');
});

test('teacher attendance metadata follows the selected term instead of retaining another term values', () => {
  const attendance = read('mobile/src/screens/AttendanceScreen.tsx');
  assert.ok(attendance.includes('const selectedTerm = terms.find(term => term.id === selTerm)'));
  assert.ok(attendance.includes('setDaysOpened(String(selectedTerm.days_opened ?? \'\'))'));
  assert.ok(attendance.includes('setNextTermBegins(selectedTerm.next_term_begins ?? \'\')'));
  assert.ok(attendance.includes('[selTerm, terms]'));
  assert.ok(attendance.includes('setTerms(prev => prev.map(term => term.id === selTerm'));
});

test('attendance saves send term metadata only when the teacher deliberately edited it, and report each outcome', () => {
  const attendance = read('mobile/src/screens/AttendanceScreen.tsx');
  // Dirty tracking against the term as loaded/saved, not against whatever is typed.
  assert.ok(!attendance.includes('const daysChanged = isAdmin && daysOpened.trim() !== savedDaysText'));
  assert.ok(attendance.includes('const nextTermChanged = isAdmin && nextTermBegins.trim() !== savedNextTerm'));
  assert.ok(attendance.includes('{isAdmin && (') && attendance.includes('label="Next Term Begins"'), 'only administrators see the next-term editor');
  assert.ok(!attendance.includes('if (daysChanged) {'));
  assert.ok(attendance.includes('if (nextTermChanged) {'));
  // days_opened is administrator-only: read-only for teachers and never sent by them.
  assert.ok(attendance.includes('editable={false}'), 'days_opened is read-only because the calendar owns the count');
  assert.ok(attendance.includes('attendance_date: attendanceDateInLagos()'), 'the original school-local register date is part of the offline-safe write payload');
  assert.ok(attendance.includes('attendancePolicyFailures'), 'offline calendar rejections are restored and shown to the teacher');
  assert.ok(attendance.includes('selectedTermRecord?.is_current === false'), 'teachers cannot submit attendance for a non-current term');
  // The old unconditional prefilled-value payload must be gone.
  assert.ok(!attendance.includes('days_opened: daysOpened.trim() ? Number(daysOpened) : undefined'));
  assert.ok(!attendance.includes('next_term_begins: nextTermBegins.trim() || undefined'));
  assert.ok(!attendance.includes('if (daysOpened.trim() || nextTermBegins.trim())'));
  // Same validation rules as the server, and an explicit clear instead of an impossible one.
  assert.ok(attendance.includes("from '../utils/termSettings'"));
  assert.ok(attendance.includes('termUpdate.next_term_begins = normalized.value'));
  // Term failure stops before attendance; attendance failure after a term save says so.
  assert.ok(attendance.includes("title: 'Nothing was saved'"));
  assert.ok(attendance.includes("'Term details saved, attendance NOT saved'"));
  assert.ok(attendance.includes("'Term details and attendance saved'"));
  // Local state adopts the server's stored values, not the typed text.
  assert.ok(attendance.includes('serverTerm?.days_opened'));
});

test('admin teacher edit form sends an explicit clear and resets role-specific state when converting', () => {
  const screen = read('mobile/src/screens/AdminUsersScreen.tsx');
  // The empty primary class is sent as null (a present field clears; an omitted one does not).
  assert.ok(screen.includes('payload.assigned_class = form.assigned_class || null;'));
  // Any teacher can be edited into a class teacher: the picker is not hidden for subject teachers.
  assert.ok(screen.includes("{editUser && form.role === 'teacher' && ("));
  assert.ok(!screen.includes("form.role === 'teacher' && form.assigned_subject_ids.length === 0 && ("));
  // Choosing a primary class drops subject-only grants and subject-teacher classes.
  const picker = screen.slice(screen.indexOf('Primary class for this class teacher'));
  const select = picker.slice(picker.indexOf('if (selected) {'), picker.indexOf('// Clearing the primary class'));
  assert.ok(select.includes('assigned_subject_ids: []'));
  assert.ok(select.includes('assigned_class_subjects: []'));
  assert.ok(select.includes('wasClassTeacher'));
  assert.ok(select.includes(': []'), 'a converted subject teacher must not inherit extra owned classes');
  // Clearing the primary class drops the hidden extra classes of the class-teacher role.
  const clear = picker.slice(picker.indexOf('// Clearing the primary class'));
  assert.ok(/assigned_class: '',\s+assigned_class_names: wasClassTeacher \? \[\] : f\.assigned_class_names,/.test(clear));
});

test('admin teacher edit form keeps the existing display-name derivation', () => {
  const screen = read('mobile/src/screens/AdminUsersScreen.tsx');
  assert.ok(screen.includes('(selectedTeacherDisplayName || form.username)'));
  assert.ok(screen.includes('const selectedTeacherDisplayName = selectedTeacherClass?.name ?? selectedTeacherSubject?.name ?? \'\';'));
});


test('admin school selection survives lookup failures and remains reachable in admin navigation', () => {
  const context = read('mobile/src/api/AdminSchoolContext.tsx');
  const switcher = read('mobile/src/components/SchoolSwitcherBar.tsx');
  const sidebar = read('mobile/src/components/Sidebar.tsx');
  assert.ok(context.includes('error:string|null'));
  assert.ok(context.includes('setError(e?.response?.data?.error'));
  assert.ok(context.includes('const requestVersion=useRef(0)'));
  assert.ok(context.includes('setSchools([]);setSelectedCode(null);setError(null);'), 'switching accounts clears the previous account school list');
  assert.ok(context.includes('request!==requestVersion.current'), 'late school-list responses cannot cross account sessions');
  assert.ok(context.includes('Keep previously loaded schools'));
  assert.ok(context.includes("user?.role==='finance_admin'"), 'Finance Admin school header follows the selected campus too');
  assert.ok(switcher.includes('refreshSchools()'));
  assert.ok(switcher.includes('Retry'));
  assert.ok(sidebar.includes('<SchoolSwitcherBar />'));
  assert.ok(sidebar.includes("user?.role === 'admin'"), 'Operations Admin can change school from the persistent wide-screen sidebar');
});

test('admin Users and logout routes fail visibly and use cross-platform confirmation', () => {
  const users = read('mobile/src/screens/AdminUsersScreen.tsx');
  const boundary = read('mobile/src/components/ErrorBoundary.tsx');
  const auth = read('mobile/src/api/AuthContext.tsx');
  const adminMore = read('mobile/src/screens/admin/AdminMoreScreen.tsx');
  const financeMore = read('mobile/src/screens/admin/FinanceAdminMoreScreen.tsx');
  assert.ok(users.includes('<ErrorBoundary fallbackLabel="Couldn’t load the Users screen">'));
  assert.ok(boundary.includes('Try again'));
  assert.ok(boundary.includes("this.setState({ error: null })"), 'render errors can be retried without a full app restart');
  assert.ok(auth.includes("pending > 0 && Platform.OS !== 'web'"), 'web logout must not wait for a native-only Alert');
  assert.ok(auth.includes("try { await deleteSecureItems(['access_token', 'refresh_token']); } catch"));
  assert.ok(auth.includes("try { await AsyncStorage.removeItem('user'); } catch"));
  for (const screen of [adminMore, financeMore]) {
    assert.ok(screen.includes('<ConfirmDialog'));
    assert.ok(screen.includes('setConfirmingLogout(true)'));
    assert.ok(screen.includes('void logout()'));
  }
});


test('administrator subject-teacher allocation cannot submit pairs from unselected classes', () => {
  const screen = read('mobile/src/screens/admin/TeacherAllocationReview.tsx');
  assert.ok(screen.includes('const selectedSubjectPairs = selectedPairs.filter(pair => classIds.includes(Number(pair.split(\':\')[0])));'));
  assert.ok(screen.includes("if (role === 'subject_teacher' && !selectedSubjectPairs.length)"), 'save rejects a subject teacher with no selected class/subject pair');
  assert.ok(screen.includes('classes.filter(cls => classIds.includes(cls.id)).map(cls =>'), 'subject choices are shown only for classes selected for allocation');
  assert.ok(screen.includes("role === 'subject_teacher' && !selectedSubjectPairs.length"), 'the save button uses the same filtered pairs as the request');
});


test('admin class-teacher creation does not offer incompatible subject-only grants', () => {
  const screen = read('mobile/src/screens/AdminUsersScreen.tsx');
  const classTeacherForm = screen.slice(screen.indexOf('const isNewClassTeacher'), screen.indexOf('const openNew'));
  assert.ok(classTeacherForm.includes("const isClassTeacher = form.role === 'teacher' && !!form.assigned_class;"));
  assert.ok(!screen.includes('<Text style={styles.filterLabel}>Assigned Subjects</Text>'), 'class teachers receive all subjects through their approved class-teacher assignment');
});


test('rejected teachers are restored to review and cannot be approved from the generic Users action', () => {
  const screen = read('mobile/src/screens/AdminUsersScreen.tsx');
  assert.ok(screen.includes("actionsUser?.role === 'teacher' && actionsUser?.pending_admin_review && !actionsUser?.is_active"), 'rejected teachers have a dedicated restore action');
  assert.ok(screen.includes("api.post(`/admin/users/${u.id}/restore-registration`, {})"), 'restore calls the audited recovery endpoint');
  assert.ok(screen.includes("actionsUser?.role !== 'teacher'"), 'generic approval is not offered for teacher registrations');
  assert.ok(screen.includes('Recorded reason:'), 'the administrator can inspect the recorded rejection reason');
});


test('term setup requires approved dates and attendance calendar owns opening-day configuration', () => {
  const terms = read('mobile/src/screens/AcademicMgmtScreens.tsx');
  const calendar = read('mobile/src/screens/admin/AdminAttendanceCalendarScreen.tsx');
  const attendance = read('mobile/src/screens/AttendanceScreen.tsx');
  assert.ok(terms.includes('if (!form.start_date.trim() || !form.end_date.trim())'), 'new terms require approved dates');
  assert.ok(terms.includes('days_opened: 0'), 'new terms do not invent an opening-day count');
  assert.ok(terms.includes('More → Attendance Calendar'), 'the admin is directed to configure approved opening dates after term creation');
  assert.ok(calendar.includes('Approved term start date (YYYY-MM-DD)') && calendar.includes('Approved term end date (YYYY-MM-DD)'), 'the calendar can set approved dates for existing terms');
  assert.ok(calendar.includes('Save approved calendar'));
  assert.ok(attendance.includes('Configure approved opening days in More → Attendance Calendar'));
  assert.ok(attendance.includes('The administrator must complete the Attendance Calendar'));
});
