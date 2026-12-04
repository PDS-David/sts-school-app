import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Modal, RefreshControl } from 'react-native';
import api from '../../api/client';
import { Loader, Empty, Btn, Input, Badge, Card } from '../../components/UI';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Colors, Spacing, Fonts } from '../../theme';
import TeacherAllocationReview from './TeacherAllocationReview';

// DEF-009: Finance Admin (and Operations Admin) verify public registrations here. The server enforces who may
// act and on which school; this screen only presents the three allowed operations: list, approve, reject
// with a written reason. It never queues a decision offline: a decision is shown as done only when the server confirms it.

type Registration = {
  id: string;
  username: string;
  full_name: string | null;
  role: 'student' | 'parent' | 'teacher';
  school_code: string | null;
  phone?: string | null;
  assigned_class?: string | null;
  assigned_class_names?: string[] | null;
  requested_teacher_assignments?: Array<{ class_name: string; role: 'class_teacher' | 'subject_teacher'; subject_id: number | null; subject_name: string | null; status: string }>;
  created_at?: string;
};

export default function RegistrationReviewScreen() {
  const [rows, setRows] = useState<Registration[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [approveTarget, setApproveTarget] = useState<Registration | null>(null);
  const [allocationTarget, setAllocationTarget] = useState<Registration | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Registration | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/registrations/pending');
      setRows(Array.isArray(data?.registrations) ? data.registrations : []);
      setLoadError(null);
    } catch (e: any) {
      setLoadError(e?.response?.data?.error ?? 'Could not load registrations. Check your connection and try again.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const approve = async () => {
    const u = approveTarget;
    if (!u || busy) return;
    setApproveTarget(null);
    setBusy(true);
    try {
      await api.post(`/registrations/${u.id}/approve`, {});
      setNotice({ title: 'Approved', message: `${u.full_name || u.username} can now sign in.` });
    } catch (e: any) {
      setNotice({ title: 'Not approved', message: e?.response?.data?.error ?? 'Could not approve. Nothing was changed. Check your connection and try again.' });
    } finally {
      setBusy(false);
      void load();
    }
  };

  const reject = async () => {
    const u = rejectTarget;
    const text = reason.trim();
    if (!u || busy || text.length < 3) return;
    setBusy(true);
    try {
      await api.post(`/registrations/${u.id}/reject`, { reason: text });
      setRejectTarget(null);
      setNotice({ title: 'Rejected', message: `${u.full_name || u.username}'s registration was rejected. Nothing was deleted.` });
    } catch (e: any) {
      setRejectTarget(null);
      setNotice({ title: 'Not rejected', message: e?.response?.data?.error ?? 'Could not reject. Nothing was changed. Check your connection and try again.' });
    } finally {
      setBusy(false);
      void load();
    }
  };

  if (rows === null && !loadError) return <Loader />;

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      {loadError && (
        <Card style={{ margin: Spacing.md }}>
          <Text style={styles.error}>{loadError}</Text>
          <Btn label="Try again" variant="outline" onPress={() => { setLoadError(null); void load(); }} />
        </Card>
      )}
      <FlatList
        data={rows ?? []}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ padding: Spacing.md }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}
        ListEmptyComponent={loadError ? null : <Empty message="No registrations are waiting for approval." />}
        renderItem={({ item }) => (
          <Card style={{ marginBottom: Spacing.sm }}>
            <Text style={styles.name}>{item.full_name || item.username}</Text>
            <Text style={styles.meta}>@{item.username}{item.phone ? ` · ${item.phone}` : ''}</Text>
            <View style={styles.badges}>
              <Badge label={item.role} color={Colors.primary} />
              {item.school_code ? <Badge label={item.school_code} color={Colors.accent} /> : null}
            </View>
            {item.role === 'teacher' && (
              <>
                {item.requested_teacher_assignments?.length ? (
                  <View style={styles.assignmentBlock}>
                    <Text style={styles.assignmentHeading}>Requested teaching allocation</Text>
                    {item.requested_teacher_assignments.map((assignment, index) => (
                      <Text key={`${assignment.class_name}-${assignment.subject_id ?? 'class'}-${index}`} style={styles.meta}>
                        {assignment.class_name}: {assignment.role === 'class_teacher' ? 'Class teacher (all subjects)' : assignment.subject_name ?? 'Selected subject'}
                      </Text>
                    ))}
                    <Text style={styles.pendingNote}>Pending your approval — no teaching access is active yet.</Text>
                  </View>
                ) : (
                  <Text style={styles.meta}>
                    Classes: {[item.assigned_class, ...(item.assigned_class_names ?? [])].filter(Boolean).join(', ') || 'No requested allocation found'}
                  </Text>
                )}
              </>
            )}
            <View style={styles.actions}>
              {item.role === 'teacher'
                ? <Btn label="Review & allocate" onPress={() => setAllocationTarget(item)} disabled={busy} style={{ flex: 1 }} />
                : <Btn label="Approve" onPress={() => setApproveTarget(item)} disabled={busy} style={{ flex: 1 }} />}
              <Btn label="Reject" variant="danger" onPress={() => { setReason(''); setRejectTarget(item); }} disabled={busy} style={{ flex: 1 }} />
            </View>
          </Card>
        )}
      />

      <TeacherAllocationReview
        teacher={allocationTarget}
        onClose={() => setAllocationTarget(null)}
        onComplete={(message) => { setAllocationTarget(null); setNotice({ title: 'Teacher allocated and approved', message }); void load(); }}
      />

      <ConfirmDialog
        visible={!!approveTarget}
        title="Approve registration"
        message={`Approve ${approveTarget?.full_name || approveTarget?.username}? They will be able to sign in.`}
        confirmLabel="Approve"
        onConfirm={() => { void approve(); }}
        onCancel={() => setApproveTarget(null)}
      />
      <ConfirmDialog
        visible={!!notice}
        title={notice?.title ?? ''}
        message={notice?.message ?? ''}
        confirmLabel="OK"
        hideCancel
        onConfirm={() => setNotice(null)}
        onCancel={() => setNotice(null)}
      />

      <Modal visible={!!rejectTarget} animationType="fade" transparent onRequestClose={() => setRejectTarget(null)}>
        <View style={styles.overlay}>
          <Card>
            <Text style={styles.name}>Reject registration</Text>
            <Text style={styles.meta}>@{rejectTarget?.username} will not be able to sign in. Nothing is deleted.</Text>
            <Input label="Reason (required)" value={reason} onChangeText={(v) => setReason(v.slice(0, 300))} multiline numberOfLines={3} />
            <View style={styles.actions}>
              <Btn label="Cancel" variant="outline" onPress={() => setRejectTarget(null)} disabled={busy} style={{ flex: 1 }} />
              <Btn label="Reject" variant="danger" onPress={() => { void reject(); }} loading={busy} disabled={reason.trim().length < 3} style={{ flex: 1 }} />
            </View>
          </Card>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: Fonts.sizes.md, fontWeight: '700', color: Colors.text },
  meta: { fontSize: Fonts.sizes.sm, color: Colors.textSub, marginTop: 2 },
  badges: { flexDirection: 'row', gap: Spacing.xs, marginTop: Spacing.xs, marginBottom: Spacing.xs },
  actions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.sm },
  error: { color: Colors.error, marginBottom: Spacing.sm },
  assignmentBlock: { marginTop: Spacing.sm, padding: Spacing.sm, borderWidth: 1, borderColor: Colors.border, borderRadius: 8 },
  assignmentHeading: { fontSize: Fonts.sizes.sm, fontWeight: '700', color: Colors.text, marginBottom: Spacing.xs },
  pendingNote: { fontSize: Fonts.sizes.xs, color: Colors.textSub, marginTop: Spacing.xs },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: Spacing.lg },
});
