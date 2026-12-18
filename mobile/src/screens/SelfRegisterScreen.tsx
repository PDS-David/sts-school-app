import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Pressable } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { PENDING_APPROVAL_MESSAGE } from '../constants/authMessages';
import api from '../api/client';
import { Btn, Input, Card, Loader, Empty } from '../components/UI';
import { Colors, Spacing, Fonts } from '../theme';
import { sanitizePin, validateNewPinPair } from '../api/pinForms';

// Student registration creates an independent online-learning identity.
// Students who need access to an existing physical report record should use
// the separate student-record claim flow instead of self-registering here.
// Public (no login) — POST /auth/self-register. Student, parent, and
// teacher can create their own account directly (own username + password,
// no admin-issued activation or class code) — see the detailed comment on
// that route in backend/src/routes/auth.ts for the full history of this
// decision. Deliberately a single flat form, not a multi-step wizard like
// StudentSelfClaimScreen.tsx — the project owner explicitly wanted this
// path to be low-friction. The real safeguard isn't at signup, it's
// afterward: students may start DIY learning immediately in free-launch mode;
// parent and teacher accounts remain subject to the admin-review gate.
type SelfRole = 'student' | 'parent' | 'teacher';

export default function SelfRegisterScreen({ navigation }: any) {
  const [role, setRole] = useState<SelfRole>('student');
  const [schools, setSchools] = useState<{ code: string; name: string }[]>([]);
  const [schoolCode, setSchoolCode] = useState('');
  const [loadingSchools, setLoadingSchools] = useState(true);
  const [schoolsError, setSchoolsError] = useState('');

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [className, setClassName] = useState('');
  const [classes, setClasses] = useState<string[]>([]);
  const [loadingClasses, setLoadingClasses] = useState(false);
  const [classError, setClassError] = useState('');
  const [classPickerOpen, setClassPickerOpen] = useState(false);
  const [classRetry, setClassRetry] = useState(0);
  const [teacherType, setTeacherType] = useState<'class_teacher' | 'subject_teacher'>('class_teacher');
  const [teacherClasses, setTeacherClasses] = useState<string[]>([]);
  const [teacherSubjects, setTeacherSubjects] = useState<{ id: number; name: string }[]>([]);
  const [selectedTeacherClasses, setSelectedTeacherClasses] = useState<string[]>([]);
  const [multipleClasses, setMultipleClasses] = useState(false);
  const [selectedTeacherSubjects, setSelectedTeacherSubjects] = useState<number[]>([]);
  const [loadingTeacherOptions, setLoadingTeacherOptions] = useState(false);
  const [teacherOptionsError, setTeacherOptionsError] = useState('');
  const [teacherOptionsRetry, setTeacherOptionsRetry] = useState(0);
  const [wardAdmissionNumber, setWardAdmissionNumber] = useState(''); // parent
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<{ username: string; approvalRequired: boolean } | null>(null);

  // Reuses the existing, already-public self-claim schools endpoint rather
  // than adding a near-duplicate one.
  const loadSchools = useCallback(async () => {
    setLoadingSchools(true);
    setSchoolsError('');
    try {
      const { data } = await api.get('/auth/self-claim/schools');
      setSchools(data.schools ?? []);
      if (data.schools?.length === 1) setSchoolCode(data.schools[0].code);
    } catch {
      setSchoolsError('Could not load schools. Check your connection and try again.');
    } finally {
      setLoadingSchools(false);
    }
  }, []);

  useEffect(() => { void loadSchools(); }, [loadSchools]);

  // The selected class scopes online curriculum only. It does not create
  // or claim a physical report-roster membership.
  useEffect(() => {
    let active = true;
    setClasses([]);
    setClassName('');
    setClassError('');
    setClassPickerOpen(false);
    if (role !== 'student' || !schoolCode) {
      setLoadingClasses(false);
      return () => { active = false; };
    }
    setLoadingClasses(true);
    api.get('/auth/self-claim/classes', { params: { school_code: schoolCode } })
      .then(({ data }) => {
        if (!active) return;
        const names = Array.isArray(data.classes) ? data.classes as string[] : [];
        setClasses(names);
        if (names.length === 1) setClassName(names[0]);
        if (names.length === 0) setClassError('No learning classes are configured for this school yet.');
      })
      .catch(() => { if (active) setClassError('Could not load classes. Please reselect the school and try again.'); })
      .finally(() => { if (active) setLoadingClasses(false); });
    return () => { active = false; };
  }, [role, schoolCode, classRetry]);

  useEffect(() => {
    let active = true;
    setTeacherClasses([]);
    setTeacherSubjects([]);
    setSelectedTeacherClasses([]);
    setSelectedTeacherSubjects([]);
    setTeacherOptionsError('');
    if (role !== 'teacher' || !schoolCode) {
      setLoadingTeacherOptions(false);
      return () => { active = false; };
    }
    setLoadingTeacherOptions(true);
    Promise.all([
      api.get('/auth/self-claim/classes', { params: { school_code: schoolCode } }),
      api.get('/auth/self-claim/subjects', { params: { school_code: schoolCode } }),
    ]).then(([classResponse, subjectResponse]) => {
      if (!active) return;
      setTeacherClasses(Array.isArray(classResponse.data.classes) ? classResponse.data.classes : []);
      setTeacherSubjects(Array.isArray(subjectResponse.data.subjects) ? subjectResponse.data.subjects : []);
    }).catch(() => {
      if (active) setTeacherOptionsError("Could not load this school's classes and subjects. Please reselect the school and retry.");
    }).finally(() => { if (active) setLoadingTeacherOptions(false); });
    return () => { active = false; };
  }, [role, schoolCode, teacherOptionsRetry]);

  const toggleTeacherClass = (name: string) => {
    setSelectedTeacherClasses(current => current.includes(name) ? current.filter(item => item !== name) : multipleClasses ? [...current, name] : [name]);
  };
  const toggleTeacherSubject = (id: number) => {
    setSelectedTeacherSubjects(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  };

  const handleSubmit = async () => {
    setError('');
    if (!schoolCode)             { setError('Select your school'); return; }
    if (!fullName.trim())        { setError('Full name is required'); return; }
    if (!phone.trim())           { setError('Phone number is required'); return; }
    if (role === 'student' && !className) { setError('Select your learning class'); return; }
    if (role === 'teacher' && !selectedTeacherClasses.length) { setError('Select at least one teaching class'); return; }
    if (role === 'teacher' && teacherType === 'subject_teacher' && !selectedTeacherSubjects.length) { setError('Select at least one teaching subject'); return; }
    if (role === 'parent' && !wardAdmissionNumber.trim()) { setError("Your ward's admission number is required"); return; }
    if (!username.trim())        { setError('Choose a username'); return; }
    const invalidPin = validateNewPinPair(password, confirm);
    if (invalidPin)              { setError(invalidPin); return; }

    setLoading(true);
    try {
      const { data } = await api.post('/auth/self-register', {
        role,
        full_name: fullName.trim(),
        phone: phone.trim(),
        school_code: schoolCode,
        username: username.trim(),
        pin: password,
        ...(role === 'student' ? { class_name: className } : {}),
        ...(role === 'parent' ? { ward_admission_number: wardAdmissionNumber.trim() } : {}),
        ...(role === 'teacher' ? { teacher_type: teacherType, teacher_class_names: selectedTeacherClasses, teacher_subject_ids: teacherType === 'subject_teacher' ? selectedTeacherSubjects : [] } : {}),
      });
      setDone({ username: data.username, approvalRequired: Boolean(data.approval_required) });
    } catch (e: any) {
      setError(e?.response?.data?.error ?? (!e?.response ? 'No internet connection.' : 'Something went wrong. Try again.'));
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <View style={styles.container}>
        <Card>
          <Text style={styles.title}>Account created!</Text>
          <Text style={styles.helper}>Your username is:</Text>
          <Text style={styles.username}>{done.username}</Text>
          <Text style={styles.helper}>
            Write this down — you'll need it to sign in. {done.approvalRequired
              ? PENDING_APPROVAL_MESSAGE
              : 'Your online-learning account is ready. Sign in to start learning; no admission number, physical report record or teacher assignment is needed.'}
          </Text>
          <Btn label="Back to Sign In" onPress={() => navigation.replace('Login')} style={{ marginTop: Spacing.md }} />
        </Card>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Card>
          <Text style={styles.title}>Create Your Account</Text>
          <Text style={styles.helper}>
            {role === 'student'
              ? 'Create an independent online-learning account. Choose your school and learning class; no admission number or physical report record is required.'
              : 'No activation code needed. Parent and teacher accounts remain subject to school-admin review.'}
          </Text>

          <Text style={styles.label}>I am a…</Text>
          <Picker selectedValue={role} onValueChange={(v) => setRole(v as SelfRole)} style={styles.picker}>
            <Picker.Item label="Student" value="student" />
            <Picker.Item label="Parent" value="parent" />
            <Picker.Item label="Teacher" value="teacher" />
          </Picker>

          {loadingSchools ? <Loader /> : schoolsError ? (
            <>
              <Text style={styles.error}>{schoolsError}</Text>
              <Btn label="Retry loading schools" variant="outline" onPress={loadSchools} />
            </>
          ) : schools.length === 0 ? (
            <Empty message="No schools are available for account setup. Please contact your school admin." />
          ) : (
            <>
              <Text style={styles.label}>School</Text>
              <Picker selectedValue={schoolCode} onValueChange={(value) => { setSchoolCode(value); setError(''); }} style={styles.picker}>
                <Picker.Item label="Select your school…" value="" />
                {schools.map((s) => <Picker.Item key={s.code} label={s.name} value={s.code} />)}
              </Picker>
            </>
          )}

          <Input label="Full Name" value={fullName} onChangeText={setFullName} placeholder="Your full name" />
          <Input label="Phone Number" value={phone} onChangeText={setPhone} placeholder="e.g. 08012345678" keyboardType="phone-pad" />

          {role === 'student' && (
            <>
              <Text style={styles.label}>Learning Class</Text>
              <Pressable
                onPress={() => setClassPickerOpen(open => !open)}
                disabled={loadingClasses || classes.length === 0}
                accessibilityRole="button"
                accessibilityLabel="Choose your learning class"
                accessibilityState={{ disabled: loadingClasses || classes.length === 0, expanded: classPickerOpen }}
                style={[styles.classPickerTrigger, (loadingClasses || classes.length === 0) && styles.classPickerDisabled]}
              >
                <Text style={styles.classPickerValue}>
                  {loadingClasses ? 'Loading classes…' : className || (classes.length ? 'Select your learning class' : 'No classes available')}
                </Text>
                <Text style={styles.classPickerChevron}>{classPickerOpen ? '▲' : '▼'}</Text>
              </Pressable>
              {classPickerOpen && classes.length > 0 ? (
                <View style={styles.classPickerOptions}>
                  {classes.map(name => (
                    <Pressable
                      key={name}
                      onPress={() => {
                        setClassName(name);
                        setClassPickerOpen(false);
                        setError('');
                      }}
                      accessibilityRole="radio"
                      accessibilityLabel={name}
                      accessibilityState={{ checked: className === name }}
                      style={[styles.classPickerOption, className === name && styles.choiceSelected]}
                    >
                      <Text style={[styles.choiceText, className === name && styles.choiceTextSelected]}>
                        {className === name ? '✓  ' : ''}{name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {classError ? (
                <>
                  <Text style={styles.error}>{classError}</Text>
                  {classError.startsWith('Could not load') ? (
                    <Btn label="Retry loading classes" variant="outline" onPress={() => setClassRetry(value => value + 1)} />
                  ) : null}
                </>
              ) : null}
            </>
          )}
          {role === 'teacher' && (
            <>
              <Text style={styles.label}>Teaching Role</Text>
              <Picker selectedValue={teacherType} onValueChange={(value) => {
                setTeacherType(value as 'class_teacher' | 'subject_teacher');
                setSelectedTeacherSubjects([]);
                setError('');
              }} style={styles.picker}>
                <Picker.Item label="Class Teacher" value="class_teacher" />
                <Picker.Item label="Subject Teacher" value="subject_teacher" />
              </Picker>
              <Text style={styles.helper}>
                {teacherType === 'class_teacher'
                  ? 'A class teacher is responsible for the selected class(es) and has class-teacher duties.'
                  : 'A subject teacher is assigned only the selected subject(s) in the selected class(es).'}
              </Text>
              <Text style={styles.label}>Are you responsible for multiple classes?</Text>
              <Picker selectedValue={multipleClasses ? 'yes' : 'no'} onValueChange={value => {
                const enabled = value === 'yes';
                setMultipleClasses(enabled);
                if (!enabled) setSelectedTeacherClasses(current => current.slice(0, 1));
              }} style={styles.picker}>
                <Picker.Item label="No — one class" value="no" />
                <Picker.Item label="Yes — multiple classes" value="yes" />
              </Picker>
              <Text style={styles.label}>{multipleClasses ? 'Select your teaching classes' : 'Select your class'}</Text>
              {loadingTeacherOptions ? <Loader /> : teacherOptionsError ? (
                <>
                  <Text style={styles.error}>{teacherOptionsError}</Text>
                  <Btn label="Retry loading teaching classes and subjects" variant="outline" onPress={() => setTeacherOptionsRetry(value => value + 1)} />
                </>
              ) : teacherClasses.length ? (
                <View style={styles.choiceList}>
                  {teacherClasses.map(name => (
                    <Pressable
                      key={name}
                      onPress={() => toggleTeacherClass(name)}
                      accessibilityRole="checkbox"
                      accessibilityLabel={`Teaching class ${name}`}
                      accessibilityState={{ checked: selectedTeacherClasses.includes(name) }}
                      style={[styles.choice, selectedTeacherClasses.includes(name) && styles.choiceSelected]}
                    >
                      <Text style={[styles.choiceText, selectedTeacherClasses.includes(name) && styles.choiceTextSelected]}>
                        {selectedTeacherClasses.includes(name) ? '✓  ' : '○  '}{name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : <Text style={styles.error}>No classes are configured for this school.</Text>}
              {teacherType === 'subject_teacher' && (
                <>
                  <Text style={styles.label}>Teaching Subject(s) — select one or more</Text>
                  {teacherSubjects.length ? (
                    <View style={styles.choiceList}>
                      {teacherSubjects.map(subject => (
                        <Pressable
                          key={subject.id}
                          onPress={() => toggleTeacherSubject(subject.id)}
                          accessibilityRole="checkbox"
                          accessibilityLabel={`Teaching subject ${subject.name}`}
                          accessibilityState={{ checked: selectedTeacherSubjects.includes(subject.id) }}
                          style={[styles.choice, selectedTeacherSubjects.includes(subject.id) && styles.choiceSelected]}
                        >
                          <Text style={[styles.choiceText, selectedTeacherSubjects.includes(subject.id) && styles.choiceTextSelected]}>
                            {selectedTeacherSubjects.includes(subject.id) ? '✓  ' : '○  '}{subject.name}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : <Text style={styles.error}>No subjects are configured for this school.</Text>}
                </>
              )}
              <Text style={styles.helper}>Your selections are submitted for administrator review. They do not grant access until approved.</Text>
            </>
          )}
          {role === 'parent' && (
            <Input label="Your Ward's Admission Number" value={wardAdmissionNumber} onChangeText={setWardAdmissionNumber} placeholder="Your child's admission number" />
          )}

          <Input label="Choose a Username" value={username} onChangeText={setUsername} placeholder="e.g. your name, no spaces" autoCapitalize="none" />
          <Input label="Choose a six-digit PIN" value={password} onChangeText={v => setPassword(sanitizePin(v))} placeholder="Six digits, e.g. 482913" keyboardType="numeric" secureTextEntry />
          <Input label="Confirm PIN" value={confirm} onChangeText={v => setConfirm(sanitizePin(v))} placeholder="Re-enter the same six digits" keyboardType="numeric" secureTextEntry />
          <Text style={styles.helper}>Any six digits except the same digit six times (such as 000000). You will sign in with this PIN.</Text>

          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Btn label="Create My Account" onPress={handleSubmit} loading={loading} disabled={loadingSchools || loadingClasses || loadingTeacherOptions || schools.length === 0 || !schoolCode || (role === 'student' && !className) || (role === 'teacher' && (!selectedTeacherClasses.length || (teacherType === 'subject_teacher' && !selectedTeacherSubjects.length)))} style={{ marginTop: Spacing.md }} />
        </Card>

        <Btn label="Back to Sign In" variant="outline" onPress={() => navigation.replace('Login')} style={{ marginTop: Spacing.md }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: Colors.background, padding: Spacing.lg, justifyContent: 'center' },
  title:     { fontSize: Fonts.sizes.xl, fontWeight: '700', marginBottom: Spacing.sm, color: Colors.text },
  label:     { fontSize: Fonts.sizes.sm, fontWeight: '600', color: Colors.textSub, marginTop: Spacing.xs },
  picker:    { marginBottom: Spacing.xs },
  classPickerTrigger: { minHeight: 52, paddingVertical: Spacing.md, paddingHorizontal: Spacing.md, borderWidth: 1, borderColor: Colors.border, borderRadius: 8, marginTop: Spacing.xs, marginBottom: Spacing.xs, backgroundColor: Colors.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  classPickerDisabled: { opacity: 0.55 },
  classPickerValue: { color: Colors.text, fontSize: Fonts.sizes.md, flex: 1 },
  classPickerChevron: { color: Colors.textSub, marginLeft: Spacing.sm },
  classPickerOptions: { borderWidth: 1, borderColor: Colors.border, borderRadius: 8, marginBottom: Spacing.sm, backgroundColor: Colors.card, overflow: 'hidden' },
  classPickerOption: { minHeight: 48, justifyContent: 'center', paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md, borderBottomWidth: 1, borderBottomColor: Colors.border },
  helper:    { fontSize: Fonts.sizes.sm, color: Colors.textSub, marginBottom: Spacing.md },
  username:  { fontSize: Fonts.sizes.xl, fontWeight: '800', color: Colors.primary, marginBottom: Spacing.sm },
  error:     { color: Colors.error, fontSize: Fonts.sizes.sm, marginTop: Spacing.sm, marginBottom: Spacing.sm },
  choiceList: { marginBottom: Spacing.sm },
  choice: { paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md, borderWidth: 1, borderColor: Colors.border, borderRadius: 8, marginTop: Spacing.xs },
  choiceSelected: { borderColor: Colors.primary, backgroundColor: Colors.card },
  choiceText: { color: Colors.text, fontSize: Fonts.sizes.sm },
  choiceTextSelected: { color: Colors.primary, fontWeight: '700' },
});
