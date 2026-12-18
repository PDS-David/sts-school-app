import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import api from '../api/client';
import { getCacheNamespace, getOutbox, getFailedWrites, getAttendanceIntents, removeFailedWrite, removeAttendanceOutboxByIdempotencyKeys, supersedeQueuedAttendance, recordAttendanceIntent } from '../offline/storage';
import { saveAttendanceInOrder } from '../offline/attendanceOrdering';
import { pendingAttendance, withoutStaleAttendance } from '../offline/attendanceQueue';
import {
  captureAttendanceVersions, buildVersionedAttendanceEntries,
  createAttendanceIdempotencyKey, isAttendanceVersionConflict, isAttendanceIdempotencyKeyReuse,
} from '../offline/attendanceVersioning';
import { attendanceSelectionKey, buildAttendanceForm, buildAttendancePayload } from '../utils/attendance';
import { saveAttendanceConflict, getAttendanceConflict, removeAttendanceConflict, buildAttendanceConflictRecordFromReplay, applyAttendanceConflictServerValues, cleanupAttendanceConflictRecovery, markAttendanceConflictResolutionPending, type AttendanceConflictRecord } from '../offline/attendanceConflicts';
import { isServerConfirmedWrite, UNCONFIRMED_WRITE_TITLE, unconfirmedWriteMessage } from '../offline/writeStatus';
import { Card, Btn, Input, Loader, Empty, SectionHeader, ActionableError } from '../components/UI';
import { Colors, Spacing, Fonts, Radius } from '../theme';
import { useAuth } from '../api/AuthContext';
import { useAdminSchool } from '../api/AdminSchoolContext';
import { SchoolSwitcherBar } from '../components/SchoolSwitcherBar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageContainer, useIsWide } from '../components/layout';
import { normalizeNextTermBegins } from '../utils/termSettings';

interface Student { id: string; full_name: string; class_name: string; }
function attendanceDateInLagos(): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? '';
  return part('year') + '-' + part('month') + '-' + part('day');
}

export default function AttendanceScreen({ navigation, route }: any) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const selectedStudentId = typeof route?.params?.studentId === 'string' ? route.params.studentId : null;
  const requestedClassName = typeof route?.params?.className === 'string' ? route.params.className : null;
  const { selectedSchoolCode } = useAdminSchool();
  // Same pattern as ScoreEntryScreen: teachers already have their own
  // school_code; admin has none of their own and needs whichever one is
  // picked in the switcher. Previously this screen passed no school_code at
  // all, which for admin meant GET /students silently returned every
  // student from every school mixed together with no way to tell them
  // apart — not fixed as its own bug before now, but worth calling out
  // since it's what made that omission harmless-looking until this pass
  // required an explicit, real school scope.
  const effectiveSchoolCode = isAdmin ? selectedSchoolCode : user?.school_code ?? null;
  // Placed with the component's other hooks, before any early return below —
  // see ScoreEntryScreen.tsx's own fix for why this ordering matters.
  const isWide = useIsWide();

  // Compact switcher lives in the native header now (admin only), not as a
  // full-width block in the content area — see SchoolSwitcherBar.tsx's
  // `compact` doc.
  useEffect(() => {
    navigation.setOptions({ headerRight: isAdmin ? () => <SchoolSwitcherBar compact /> : undefined });
  }, [navigation, isAdmin]);
  const [students, setStudents] = useState<Student[]>([]);
  const [classes,  setClasses]  = useState<string[]>([]);
  const [terms,    setTerms]    = useState<any[]>([]);
  const [selClass, setSelClass] = useState('');
  const [selTerm,  setSelTerm]  = useState<number | ''>('');
  const [entries,  setEntries]  = useState<Record<string, string>>({});
  const [loading,  setLoading]  = useState(true);
  const [saving,   setSaving]   = useState(false);
  // State updates are not synchronous, so only a ref stops a double tap sending twice.
  const savingRef = useRef(false);
  // What the roster and the form values belong to; stale ones are never shown or saved.
  const [rosterKey, setRosterKey] = useState('');
  const [loadedKey, setLoadedKey] = useState('');
  const [loadedEntries, setLoadedEntries] = useState<Record<string, string>>({});
  const [attendanceVersions, setAttendanceVersions] = useState<Record<string, number>>({});
  const [conflictPending, setConflictPending] = useState(false);
  const [resolutionCleanupPending, setResolutionCleanupPending] = useState(false);
  const [conflictRecord, setConflictRecord] = useState<AttendanceConflictRecord | null>(null);
  const [conflictServerValues, setConflictServerValues] = useState<Record<string, string>>({});
  const [conflictFailedIds, setConflictFailedIds] = useState<string[]>([]);
  const [loadNotice, setLoadNotice] = useState('');
  const [infoDialog, setInfoDialog] = useState<{ title: string; message: string } | null>(null);
  const [setupError, setSetupError] = useState('');
  const [setupRetry, setSetupRetry] = useState(0);
  const [rosterError, setRosterError] = useState('');
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterRetry, setRosterRetry] = useState(0);
  const [attendanceError, setAttendanceError] = useState('');
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceRetry, setAttendanceRetry] = useState(0);
  const [daysOpened, setDaysOpened] = useState('');
  // Next-term settings are administrator-managed; teachers only record attendance.
  const [nextTermBegins, setNextTermBegins] = useState('');

  useEffect(() => {
    if (isAdmin && !effectiveSchoolCode) { setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    setSetupError('');
    // Nothing from the previously selected school may survive into this one.
    setSelClass('');
    setSelTerm('');
    setDaysOpened('');
    setNextTermBegins('');
    const sc = effectiveSchoolCode ?? undefined;
    // Fetch only class and term metadata; student records remain class-scoped below.
    Promise.all([
      api.get('/academic/classes', { params: { school_code: sc, scope: 'attendance' } }),
      api.get('/academic/terms', { params: { school_code: sc } }),
    ])
      .then(([c, t]) => {
        if (cancelled) return;
        const cls = [...new Set((c.data.classes as any[]).map((x: any) => x.name))].sort();
        setClasses(cls);
        setSelClass(requestedClassName && cls.includes(requestedClassName) ? requestedClassName : (cls[0] ?? ''));
        setTerms(t.data.terms);
        const cur = t.data.terms.find((x: any) => x.is_current);
        if (cur) { setSelTerm(cur.id); setDaysOpened(String(cur.days_opened ?? '')); setNextTermBegins(cur.next_term_begins ?? ''); }
      })
      // A server refusal (e.g. no approved assignment) is not a connection problem; show its reason.
      .catch((e: any) => { if (!cancelled) setSetupError(e?.response?.data?.error ?? 'Could not load classes and terms. Check your connection and try again.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [effectiveSchoolCode, setupRetry, requestedClassName]);

  // Keep the editable term metadata in sync with the selected term.
  // Without this, switching terms leaves the previous term's days-opened and
  // next-term date in the form, so the teacher can validate/save against the
  // wrong term's values.
  useEffect(() => {
    const selectedTerm = terms.find(term => term.id === selTerm);
    if (!selectedTerm) return;
    setDaysOpened(String(selectedTerm.days_opened ?? ''));
    setNextTermBegins(selectedTerm.next_term_begins ?? '');
  }, [selTerm, terms]);

  // One class's roster at a time, fetched fresh whenever the selected class
  // changes — not the whole school in one shot.
  useEffect(() => {
    setRosterKey('');
    setLoadedKey('');
    if (!selClass) { setStudents([]); return; }
    let cancelled = false;
    setRosterLoading(true);
    setRosterError('');
    api.get('/students', { params: { school_code: effectiveSchoolCode ?? undefined, class_name: selClass } })
      .then(({ data }) => {
        if (cancelled) return;
        setStudents(data.students ?? []);
        setRosterKey(attendanceSelectionKey(effectiveSchoolCode, selClass, ''));
      })
      .catch(() => { if (!cancelled) { setStudents([]); setRosterError('Could not load this class roster. Try again before entering attendance.'); } })
      .finally(() => { if (!cancelled) setRosterLoading(false); });
    return () => { cancelled = true; };
  }, [selClass, effectiveSchoolCode, user?.id, rosterRetry]);

  const classStudents = students.filter(s => s.class_name === selClass && (!selectedStudentId || s.id === selectedStudentId));
  const rosterReady = rosterKey === attendanceSelectionKey(effectiveSchoolCode, selClass, '');
  const selectionKey = `${attendanceSelectionKey(effectiveSchoolCode, selClass, selTerm)}:${selectedStudentId ?? 'all-students'}`;
  const formReady = loadedKey === selectionKey;

  // Pre-fill existing attendance
  useEffect(() => {
    setLoadedKey('');
    setLoadNotice('');
    setAttendanceError('');
    setAttendanceVersions({});
    setConflictPending(false);
    setConflictRecord(null);
    setConflictServerValues({});
    setConflictFailedIds([]);
    if (!selClass || !selTerm || !rosterReady || rosterError) return;

    let cancelled = false;
    setAttendanceLoading(true);
    const termId = Number(selTerm);
    api.get('/attendance', { params: { class_name: selClass, term_id: selTerm, school_code: effectiveSchoolCode ?? undefined } })
      .then(async (r: any) => {
        // Values saved offline and not yet synced are newer than what the server returned.
        const namespace = getCacheNamespace();
        const scope = { accountId: namespace, schoolCode: effectiveSchoolCode, className: selClass, termId };
        const [queue, failed, intents, durableConflict] = await Promise.all([
          getOutbox(namespace).catch(() => []),
          getFailedWrites(namespace).catch(() => []),
          getAttendanceIntents(namespace).catch(() => ({})),
          // Corrupt or unknown tombstones must fail closed; do not silently treat them as no conflict.
          getAttendanceConflict(scope),
        ]);
        if (cancelled) return;
        let activeConflict = durableConflict;
        let resolutionPending = activeConflict?.resolution?.status === 'server_accepted_cleanup_pending';
        const resolvedFailedIds = new Set(activeConflict?.resolution?.failedWriteIds ?? []);
        const resolvedKeys = new Set(activeConflict?.resolution?.idempotencyKeys ?? []);
        if (resolutionPending && activeConflict?.resolution) {
          const resolutionKeys = activeConflict.resolution.idempotencyKeys;
          setResolutionCleanupPending(true);
          setConflictPending(true);
          setConflictRecord(activeConflict);
          setConflictFailedIds([...resolvedFailedIds]);
          setLoadNotice('A previous attendance save was already accepted. Local recovery cleanup is pending; do not submit these values again.');
          try {
            await cleanupAttendanceConflictRecovery(
              activeConflict.resolution.failedWriteIds,
              id => removeFailedWrite(id, namespace),
              async () => {
                await removeAttendanceOutboxByIdempotencyKeys(resolutionKeys, namespace);
                await removeAttendanceConflict(scope);
              },
            );
            activeConflict = null;
            resolutionPending = false;
            setResolutionCleanupPending(false);
            setConflictRecord(null);
            setConflictFailedIds([]);
            setConflictPending(false);
          } catch {
            // Keep the durable tombstone. The retry button reruns this exact idempotent cleanup.
          }
        } else {
          setResolutionCleanupPending(false);
        }
        const isTombstoned = (item: any) => {
          const key = item.headers?.['Idempotency-Key'] ?? item.headers?.['idempotency-key'];
          return resolvedFailedIds.has(item.id) || (typeof key === 'string' && resolvedKeys.has(key));
        };
        const activeQueue = queue.filter(item => !(item.url === '/attendance/bulk' && isTombstoned(item)));
        const activeFailed = failed.filter(item => !isTombstoned(item));
        const rosterIds = classStudents.map(s => s.id);
        const pending = pendingAttendance(activeQueue, termId, rosterIds);
        const belongsToCurrentAttendance = (item: any) =>
          Number(item.data?.term_id) === termId &&
          (item.headers?.['x-school-code'] ?? (isAdmin ? '' : effectiveSchoolCode ?? '')) === (effectiveSchoolCode ?? '') &&
          Array.isArray(item.data?.entries) &&
          item.data.entries.some((entry: any) => rosterIds.includes(entry.student_id));
        // Only the explicit version-conflict code may enter stale-version recovery.
        const conflicts = activeFailed.filter(item =>
          item.status === 409 && item.code === 'ATTENDANCE_VERSION_CONFLICT' && belongsToCurrentAttendance(item)
        );
        // Idempotency-key reuse is a separate permanent request error. Preserve its teacher values
        // in the form, but never create a version-conflict record or enable the discard workflow.
        const idempotencyFailures = activeFailed.filter(item =>
          item.status === 409 && item.code === 'IDEMPOTENCY_KEY_REUSE' && belongsToCurrentAttendance(item)
        );
        // Older app versions persisted 409 failures without a code. They are ambiguous, so retain
        // their entries without guessing which recovery flow is appropriate.
        const unclassified409Failures = activeFailed.filter(item =>
          item.status === 409 && !item.code && belongsToCurrentAttendance(item)
        );
        // Calendar policy rejections are not version conflicts. Preserve their values and show the
        // server's exact administrator action; a later successful save safely clears the failed copy.
        const attendancePolicyFailures = activeFailed.filter(item =>
          ([400, 403, 409].includes(item.status ?? 0)) &&
          (item.code === 'ATTENDANCE_CALENDAR_NOT_CONFIGURED' || item.code === 'ATTENDANCE_NON_SCHOOL_DAY' || item.code === 'ATTENDANCE_FUTURE_DATE' || item.code === 'ATTENDANCE_TERM_NOT_CURRENT') &&
          belongsToCurrentAttendance(item)
        );
        const replayConflictEntries = conflicts.flatMap(item => {
          const { item: current } = withoutStaleAttendance(item, intents);
          return (current?.data?.entries ?? []).filter((entry: any) => rosterIds.includes(entry.student_id));
        });
        const idempotencyReplayEntries = idempotencyFailures.flatMap(item => {
          const { item: current } = withoutStaleAttendance(item, intents);
          return (current?.data?.entries ?? []).filter((entry: any) => rosterIds.includes(entry.student_id));
        });
        const unclassified409Entries = unclassified409Failures.flatMap(item => {
          const { item: current } = withoutStaleAttendance(item, intents);
          return (current?.data?.entries ?? []).filter((entry: any) => rosterIds.includes(entry.student_id));
        });
        const policyFailureEntries = attendancePolicyFailures.flatMap(item => {
          const { item: current } = withoutStaleAttendance(item, intents);
          return (current?.data?.entries ?? []).filter((entry: any) => rosterIds.includes(entry.student_id));
        });
        const durableEntries = resolutionPending ? [] : (activeConflict?.entries ?? []).filter(entry => rosterIds.includes(entry.student_id));
        const replayRecord = resolutionPending ? null : conflicts.length
          ? buildAttendanceConflictRecordFromReplay(
              scope,
              conflicts,
              replayConflictEntries,
              Date.now(),
              activeConflict,
            )
          : activeConflict;
        // A replayed 409 must enter the same durable resolution path as a direct 409.
        // Persist before exposing the controls so reopening the screen restores the record.
        if (replayRecord && conflicts.length) {
          await saveAttendanceConflict(replayRecord);
        }
        const conflictEntries = [...replayConflictEntries, ...durableEntries, ...idempotencyReplayEntries, ...unclassified409Entries, ...policyFailureEntries];
        const serverForm = buildAttendanceForm(classStudents, r.data.attendance ?? [], []);
        const form = buildAttendanceForm(classStudents, r.data.attendance ?? [], [...pending, ...conflictEntries]);
        setAttendanceVersions(captureAttendanceVersions(rosterIds, r.data.attendance ?? [], scope));
        setConflictFailedIds(resolutionPending ? [...resolvedFailedIds] : [...conflicts, ...idempotencyFailures, ...unclassified409Failures, ...attendancePolicyFailures].map(item => item.id));
        setConflictRecord(resolutionPending ? activeConflict : replayRecord);
        setConflictServerValues({});
        setResolutionCleanupPending(resolutionPending);
        setConflictPending(resolutionPending || conflicts.length > 0 || !!replayRecord);
        setEntries(form);
        // For a conflicted offline save, compare preserved local values with the fresh server baseline
        // so the teacher can deliberately re-submit them against the newly loaded versions.
        setLoadedEntries(resolutionPending || conflicts.length || idempotencyFailures.length || unclassified409Failures.length || attendancePolicyFailures.length || replayRecord ? serverForm : form);
        setLoadedKey(selectionKey);
        setLoadNotice([
          r.fromCache ? 'Offline: showing the attendance last loaded on this device. It may be out of date.' : '',
          pending.length ? 'Some values shown are waiting to sync and are NOT yet saved on the server.' : '',
          conflicts.length ? 'A previous offline save conflicted with a newer server version. Your entered values are preserved; reload the latest versions before resolving.' : '',
          idempotencyFailures.length ? 'A previous attendance request was rejected because its idempotency key was reused with a different payload. Your entries are preserved; this is not a version conflict. Review them and press Save Attendance to send a new request.' : '',
          unclassified409Failures.length ? 'An earlier attendance request was rejected with an unclassified HTTP 409. Its entries are retained, but it cannot safely be treated as a version conflict. Review them and save again to create a new request.' : '',
          attendancePolicyFailures.length ? attendancePolicyFailures.map(item => item.error).filter(Boolean).join(' ') + ' The affected entries remain on this device. Follow the server instruction, then retry on a permitted term and date.' : '',
          resolutionPending ? 'A previous attendance save was already accepted. Local recovery cleanup is pending; do not submit these values again.' : '',
        ].filter(Boolean).join(' '));
      })
      .catch((e: any) => {
        if (!cancelled) {
          setAttendanceError(e?.response?.data?.error ?? 'Could not load saved attendance. Retry before editing so existing records are not accidentally overlooked.');
        }
      })
      .finally(() => { if (!cancelled) setAttendanceLoading(false); });

    return () => { cancelled = true; setAttendanceLoading(false); };
  }, [selectionKey, rosterReady, students, rosterError, user?.id, attendanceRetry, selectedStudentId]);

  // Term metadata is only ever sent when the teacher deliberately edited the
  // field. The form is prefilled from the term as it was when this screen
  // loaded; if another user has since changed the term, an ordinary attendance
  // save must NOT push those prefilled (stale) values back over the newer ones.
  const selectedTermRecord = terms.find(term => term.id === selTerm);
  const savedNextTerm = String(selectedTermRecord?.next_term_begins ?? '').trim();
  const nextTermChanged = isAdmin && nextTermBegins.trim() !== savedNextTerm;

  const handleSave = async () => {
    if (resolutionCleanupPending) {
      setInfoDialog({ title: 'Attendance recovery cleanup pending', message: 'A previous attendance save was already accepted by the server. Retry local recovery cleanup before making another attendance submission.' });
      return;
    }
    if (savingRef.current) return;
    if (!selTerm) { setInfoDialog({ title: 'Select a term', message: 'Choose a term before saving attendance.' }); return; }
    if (!formReady) return;

    const termUpdate: { next_term_begins?: string | null } = {};
    if (nextTermChanged) {
      // Blank means "clear the date"; anything else must be a sensible label.
      const normalized = normalizeNextTermBegins(nextTermBegins);
      if (normalized.ok === false) { setInfoDialog({ title: 'Invalid next-term date', message: normalized.error }); return; }
      termUpdate.next_term_begins = normalized.value;
    }
    const termUpdateRequested = Object.keys(termUpdate).length > 0;

    if (!isAdmin && selectedTermRecord?.is_current === false) {
      setAttendanceError('Attendance can only be entered for the current term. Select the current term or contact the administrator if the term is incorrectly marked.');
      return;
    }
    const targetDays = Number(selectedTermRecord?.days_opened ?? 0);
    if (!Number.isSafeInteger(targetDays) || targetDays <= 0) {
      setInfoDialog({
        title: 'Configure days school opened',
        message: isAdmin
          ? 'Configure approved opening days in More → Attendance Calendar before recording attendance.'
          : 'The administrator must complete the Attendance Calendar before attendance can be recorded.',
      });
      return;
    }
    const built = buildAttendancePayload(classStudents, entries, loadedEntries, targetDays);
    if (built.ok === false) { setInfoDialog({ title: built.title, message: built.message }); return; }
    const termId = Number(selTerm);
    const namespace = getCacheNamespace();
    const scope = { accountId: namespace, schoolCode: effectiveSchoolCode, className: selClass, termId };
    const payload = buildVersionedAttendanceEntries(built.entries, attendanceVersions, scope);
    const studentIds = payload.map(entry => entry.student_id);
    const idempotencyKey = createAttendanceIdempotencyKey();

    savingRef.current = true;
    setSaving(true);
    const errorText = (e: any, fallback: string) => e?.response?.data?.error ?? fallback;
    let termSaved = false;
    let attendanceResponse: any;
    try {
      // Step 1 (only if deliberately edited): term details. These are a
      // separate request from the attendance batch, so the outcome of each is
      // reported separately below. If this step fails, attendance is NOT
      // attempted, so a failure never leaves a half-applied save.
      if (termUpdateRequested) {
        try {
          const response = await api.put(`/academic/terms/${selTerm}`, termUpdate);
          termSaved = true;
          const serverTerm = response?.data?.term;
          // Adopt the server's stored values (not the typed text) and let the
          // selected-term effect reset the form, so a retry cannot resend them.
          setTerms(prev => prev.map(term => term.id === selTerm ? {
            ...term,
            days_opened: serverTerm?.days_opened ?? term.days_opened,
            next_term_begins: serverTerm
              ? serverTerm.next_term_begins
              : ('next_term_begins' in termUpdate ? termUpdate.next_term_begins : term.next_term_begins),
          } : term));
        } catch (e: any) {
          setInfoDialog({
            title: 'Nothing was saved',
            message: `Term details could not be saved, so attendance was not saved either. ${errorText(e, 'Check your connection and try again.')}`,
          });
          return;
        }
      }
      // Step 2: the attendance batch (atomic on the server).
      try {
        // One lane per account: a background sync that is already sending finishes first, and anything it has
        // not sent yet is re-checked against this save, so the latest edit is always the last to arrive.
        attendanceResponse = await saveAttendanceInOrder({
          namespace,
          termId,
          entries: payload,
          put: (intentAt) => api.put('/attendance/bulk', { term_id: termId, attendance_date: attendanceDateInLagos(), entries: payload }, {
            headers: {
              'Idempotency-Key': idempotencyKey,
              ...(effectiveSchoolCode ? { 'x-school-code': effectiveSchoolCode } : {}),
            },
            _attendanceIntentAt: intentAt,
          } as any),
          isConfirmed: isServerConfirmedWrite,
          // Anything older still queued for these students is now obsolete.
          supersedeQueued: () => supersedeQueuedAttendance(termId, studentIds, namespace),
          recordIntent: (intentAt) => recordAttendanceIntent(termId, studentIds, intentAt, namespace),
        });
      } catch (e: any) {
        if (isAttendanceVersionConflict(e)) {
          const rejected: AttendanceConflictRecord = {
            id: 'attendance-conflict-' + Date.now() + '-' + idempotencyKey,
            createdAt: Date.now(), accountId: namespace, schoolCode: effectiveSchoolCode,
            className: selClass, termId, entries: payload, idempotencyKey,
          };
          await saveAttendanceConflict(rejected);
          setConflictRecord(rejected);
          setConflictServerValues({});
          setConflictPending(true);
          setInfoDialog({
            title: 'Attendance changed elsewhere',
            message: 'The server has a newer version of at least one attendance record. Your entries remain on this screen and were not overwritten. Reload the latest server versions, review your entries, then save again to resolve the conflict.',
          });
        } else if (isAttendanceIdempotencyKeyReuse(e)) {
          setInfoDialog({
            title: 'Attendance request key already used',
            message: 'The server rejected this request because its Idempotency-Key was already used with a different payload. This is not a stale attendance-version conflict. Your attendance entries remain on this screen and have not been discarded. Press Save Attendance to submit them as a new request.',
          });
        } else {
          setInfoDialog({
            title: termSaved ? 'Term details saved, attendance NOT saved' : 'Could not save attendance',
            message: termSaved
              ? `Your term details were saved, but attendance for ${payload.length} student(s) was NOT saved. ${errorText(e, 'Check your connection')} Fix the problem and press Save again; the term details will not be resent.`
              : errorText(e, 'Save failed. Check your connection and try again.'),
          });
        }
        return;
      }
      // A queued/202 response is not a confirmed save; the entries stay on screen.
      if (!isServerConfirmedWrite(attendanceResponse)) {
        setInfoDialog({
          title: UNCONFIRMED_WRITE_TITLE,
          message: (termSaved ? 'Term details were saved. ' : '') + unconfirmedWriteMessage(`attendance for ${payload.length} student(s)`),
        });
        return;
      }
      setLoadedEntries(prev => ({ ...prev, ...Object.fromEntries(payload.map(e => [e.student_id, String(e.days_present)])) }));
      // Adopt only versions actually returned by the server; never guess a revision locally.
      const returned = Array.isArray(attendanceResponse?.data?.attendance)
        ? attendanceResponse.data.attendance
        : Array.isArray(attendanceResponse?.data?.versions) ? attendanceResponse.data.versions : [];
      if (returned.length) {
        const returnedIds = returned.map((row: any) => row?.student_id).filter((id: unknown): id is string => typeof id === 'string');
        const nextVersions = captureAttendanceVersions(returnedIds, returned, scope);
        setAttendanceVersions(prev => ({ ...prev, ...nextVersions }));
      }
      let resolutionTombstone: AttendanceConflictRecord | null = null;
      if (conflictRecord || conflictFailedIds.length) {
        const recoveryBase: AttendanceConflictRecord = conflictRecord ?? {
          accountId: namespace,
          schoolCode: effectiveSchoolCode,
          className: selClass,
          termId,
          id: `attendance-resolution-${Date.now()}-${idempotencyKey}`,
          createdAt: Date.now(),
          entries: payload,
          idempotencyKey,
        };
        resolutionTombstone = markAttendanceConflictResolutionPending(recoveryBase, conflictFailedIds, idempotencyKey);
        try {
          // Persist the one-key tombstone BEFORE deleting failed writes or the conflict record.
          await saveAttendanceConflict(resolutionTombstone);
          setConflictRecord(resolutionTombstone);
          setResolutionCleanupPending(true);
          setConflictPending(true);
        } catch {
          setConflictPending(true);
          setResolutionCleanupPending(false);
          setLoadNotice('Attendance was accepted by the server, but this device could not save the durable recovery marker. Do not submit these values again. Keep the app data intact and retry when storage is available.');
          setInfoDialog({
            title: 'Attendance saved; recovery marker not stored',
            message: 'The server accepted your attendance, but the device could not persist the marker needed to finish local cleanup safely. Do not submit again or clear app data. Retry recovery after storage is available.',
          });
          return;
        }
      }
      try {
        await cleanupAttendanceConflictRecovery(
          conflictFailedIds,
          id => removeFailedWrite(id, namespace),
          async () => {
            if (resolutionTombstone?.resolution) {
              await removeAttendanceOutboxByIdempotencyKeys(resolutionTombstone.resolution.idempotencyKeys, namespace);
              await removeAttendanceConflict({ accountId: namespace, schoolCode: effectiveSchoolCode, className: selClass, termId });
            } else if (conflictRecord) {
              await removeAttendanceConflict({ accountId: namespace, schoolCode: effectiveSchoolCode, className: selClass, termId });
            }
          },
        );
      } catch (cleanupError: any) {
        // The durable tombstone remains in the scoped conflict record. Startup replay,
        // failed-write retry and screen hydration all suppress this exact accepted request.
        setConflictPending(true);
        setResolutionCleanupPending(!!resolutionTombstone);
        setConflictRecord(resolutionTombstone ?? conflictRecord);
        setConflictFailedIds(conflictFailedIds);
        setLoadNotice('Attendance was saved on the server, but local recovery cleanup is incomplete. Do not submit these values again. Retry recovery cleanup before continuing.');
        setInfoDialog({
          title: 'Attendance saved; recovery cleanup incomplete',
          message: 'The server accepted your attendance, but this device could not finish clearing the local recovery records. The durable recovery marker is retained; Do not press Save Attendance again. Retry cleanup before continuing.',
        });
        return;
      }
      setConflictFailedIds([]);
      setConflictRecord(null);
      setResolutionCleanupPending(false);
      setConflictServerValues({});
      setConflictPending(false);
      setLoadNotice('');
      setInfoDialog({
        title: termSaved ? 'Term details and attendance saved' : 'Attendance saved',
        message: termSaved
          ? `Term details were updated and attendance for ${payload.length} student(s) was saved successfully.`
          : `Attendance for ${payload.length} student(s) was saved successfully.`,
      });
    } finally { savingRef.current = false; setSaving(false); }
  };

  if (loading) return <Loader />;

  if (setupError) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.background, justifyContent: 'center', padding: Spacing.md }}>
        <ActionableError message={setupError} context="attendance" onRetry={() => { setLoading(true); setSetupRetry(v => v + 1); }} retryLabel="Retry loading" />
      </View>
    );
  }

  if (isAdmin && !effectiveSchoolCode) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.background }}>
        <Empty message="Pick a school in the header above to take attendance." />
      </View>
    );
  }

  return (
    <>
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      <PageContainer style={{ padding: Spacing.sm }}>
        <Card>
          <View style={isWide ? styles.filterRow : undefined}>
            <View style={isWide ? styles.filterCol : undefined}>
              <Text style={styles.filterLabel}>Class</Text>
              <View style={styles.pickerWrap}>
                <Picker selectedValue={selClass} onValueChange={setSelClass} enabled={!saving} accessibilityLabel="Select attendance class">
                  {classes.map(c => <Picker.Item key={c} label={c} value={c} />)}
                </Picker>
              </View>
            </View>
            <View style={isWide ? styles.filterCol : undefined}>
              <Text style={styles.filterLabel}>Term</Text>
              <View style={styles.pickerWrap}>
                <Picker selectedValue={selTerm} onValueChange={v => setSelTerm(v ? Number(v) : '')} enabled={!saving} accessibilityLabel="Select attendance term">
                  {selTerm === '' && <Picker.Item label="Select a term" value="" />}
                  {terms.map(t => <Picker.Item key={t.id} label={`${t.name} – ${t.academic_year}`} value={t.id} />)}
                </Picker>
              </View>
            </View>
            <View style={isWide ? styles.filterCol : undefined}>
              <Input
                label={isAdmin ? 'Days School Opened (this term)' : 'Days School Opened (set by an administrator)'}
                value={daysOpened}
                onChangeText={setDaysOpened}
                keyboardType="numeric"
                placeholder="e.g. 60"
                editable={false}
              />
              {Number(daysOpened) <= 0 && (
                <Text style={styles.loadError}>
                  {isAdmin
                    ? 'Configure approved opening days in More → Attendance Calendar before recording attendance.'
                    : 'The administrator must complete the Attendance Calendar before attendance can be recorded.'}
                </Text>
              )}
            </View>
            {isAdmin && (
              <View style={isWide ? styles.filterCol : undefined}>
                <Input
                  label="Next Term Begins"
                  value={nextTermBegins}
                  onChangeText={setNextTermBegins}
                  placeholder="e.g. Monday, 12th January"
                />
              </View>
            )}
          </View>
        </Card>
      </PageContainer>

      <PageContainer style={{ padding: Spacing.sm, paddingTop: 0 }}>
        <Card>
          <SectionHeader title={`${selClass} Attendance`} />
          {loadNotice ? <Text style={styles.loadError}>{loadNotice}</Text> : null}
          {resolutionCleanupPending ? (
            <View style={styles.loadErrorWrap}>
              <Text style={styles.loadError}>A previous attendance save was already accepted by the server. Durable local recovery cleanup is still pending, so no new attendance write will be sent.</Text>
              <Btn label="Retry recovery cleanup" onPress={() => setAttendanceRetry(v => v + 1)} variant="outline" />
            </View>
          ) : conflictPending || conflictRecord ? (
            <View style={styles.loadErrorWrap}>
              <Text style={styles.loadError}>Conflict recovery is required. Your local entries are retained and automatic replay is stopped for this rejected save.</Text>
              <Btn label="Reload latest versions (keep my entries)" onPress={async () => {
                if (!selClass || !selTerm || !rosterReady) return;
                try {
                  const response: any = await api.get('/attendance', { params: { class_name: selClass, term_id: selTerm, school_code: effectiveSchoolCode ?? undefined } });
                  if (response.fromCache) throw new Error('A live server response is required to resolve this conflict.');
                  const scope = { accountId: getCacheNamespace(), schoolCode: effectiveSchoolCode, className: selClass, termId: Number(selTerm) };
                  setAttendanceVersions(captureAttendanceVersions(classStudents.map(s => s.id), response.data.attendance ?? [], scope));
                  setLoadedEntries(buildAttendanceForm(classStudents, response.data.attendance ?? [], []));
                  setConflictServerValues(Object.fromEntries((response.data.attendance ?? []).map((row: any) => [row.student_id, String(row.days_present ?? '')])));
                  setConflictPending(false);
                  setLoadNotice('Latest live server values and versions loaded. Compare the server values with your retained entries before resolving.');
                } catch (error: any) {
                  setInfoDialog({ title: 'Could not reload latest versions', message: error?.response?.data?.error ?? error?.message ?? 'Connect to the server and try again.' });
                }
              }} variant="outline" />
              {Object.keys(conflictServerValues).length > 0 && conflictRecord ? (
                <View style={{ marginTop: Spacing.sm }}>
                  <Text style={styles.loadError}>Latest server values versus your retained entries:</Text>
                  {conflictRecord.entries.map(entry => {
                    const student = classStudents.find(item => item.id === entry.student_id);
                    if (!student) return null;
                    return <Text key={entry.student_id} style={styles.td}>{student.full_name}: Server {conflictServerValues[entry.student_id] ?? '—'} | Your entry {entries[entry.student_id] ?? String(entry.days_present)}</Text>;
                  })}
                  <Btn label="Discard rejected entries and use server values" variant="outline" onPress={async () => {
                    const scope = { accountId: getCacheNamespace(), schoolCode: effectiveSchoolCode, className: selClass, termId: Number(selTerm) };
                    const nextEntries = applyAttendanceConflictServerValues(entries, conflictRecord.entries, conflictServerValues);
                    try {
                      await cleanupAttendanceConflictRecovery(
                        conflictFailedIds,
                        id => removeFailedWrite(id, scope.accountId),
                        () => removeAttendanceConflict(scope),
                      );
                    } catch (cleanupError: any) {
                      setLoadNotice('Local discard was not completed. Your teacher entries and conflict recovery state are retained. Check device storage and retry.');
                      setInfoDialog({
                        title: 'Could not discard attendance entries',
                        message: 'The local recovery records could not all be cleared, so no entries were discarded. Your teacher entries and recovery state are retained. Check device storage and try again.',
                      });
                      return;
                    }
                    setEntries(nextEntries);
                    setConflictFailedIds([]);
                    setConflictRecord(null);
                    setConflictServerValues({});
                    setConflictPending(false);
                    setLoadNotice('Rejected local entries discarded. The form now uses the latest server values.');
                  }} />
                  <Text style={styles.loadError}>To keep your entries, leave them unchanged and press Save Attendance. Fresh server versions have been loaded.</Text>
                </View>
              ) : null}
            </View>
          ) : null}
          <View style={styles.tableHeader}>
            <Text style={[styles.th, { flex: 2, textAlign: 'left' }]}>Student</Text>
            <Text style={styles.th}>Days Present</Text>
          </View>
          {!classes.length ? (
            <Empty message={isAdmin ? 'No classes were found for this school.' : 'You have no approved class-teacher assignment, so there is no class to take attendance for. Contact the school administrator.'} />
          ) : rosterError ? (
            <View style={styles.loadErrorWrap}>
              <ActionableError message={rosterError} context="attendance" onRetry={() => setRosterRetry(v => v + 1)} retryLabel="Retry roster" />
            </View>
          ) : rosterLoading ? <Loader /> : attendanceError ? (
            <View style={styles.loadErrorWrap}>
              <ActionableError message={attendanceError} context="attendance" onRetry={() => setAttendanceRetry(v => v + 1)} retryLabel="Retry saved attendance" />
            </View>
          ) : !rosterReady ? <Loader /> : classStudents.length === 0 ? <Empty message="No students are registered in this class yet." />
            : !selTerm ? <Empty message="Select a term to see and record attendance." />
            : !formReady ? <Loader /> : classStudents.map((s, i) => (
            <View key={s.id} style={[styles.row, i % 2 === 0 && styles.rowAlt]}>
              <Text style={[styles.td, { flex: 2, textAlign: 'left' }]} numberOfLines={1}>{s.full_name}</Text>
              <Input
                value={entries[s.id] ?? ''}
                onChangeText={v => setEntries(prev => ({ ...prev, [s.id]: v }))}
                keyboardType="numeric"
                placeholder="0"
                editable={!saving}
                accessibilityLabel={`${s.full_name} days present`}
                style={{ flex: 1, marginBottom: 0 }}
              />
            </View>
          ))}
          <Btn label={saving ? 'Saving…' : 'Save Attendance'} onPress={handleSave} loading={saving} disabled={saving || conflictPending || rosterLoading || !!rosterError || attendanceLoading || !!attendanceError || !formReady || classStudents.length === 0} style={{ marginTop: Spacing.md }} />
        </Card>
      </PageContainer>
    </ScrollView>
    <ConfirmDialog visible={!!infoDialog} title={infoDialog?.title ?? ''} message={infoDialog?.message ?? ''} hideCancel onConfirm={() => setInfoDialog(null)} onCancel={() => setInfoDialog(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  loadErrorWrap: { paddingVertical: Spacing.md },
  loadError: { color: Colors.error, fontSize: Fonts.sizes.sm, marginBottom: Spacing.sm },
  container:   { flex: 1, backgroundColor: Colors.background },
  filterLabel: { fontSize: Fonts.sizes.xs, fontWeight: '700', color: Colors.textSub, marginBottom: 2, marginTop: Spacing.xs },
  filterRow:   { flexDirection: 'row', gap: Spacing.md, alignItems: 'flex-start' },
  filterCol:   { flex: 1, minWidth: 0 },
  pickerWrap:  { borderWidth: 1.5, borderColor: Colors.border, borderRadius: Radius.sm, backgroundColor: Colors.white, marginBottom: Spacing.xs },
  tableHeader: { flexDirection: 'row', backgroundColor: Colors.primary, borderRadius: Radius.sm, padding: 8, marginBottom: 4 },
  th:          { flex: 1, color: Colors.white, fontWeight: '700', fontSize: Fonts.sizes.xs, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 0.5 },
  row:         { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderColor: Colors.border, gap: Spacing.sm },
  rowAlt:      { backgroundColor: '#F8FAFC' },
  td:          { flex: 1, fontSize: Fonts.sizes.sm, color: Colors.text, textAlign: 'center' },
});

// CI validation marker: term days-opened attendance setup is on master.
