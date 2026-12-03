import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, ScrollView, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Fonts } from '../theme';
import {
  subscribeConnectivity, isOnline, outboxCount,
  getFailedWrites, requeueFailedWrite, removeFailedWrite, type FailedRequest,
} from '../offline';
import { describeQueuedWrite, summarizeQueuedPayload } from '../offline/writeStatus';
import { flushOutbox } from '../api/client';

export default function OfflineBanner() {
  const [online, setOnline]   = useState(true);
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [queueError, setQueueError] = useState(false);
  const [failed, setFailed] = useState<FailedRequest[]>([]);
  const [reviewOpen, setReviewOpen] = useState(false);
  // Brief "confirmed" notice after queued changes are accepted by the server.
  const [confirmedCount, setConfirmedCount] = useState(0);
  const confirmedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshPending = useCallback(async () => {
    try {
      setPending(await outboxCount());
      setFailed(await getFailedWrites());
      setQueueError(false);
    } catch {
      // A storage read/parse failure must not be presented as an empty queue:
      // the user needs to know saved changes could not be inspected.
      setQueueError(true);
    }
  }, []);

  const runFlush = useCallback(async () => {
    setSyncing(true);
    try {
      const result = await flushOutbox();
      if (result.synced > 0) {
        setConfirmedCount(result.synced);
        if (confirmedTimer.current) clearTimeout(confirmedTimer.current);
        confirmedTimer.current = setTimeout(() => setConfirmedCount(0), 8000);
      }
    } catch { /* retain the queue and show its state below */ }
    await refreshPending();
    setSyncing(false);
  }, [refreshPending]);

  useEffect(() => {
    (async () => {
      try { setOnline(await isOnline()); } catch { setOnline(false); }
      await refreshPending();
    })();

    const unsub = subscribeConnectivity(async (isNowOnline) => {
      setOnline(isNowOnline);
      if (isNowOnline) {
        await runFlush();
      } else {
        await refreshPending();
      }
    });

    // Also poll occasionally in case items get queued mid-session (e.g. a
    // write attempted while still "online" per NetInfo but the request
    // itself timed out or failed).
    const interval = setInterval(() => { refreshPending().catch(() => {}); }, 4000);

    return () => {
      unsub(); clearInterval(interval);
      if (confirmedTimer.current) clearTimeout(confirmedTimer.current);
    };
  }, [refreshPending, runFlush]);

  const handleRetryNow = async () => { await runFlush(); };

  const retryFailed = async (item: FailedRequest) => {
    try {
      const result = await requeueFailedWrite(item.id);
      if (result.supersededStudentIds.length) {
        // Not hidden: the teacher is told why part or all of the retry was not sent.
        Alert.alert(
          result.requeued ? 'Part of this change was not retried' : 'Not retried — a newer value exists',
          `A newer ${describeQueuedWrite(item.url).toLowerCase()} value was saved for ${result.supersededStudentIds.length} student${result.supersededStudentIds.length === 1 ? '' : 's'} after this one was rejected, so the older value was not sent and the newer one stays. ${result.requeued ? 'The rest was put back in the sync queue.' : 'Nothing else was in this change.'}`,
        );
      }
    } catch {
      Alert.alert('Could not retry', 'The change could not be put back in the sync queue. It has been kept.');
    }
    await refreshPending();
    if (online) await runFlush();
  };

  const discardFailed = (item: FailedRequest) => {
    Alert.alert(
      'Discard this change?',
      `${describeQueuedWrite(item.url)} that the server rejected will be permanently removed from this device. Re-enter it from the screen if it is still needed.`,
      [
        { text: 'Keep', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: async () => {
          try { await removeFailedWrite(item.id); } catch { /* kept */ }
          await refreshPending();
        } },
      ],
    );
  };

  const hasFailed = failed.length > 0;
  const showConfirmed = confirmedCount > 0 && pending === 0 && !hasFailed;
  if (online && pending === 0 && !queueError && !hasFailed && !showConfirmed) return null;

  return (
    <>
      {hasFailed && (
        <View style={[styles.bar, styles.warning]}>
          <Ionicons name="alert-circle-outline" size={16} color={Colors.white} />
          <Text style={styles.text}>
            {`${failed.length} change${failed.length === 1 ? '' : 's'} NOT saved — the server rejected ${failed.length === 1 ? 'it' : 'them'}`}
          </Text>
          <TouchableOpacity onPress={() => setReviewOpen(true)}>
            <Text style={styles.retry}>Review</Text>
          </TouchableOpacity>
        </View>
      )}
      {(!online || pending > 0 || queueError || showConfirmed) && (
        <View style={[styles.bar, queueError ? styles.warning : showConfirmed ? styles.confirmed : !online ? styles.offline : styles.syncing]}>
          <Ionicons
            name={showConfirmed ? 'checkmark-circle-outline' : !online ? 'cloud-offline-outline' : 'sync-outline'}
            size={16}
            color={Colors.white}
          />
          <Text style={styles.text}>
            {queueError
              ? 'Unable to read saved changes — check device storage before signing out'
              : showConfirmed
              ? `${confirmedCount} change${confirmedCount === 1 ? '' : 's'} synced and confirmed by the server`
              : !online
              ? pending > 0
                ? `Offline — ${pending} change${pending === 1 ? '' : 's'} NOT yet saved, will sync automatically`
                : 'Offline — you can keep working'
              : syncing
                ? 'Syncing changes…'
                : `${pending} change${pending === 1 ? '' : 's'} pending sync — not yet confirmed as saved`}
          </Text>
          {online && (pending > 0 || queueError) && !syncing && (
            <TouchableOpacity onPress={handleRetryNow}>
              <Text style={styles.retry}>Retry</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      <Modal visible={reviewOpen && hasFailed} animationType="slide" transparent onRequestClose={() => setReviewOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Changes that were not saved</Text>
            <Text style={styles.sheetHint}>
              The server rejected these changes when they were synced. They are kept here so nothing is lost.
              Retry after fixing the cause (e.g. permissions), or re-enter the data on its screen and discard the old copy.
            </Text>
            <ScrollView style={{ maxHeight: 360 }}>
              {failed.map(item => {
                const summary = summarizeQueuedPayload(item.url, item.data);
                return (
                  <View key={item.id} style={styles.item}>
                    <Text style={styles.itemTitle}>
                      {describeQueuedWrite(item.url)}{summary ? ` · ${summary}` : ''}
                    </Text>
                    <Text style={styles.itemMeta}>{new Date(item.createdAt).toLocaleString()}</Text>
                    <Text style={styles.itemError}>{item.error}</Text>
                    <View style={styles.itemActions}>
                      <TouchableOpacity onPress={() => retryFailed(item)}><Text style={styles.action}>Retry</Text></TouchableOpacity>
                      <TouchableOpacity onPress={() => discardFailed(item)}><Text style={[styles.action, { color: Colors.error }]}>Discard</Text></TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
            <TouchableOpacity onPress={() => setReviewOpen(false)} style={{ alignSelf: 'flex-end', marginTop: Spacing.sm }}>
              <Text style={styles.action}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingVertical: 8, paddingHorizontal: Spacing.md,
  },
  offline: { backgroundColor: '#616161' },
  syncing: { backgroundColor: Colors.primary },
  confirmed: { backgroundColor: '#2E7D32' },
  warning: { backgroundColor: Colors.error },
  text: { color: Colors.white, fontSize: Fonts.sizes.xs, fontWeight: '600', flex: 1 },
  retry: { color: Colors.white, fontSize: Fonts.sizes.xs, fontWeight: '800', textDecorationLine: 'underline' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: Colors.white, padding: Spacing.md, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  sheetTitle: { fontSize: Fonts.sizes.md, fontWeight: '800', marginBottom: 4 },
  sheetHint: { fontSize: Fonts.sizes.xs, color: '#555', marginBottom: Spacing.sm },
  item: { borderTopWidth: 1, borderTopColor: '#E0E0E0', paddingVertical: Spacing.sm },
  itemTitle: { fontWeight: '700' },
  itemMeta: { fontSize: Fonts.sizes.xs, color: '#777' },
  itemError: { color: Colors.error, marginTop: 2 },
  itemActions: { flexDirection: 'row', gap: 20, marginTop: 6 },
  action: { fontWeight: '800', color: Colors.primary },
});
