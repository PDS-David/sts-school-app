import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import api from '../api/client';
import { Btn, Input, Card, Loader, Empty } from '../components/UI';
import { Colors, Spacing, Fonts } from '../theme';
import { sanitizePin, validateNewPinPair } from '../api/pinForms';
import { PENDING_APPROVAL_MESSAGE } from '../constants/authMessages';

// Public (no login) — Task B. The per-class code is verified before the
// roster endpoint returns any names; the student's private admission number
// is checked again during the final claim and never appears in the roster.
type Step = 'school' | 'class' | 'code' | 'name' | 'claim';

export default function StudentSelfClaimScreen({ navigation }: any) {
  const [step, setStep] = useState<Step>('school');

  const [schools, setSchools] = useState<{ code: string; name: string }[]>([]);
  const [schoolCode, setSchoolCode] = useState('');
  const [loadingSchools, setLoadingSchools] = useState(true);

  const [classes, setClasses] = useState<string[]>([]);
  const [className, setClassName] = useState('');
  const [loadingClasses, setLoadingClasses] = useState(false);

  const [roster, setRoster] = useState<{ id: string; full_name: string }[]>([]);
  const [studentId, setStudentId] = useState('');
  const [loadingRoster, setLoadingRoster] = useState(false);

  const [code, setCode] = useState('');
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [newPw, setNewPw] = useState('');
  const [conf, setConf] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState<{ step: Step; message: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<{ username: string; approvalRequired: boolean } | null>(null);

  const loadSchools = useCallback(async () => {
    setLoadingSchools(true);
    setLoadError(null);
    try {
      const { data } = await api.get('/auth/self-claim/schools');
      setSchools(data.schools ?? []);
      if (data.schools?.length === 1) setSchoolCode(data.schools[0].code);
    } catch {
      setLoadError({ step: 'school', message: 'Could not load schools. Check your connection and try again.' });
    } finally {
      setLoadingSchools(false);
    }
  }, []);

  useEffect(() => { void loadSchools(); }, [loadSchools]);

  const handleSchoolNext = async () => {
    if (!schoolCode) { setError('Select your school'); return; }
    setError('');
    setLoadError(null);
    setLoadingClasses(true);
    setStep('class');
    try {
      const { data } = await api.get('/auth/self-claim/classes', { params: { school_code: schoolCode } });
      setClasses(data.classes ?? []);
    } catch {
      setLoadError({ step: 'class', message: 'Could not load classes. Check your connection and try again.' });
    } finally {
      setLoadingClasses(false);
    }
  };

  const handleClassNext = () => {
    if (!className) { setError('Select your class'); return; }
    setError('');
    setLoadError(null);
    setRoster([]);
    setStudentId('');
    setCode('');
    setStep('code');
  };

  const handleCodeNext = async () => {
    if (!code.trim()) { setError('Enter the class code your teacher gave you'); return; }
    setError('');
    setLoadingRoster(true);
    try {
      const { data } = await api.post('/auth/self-claim/roster', {
        school_code: schoolCode,
        class_name: className,
        code: code.trim(),
      });
      setRoster(data.students ?? []);
      setStudentId('');
      setStep('name');
    } catch (e: any) {
      setError(e?.response?.data?.error ?? (!e?.response ? 'No internet connection.' : 'Could not verify the class code. Try again.'));
    } finally {
      setLoadingRoster(false);
    }
  };

  const handleNameNext = () => {
    if (!studentId) { setError('Select your name'); return; }
    setError('');
    setStep('claim');
  };

  const handleClaim = async () => {
    setError('');
    if (!code.trim() || !admissionNumber.trim() || !newPw || !conf) { setError('All fields are required'); return; }
    const invalidPin = validateNewPinPair(newPw, conf);
    if (invalidPin) { setError(invalidPin); return; }
    setLoading(true);
    try {
      const { data } = await api.post('/auth/self-claim', {
        school_code: schoolCode, class_name: className, student_id: studentId,
        code: code.trim(), admission_number: admissionNumber.trim(), new_pin: newPw,
      });
      setDone({ username: data.username, approvalRequired: data.approval_required === true });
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
          <Text style={styles.helper}>Write this down — you'll need it to sign in from now on, along with the six-digit PIN you just set.</Text>
          {done.approvalRequired ? <Text style={[styles.helper, { fontWeight: '700' }]}>{PENDING_APPROVAL_MESSAGE}</Text> : null}
          <Btn label="Back to Sign In" onPress={() => navigation.replace('Login')} style={{ marginTop: Spacing.md }} />
        </Card>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Card>
          <Text style={styles.title}>Set Up Your Account</Text>

          {step === 'school' && (
            loadingSchools ? <Loader /> : loadError?.step === 'school' ? (
              <>
                <Empty message={loadError.message} />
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
                {error ? <Text style={styles.error}>{error}</Text> : null}
                <Btn label="Next" onPress={handleSchoolNext} disabled={!schoolCode} style={{ marginTop: Spacing.md }} />
              </>
            )
          )}

          {step === 'class' && (
            loadingClasses ? <Loader /> : loadError?.step === 'class' ? (
              <>
                <Empty message={loadError.message} />
                <Btn label="Retry loading classes" variant="outline" onPress={handleSchoolNext} />
              </>
            ) : classes.length === 0 ? (
              <Empty message="No classes are available for this school yet. Please contact your school admin." />
            ) : (
              <>
                <Text style={styles.label}>Class</Text>
                <Picker selectedValue={className} onValueChange={(value) => { setClassName(value); setError(''); }} style={styles.picker}>
                  <Picker.Item label="Select your class…" value="" />
                  {classes.map((c) => <Picker.Item key={c} label={c} value={c} />)}
                </Picker>
                {error ? <Text style={styles.error}>{error}</Text> : null}
                <Btn label="Next" onPress={handleClassNext} disabled={!className} style={{ marginTop: Spacing.md }} />
              </>
            )
          )}

          {step === 'name' && (
            roster.length === 0 ? (
              <Empty message="No unclaimed students found in this class. If you already have an account, use Forgot Password on the sign-in screen instead. Otherwise, ask your school admin." />
            ) : (
              <>
                <Text style={styles.label}>Your Name</Text>
                <Picker selectedValue={studentId} onValueChange={(value) => { setStudentId(value); setError(''); }} style={styles.picker}>
                  <Picker.Item label="Select your name…" value="" />
                  {roster.map((s) => <Picker.Item key={s.id} label={s.full_name} value={s.id} />)}
                </Picker>
                {error ? <Text style={styles.error}>{error}</Text> : null}
                <Btn label="Next" onPress={handleNameNext} disabled={!studentId} style={{ marginTop: Spacing.md }} />
              </>
            )
          )}

          {step === 'code' && (
            <>
              <Text style={styles.helper}>Ask your teacher for this class's access code. Your class list appears only after the code is verified.</Text>
              <Input label="Class Code" value={code} onChangeText={setCode} placeholder="Enter the code your teacher gave you" keyboardType="numeric" />
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Btn label="Verify Code and Continue" onPress={handleCodeNext} loading={loadingRoster} style={{ marginTop: Spacing.md }} />
            </>
          )}

          {step === 'claim' && (
            <>
              <Text style={styles.helper}>Confirm it's really you by entering your own admission number (not shared with your class).</Text>
              <Input label="Admission Number" value={admissionNumber} onChangeText={setAdmissionNumber} placeholder="Your admission number" />
              <Input label="Choose a six-digit PIN" value={newPw} onChangeText={v => setNewPw(sanitizePin(v))} placeholder="Six digits, e.g. 482913" keyboardType="numeric" secureTextEntry />
              <Input label="Confirm PIN" value={conf} onChangeText={v => setConf(sanitizePin(v))} placeholder="Re-enter the same six digits" keyboardType="numeric" secureTextEntry />
              <Text style={styles.helper}>Any six digits except the same digit six times (such as 000000). You will sign in with this PIN.</Text>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Btn label="Create My Account" onPress={handleClaim} loading={loading} style={{ marginTop: Spacing.md }} />
            </>
          )}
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
  helper:    { fontSize: Fonts.sizes.sm, color: Colors.textSub, marginBottom: Spacing.md },
  username:  { fontSize: Fonts.sizes.xl, fontWeight: '800', color: Colors.primary, marginBottom: Spacing.sm },
  error:     { color: Colors.error, fontSize: Fonts.sizes.sm, marginTop: Spacing.sm, marginBottom: Spacing.sm },
});
