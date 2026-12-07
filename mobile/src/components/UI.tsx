import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, ActivityIndicator, Modal, Pressable,
  StyleSheet, TextInput, StyleProp, ViewStyle, TextStyle,
} from 'react-native';
import { Colors, Spacing, Radius, Fonts } from '../theme';

// ── Button ────────────────────────────────────────────────────────────────────
interface BtnProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'outline' | 'danger' | 'ghost';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}
export function Btn({ label, onPress, loading, disabled, variant = 'primary', style, accessibilityLabel, accessibilityHint }: BtnProps) {
  const isPrimary = variant === 'primary';
  const isOutline = variant === 'outline';
  const isDanger  = variant === 'danger';
  return (
    <TouchableOpacity
      style={[
        styles.btn,
        isPrimary && { backgroundColor: Colors.primary },
        isOutline && { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: Colors.primary },
        isDanger  && { backgroundColor: Colors.error },
        variant === 'ghost' && { backgroundColor: 'transparent' },
        (disabled || loading) && { opacity: 0.5 },
        style,
      ]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
      accessibilityRole='button'
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled || !!loading, busy: !!loading }}
    >
      {loading
        ? <ActivityIndicator color={isOutline ? Colors.primary : Colors.white} size="small" />
        : <Text style={[styles.btnText, isOutline && { color: Colors.primary }, variant === 'ghost' && { color: Colors.primary }]}>
            {label}
          </Text>
      }
    </TouchableOpacity>
  );
}

// ── Input ─────────────────────────────────────────────────────────────────────
interface InputProps {
  label?: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'numeric' | 'email-address' | 'phone-pad';
  editable?: boolean;
  multiline?: boolean;
  numberOfLines?: number;
  style?: StyleProp<ViewStyle>;
  error?: string;
  autoCapitalize?: 'none' | 'sentences' | 'words';
  autoCorrect?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}
export function Input({ label, error, style, multiline, numberOfLines, accessibilityLabel, accessibilityHint, ...rest }: InputProps) {
  return (
    <View style={[{ marginBottom: Spacing.sm }, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        style={[styles.input, multiline && { height: numberOfLines ? numberOfLines * 22 : 88, textAlignVertical: 'top' }]}
        placeholderTextColor={Colors.textSub}
        multiline={multiline}
        numberOfLines={numberOfLines}
        accessibilityLabel={accessibilityLabel ?? label ?? rest.placeholder}
        accessibilityHint={error ?? accessibilityHint}
        {...rest}
      />
      {error ? <Text style={styles.errText}>{error}</Text> : null}
    </View>
  );
}

// ── Card ──────────────────────────────────────────────────────────────────────
export function Card({ children, style, onLayout }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onLayout?: (e: any) => void }) {
  return <View style={[styles.card, style]} onLayout={onLayout}>{children}</View>;
}

// ── Badge ─────────────────────────────────────────────────────────────────────
export function Badge({ label, color }: { label: string; color?: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: color ?? Colors.primary }]}>
      <Text style={styles.badgeText}>{label.toUpperCase()}</Text>
    </View>
  );
}

// ── Section header ────────────────────────────────────────────────────────────
export function SectionHeader({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {right}
    </View>
  );
}

// ── Empty state ───────────────────────────────────────────────────────────────
export function Empty({ message }: { message: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyText}>{message}</Text>
    </View>
  );
}

// ── Actionable recovery guidance ──────────────────────────────────────────────
type RecoveryContext = 'subjects' | 'scores' | 'attendance' | 'remarks' | 'student-record';
export function ActionableError({
  message, context, onRetry, retryLabel = 'Try again',
}: {
  message: string;
  context: RecoveryContext;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  const [visible, setVisible] = useState(false);
  const text = message.toLowerCase();
  const allocationProblem = /not approved|not assigned|not authorised|not authorized|permission|allocation|forbidden|403/.test(text);
  const serverProblem = /network|connection|timeout|server|temporarily|unavailable|404|500|502|503/.test(text);
  const guidance: Record<RecoveryContext, string[]> = {
    subjects: [
      'Confirm the class shown at the top is the class you are responsible for.',
      'Choose an existing subject from “All school subjects” or add the subject if it is genuinely missing.',
      'If the class is missing or access is denied, ask the school administrator to approve your class-teacher allocation for this school.',
      'After changing an allocation, return to this screen and reload the subject list.',
    ],
    scores: [
      'Check that the correct class, subject and term are selected.',
      'Class teachers must select the subject for that class in Student Reports → Manage Subjects before entering marks.',
      'Subject teachers must have an approved allocation for this exact class and subject; ask the administrator to correct it if missing.',
      'Reload the roster and saved marks before retrying. Do not repeatedly submit a save whose result is uncertain.',
    ],
    attendance: [
      'Confirm the class and term are correct and that the student roster has finished loading.',
      'If the administrator has not configured Days School Opened, ask them to set the actual number for this term.',
      'For a version conflict, reload the latest server values and compare them with your retained entries before resolving.',
      'If the server may already have accepted a save, follow the recovery notice and do not submit the same entries again.',
    ],
    remarks: [
      'Select the correct class, subject and term.',
      'Subject teachers can write remarks only for their approved class-and-subject allocation.',
      'If a subject is missing, a class teacher should select it under Student Reports → Manage Subjects; subject teachers should ask the administrator to verify their allocation.',
      'Reload the student list before trying the save again.',
    ],
    'student-record': [
      'Check your internet connection and reload the student record.',
      'Make sure the student is still in one of your approved classes or subject allocations.',
      'If access is denied or the student is missing, ask the administrator to verify the student’s class and your teacher assignment.',
      'Promotion, retention and demotion are separate roster actions; they are not prerequisites for entering ordinary records.',
    ],
  };
  const steps = allocationProblem
    ? ['Your account may not have the required approved class or subject allocation.', 'Ask the school administrator to check your teacher role, school, class and (for subject teachers) exact subject allocation.', 'Sign out and sign in again after the administrator confirms the correction.']
    : guidance[context];
  return (
    <View style={styles.actionableError} accessibilityRole="alert">
      <Text style={styles.actionableMessage}>{message}</Text>
      <TouchableOpacity onPress={() => setVisible(true)} accessibilityRole="button" accessibilityLabel="Show steps to resolve this problem">
        <Text style={styles.actionableLink}>What can I do to fix this?</Text>
      </TouchableOpacity>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
        <Pressable style={styles.actionableBackdrop} onPress={() => setVisible(false)}>
          <Pressable style={styles.actionableModal} onPress={() => undefined}>
            <Text style={styles.actionableTitle}>How to resolve this</Text>
            <Text style={styles.actionableDetail}>{message}</Text>
            {steps.map((step, index) => (
              <View key={index} style={styles.actionableStep}>
                <Text style={styles.actionableNumber}>{index + 1}.</Text>
                <Text style={styles.actionableStepText}>{step}</Text>
              </View>
            ))}
            {serverProblem ? <Text style={styles.actionableDetail}>If the problem continues after retrying, contact the school administrator and include the class, subject, term and time of the error.</Text> : null}
            <View style={styles.actionableActions}>
              <TouchableOpacity onPress={() => setVisible(false)} style={styles.actionableDismiss} accessibilityRole="button">
                <Text style={styles.actionableDismissText}>Close</Text>
              </TouchableOpacity>
              {onRetry ? (
                <TouchableOpacity onPress={() => { setVisible(false); onRetry(); }} style={styles.actionableRetry} accessibilityRole="button">
                  <Text style={styles.actionableRetryText}>{retryLabel}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

// ── Loader ────────────────────────────────────────────────────────────────────
export function Loader() {
  return (
    <View style={styles.loader}>
      <ActivityIndicator size="large" color={Colors.primary} />
    </View>
  );
}

// ── Grade pill ────────────────────────────────────────────────────────────────
const GRADE_COLORS: Record<string, string> = {
  A: '#1B5E20', B: '#2E7D32', C: '#F57F17', D: '#E65100', E: '#BF360C', F: '#B71C1C',
};
export function GradePill({ grade }: { grade: string }) {
  return (
    <View style={[styles.gradePill, { backgroundColor: GRADE_COLORS[grade] ?? '#757575' }]}>
      <Text style={styles.gradeText}>{grade}</Text>
    </View>
  );
}

// ── Row item ──────────────────────────────────────────────────────────────────
export function RowItem({
  label, value, labelStyle, valueStyle,
}: { label: string; value: string | number; labelStyle?: StyleProp<TextStyle>; valueStyle?: StyleProp<TextStyle> }) {
  return (
    <View style={styles.rowItem}>
      <Text style={[styles.rowLabel, labelStyle]}>{label}</Text>
      <Text style={[styles.rowValue, valueStyle]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // No alignSelf here used to mean every Btn defaulted to Flexbox's own
  // "stretch" behavior — filling its parent's full width whenever nothing
  // else constrained it, which is exactly what produced the giant
  // edge-to-edge "Add User"/"Save"/etc. bars once screens started using
  // PageContainer's wider content column. flex-start makes a button hug
  // its own label by default, like a normal button — call sites that
  // genuinely want full width (a single dominant CTA at the bottom of a
  // form) or an even split (two buttons sharing a row) already pass their
  // own style={{ width: '100%' }}/{{ flex: 1 }}, which still overrides
  // this via the style array's ordering below.
  btn: { borderRadius: Radius.md, paddingVertical: 13, paddingHorizontal: Spacing.lg, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  btnText: { color: Colors.white, fontWeight: '700', fontSize: Fonts.sizes.md },
  input: { borderWidth: 1.5, borderColor: Colors.border, borderRadius: Radius.sm, paddingHorizontal: Spacing.md, paddingVertical: 10, fontSize: Fonts.sizes.md, color: Colors.text, backgroundColor: Colors.white },
  label: { fontSize: Fonts.sizes.sm, fontWeight: '600', color: Colors.textSub, marginBottom: 4 },
  errText: { color: Colors.error, fontSize: Fonts.sizes.xs, marginTop: 3 },
  card: { backgroundColor: Colors.card, borderRadius: Radius.md, padding: Spacing.md, marginBottom: Spacing.sm, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.07, shadowRadius: 4, elevation: 2 },
  badge: { borderRadius: Radius.sm, paddingHorizontal: Spacing.sm, paddingVertical: 2 },
  badgeText: { color: Colors.white, fontSize: Fonts.sizes.xs, fontWeight: '700' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: Spacing.sm },
  sectionTitle: { fontSize: Fonts.sizes.lg, fontWeight: '700', color: Colors.text },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  emptyText: { color: Colors.textSub, fontSize: Fonts.sizes.md, textAlign: 'center' },
  actionableError: { borderWidth: 1, borderColor: '#D97706', backgroundColor: '#FFFBEB', borderRadius: Radius.md, padding: Spacing.md, marginVertical: Spacing.sm },
  actionableMessage: { color: Colors.error, fontSize: Fonts.sizes.sm, marginBottom: Spacing.xs },
  actionableLink: { color: Colors.primary, fontSize: Fonts.sizes.sm, fontWeight: '700', textDecorationLine: 'underline' },
  actionableBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: Spacing.lg },
  actionableModal: { backgroundColor: Colors.card, borderRadius: Radius.lg, padding: Spacing.lg, maxHeight: '85%' },
  actionableTitle: { color: Colors.text, fontSize: Fonts.sizes.lg, fontWeight: '800', marginBottom: Spacing.sm },
  actionableDetail: { color: Colors.textSub, fontSize: Fonts.sizes.sm, marginBottom: Spacing.sm },
  actionableStep: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: Spacing.sm },
  actionableNumber: { color: Colors.primary, fontWeight: '800', marginRight: Spacing.xs },
  actionableStepText: { color: Colors.text, fontSize: Fonts.sizes.sm, flex: 1 },
  actionableActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: Spacing.sm, marginTop: Spacing.md },
  actionableDismiss: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  actionableDismissText: { color: Colors.textSub, fontWeight: '700' },
  actionableRetry: { backgroundColor: Colors.primary, borderRadius: Radius.sm, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  actionableRetryText: { color: Colors.white, fontWeight: '700' },
  loader: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  gradePill: { borderRadius: Radius.sm, paddingHorizontal: 8, paddingVertical: 3, alignItems: 'center', minWidth: 28 },
  gradeText: { color: Colors.white, fontWeight: '700', fontSize: Fonts.sizes.sm },
  rowItem: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: Colors.border },
  rowLabel: { fontSize: Fonts.sizes.sm, color: Colors.textSub, flex: 1 },
  rowValue: { fontSize: Fonts.sizes.sm, color: Colors.text, fontWeight: '600', flex: 1, textAlign: 'right' },
});
