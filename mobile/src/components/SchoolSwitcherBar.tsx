import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Colors, Spacing, Fonts, Radius } from '../theme';
import { useAdminSchool, type School } from '../api/AdminSchoolContext';

// Dropped at the top of every admin screen that lists/creates school-scoped
// data (Terms, Subjects, Students, Classes, Finance, Materials, Assessments,
// Score Entry, Attendance, Class Summary, Export Excel). Admin accounts
// aren't tied to one school, so without this every one of those screens was
// silently asking the backend for "school_code = NULL" and getting nothing
// back — this is the one place that state lives, shared via AdminSchoolContext.
//
// `compact`: renders just the chip row with no "Viewing school:" label and
// tighter spacing, sized to sit inline in a header (either a custom
// AppHeader's `rightExtra`, or a native stack header's `headerRight`) rather
// than as its own full-width block in the screen's content area — the
// latter was flagged live-testing the Admin dashboard as center-content
// space that should be for viewing/doing something, not identity/nav
// chrome; the same principle applies to every other admin screen using
// this component, not just the dashboard.
// Use clear school-section names in the switcher chips — the
// underlying schools.name value (used for report cards, invoices, and
// anywhere else in the app) is untouched; this is purely a mobile-UI
// space-saving concern, keyed by the stable `code` rather than matching the
// full name string, so it doesn't silently stop working if the school's
// official name is ever edited.
const SHORT_LABELS: Record<string, string> = {
  primary: 'Primary',
  secondary: 'Secondary',
};
function shortLabel(s: School): string {
  return SHORT_LABELS[s.code] ?? s.name;
}

export function SchoolSwitcherBar({ compact = false }: { compact?: boolean }) {
  const { schools, selectedSchoolCode, selectSchool, loading, error, refreshSchools } = useAdminSchool();

  if (loading && schools.length === 0) {
    return <View style={compact ? styles.compactStatus : styles.status}><Text style={compact ? styles.statusText : styles.normalStatusText}>Loading schools…</Text></View>;
  }

  if (schools.length === 0) {
    return (
      <View style={compact ? styles.compactStatus : styles.status}>
        <Text style={compact ? styles.statusText : styles.normalStatusText}>{error ?? 'No schools are available for this account.'}</Text>
        <TouchableOpacity onPress={() => { void refreshSchools(); }} accessibilityRole="button" accessibilityLabel="Retry loading schools">
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (compact) {
    return (
      <View style={styles.compactRow}>
        {error ? <TouchableOpacity onPress={() => { void refreshSchools(); }} accessibilityRole="button" accessibilityLabel="Retry school list"><Text style={styles.compactRetry}>Retry</Text></TouchableOpacity> : null}
        {schools.map(s => {
          const active = s.code === selectedSchoolCode;
          return (
            <TouchableOpacity
              key={s.code}
              style={[styles.compactChip, active && styles.compactChipActive]}
              onPress={() => selectSchool(s.code)}
              activeOpacity={0.8}
            >
              <Text style={[styles.compactChipText, active && styles.compactChipTextActive]} numberOfLines={1}>
                {shortLabel(s)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{selectedSchoolCode ? 'Viewing school:' : 'Select a school to continue:'}</Text>
      {!!error && <View style={styles.errorRow}><Text style={styles.normalStatusText}>{error}</Text><TouchableOpacity onPress={() => { void refreshSchools(); }} accessibilityRole="button" accessibilityLabel="Retry loading schools"><Text style={styles.retryText}>Retry</Text></TouchableOpacity></View>}
      <View style={styles.row}>
        {schools.map(s => {
          const active = s.code === selectedSchoolCode;
          return (
            <TouchableOpacity
              key={s.code}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => selectSchool(s.code)}
              activeOpacity={0.8}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
                {shortLabel(s)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: Spacing.md, paddingTop: Spacing.sm, paddingBottom: Spacing.xs, backgroundColor: Colors.card, borderBottomWidth: 1, borderBottomColor: Colors.border },
  label: { fontSize: Fonts.sizes.xs, fontWeight: '700', color: Colors.textSub, marginBottom: 6 },
  row: { flexDirection: 'row', gap: Spacing.sm, flexWrap: 'wrap' },
  chip: { paddingVertical: 6, paddingHorizontal: Spacing.md, borderRadius: Radius.lg, backgroundColor: Colors.background, borderWidth: 1.5, borderColor: Colors.border },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: Fonts.sizes.sm, fontWeight: '700', color: Colors.text },
  chipTextActive: { color: Colors.white },
  compactRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  compactStatus: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 220 },
  status: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, backgroundColor: Colors.card, borderBottomWidth: 1, borderBottomColor: Colors.border },
  statusText: { fontSize: Fonts.sizes.xs, color: Colors.white, flexShrink: 1 },
  normalStatusText: { fontSize: Fonts.sizes.xs, color: Colors.textSub, flexShrink: 1 },
  retryText: { color: Colors.accent, fontWeight: '800', fontSize: Fonts.sizes.xs, padding: 4 },
  compactRetry: { color: Colors.white, fontSize: Fonts.sizes.xs, fontWeight: '800', paddingHorizontal: 4 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.xs },
  compactChip: { paddingVertical: 4, paddingHorizontal: Spacing.sm, borderRadius: Radius.lg, backgroundColor: 'rgba(255,255,255,0.15)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' },
  compactChipText: { fontSize: Fonts.sizes.xs, fontWeight: '700', color: Colors.white },
  // The header is Colors.primary, so the selected chip must not reuse chipActive
  // (same blue) or it disappears while the unselected chip looks highlighted.
  compactChipActive: { backgroundColor: Colors.white, borderColor: Colors.white },
  compactChipTextActive: { color: Colors.primary },
});
