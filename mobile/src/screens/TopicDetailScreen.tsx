import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, useWindowDimensions } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import api, { BASE_URL } from '../api/client';
import { getSecureItem } from '../api/secureTokenStorage';
import { loadLessonAssets } from '../api/lessonAssets';
import { lessonImageLabel } from '../api/lessonImage';
import { attributionLines } from '../api/lessonAttribution';
import { Card, Btn, Loader, SectionHeader } from '../components/UI';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Colors, Spacing, Fonts, Radius } from '../theme';

// A lesson picture (Music notation, Basic Technology diagram) served by
// GET /learning/assets/:id. The bytes need the same Bearer token as every other
// call, so the image is loaded with an Authorization header. Labels live inside
// the picture, so it is shown whole (resizeMode="contain", never cropped) at
// full width, with its height taken from the picture's own proportions once it
// has loaded. Pictures wider than WIDE_PICTURE_PX scroll sideways instead (below). Animated GIFs are passed straight through unchanged.
const SAFE_SVG_STYLE_PROPERTIES = new Set([
  'font', 'font-family', 'font-size', 'font-weight', 'fill', 'stroke', 'stroke-width',
  'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'marker-end', 'rx', 'ry', 'text-anchor',
]);

function hasSafeSvgStyles(source: string): boolean {
  const openingTags = (source.match(/<style\b/gi) ?? []).length;
  const blocks = [...source.matchAll(/<style\s*>([\s\S]*?)<\/style>/gi)];
  if (openingTags !== blocks.length) return false;
  for (const block of blocks) {
    const css = block[1];
    const rulePattern = /([^{}]+)\{([^{}]*)\}/g;
    let cursor = 0;
    let rules = 0;
    let match: RegExpExecArray | null;
    while ((match = rulePattern.exec(css)) !== null) {
      if (css.slice(cursor, match.index).trim()) return false;
      const selectors = match[1].trim().split(',');
      if (!selectors.length || !selectors.every(selector => /^\.[A-Za-z_][\w-]*$/.test(selector.trim()))) return false;
      const declarations = match[2].split(';').map(value => value.trim()).filter(Boolean);
      if (!declarations.length) return false;
      for (const declaration of declarations) {
        const separator = declaration.indexOf(':');
        if (separator <= 0) return false;
        const property = declaration.slice(0, separator).trim().toLowerCase();
        const value = declaration.slice(separator + 1).trim();
        if (!SAFE_SVG_STYLE_PROPERTIES.has(property) || !/^[A-Za-z0-9#.,%+\-_\s()'"]+$/.test(value)) return false;
        if (/url\s*\(/i.test(value) && !(property === 'marker-end' && /^url\(\s*["']?#[A-Za-z_][\w.-]*["']?\s*\)$/i.test(value))) return false;
        if (/[@\\]|expression|javascript:|data:/i.test(value)) return false;
      }
      cursor = rulePattern.lastIndex;
      rules++;
    }
    if (!rules || css.slice(cursor).trim()) return false;
  }
  return true;
}

export const WIDE_PICTURE_PX = 1500;
export const WIDE_PICTURE_SCALE = 0.45;
export function LessonImage({ asset, token, onRetry }: { asset: any; token: string; onRetry: () => void }) {
  const [ratio, setRatio] = useState(4 / 3);
  const [srcWidth, setSrcWidth] = useState(0);
  const [failed, setFailed] = useState(false);
  const [svgXml, setSvgXml] = useState<string | null>(null);
  const { width: screenWidth } = useWindowDimensions();
  const isSvg = asset.mime === 'image/svg+xml';

  // SVG bytes are fetched with the same authenticated endpoint as raster images,
  // then parsed into native SVG primitives. They are never opened in a WebView.
  useEffect(() => {
    if (!isSvg) return;
    let alive = true;
    setSvgXml(null);
    setFailed(false);
    (async () => {
      const response = await fetch(`${BASE_URL}${asset.url}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error(`SVG request failed: ${response.status}`);
      const contentType = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
      if (contentType !== 'image/svg+xml') throw new Error('Unexpected SVG content type');
      const xml = await response.text();
      if (xml.length > 1_000_000 || !hasSafeSvgStyles(xml) || /<!DOCTYPE|<!ENTITY|<\s*(?:script|foreignObject|iframe|object|embed|image|audio|video|meta|link|base|set|animate|animateTransform|animateMotion|animateColor|mpath|feImage|use)\b|<\?xml-stylesheet|\bon[a-z][\w:-]*\s*=|\b(?:href|src|style)\s*=|javascript:|data:|@import|url\(\s*(?!["']?#)/i.test(xml)) {
        throw new Error('Unsafe SVG content');
      }
      const viewBox = xml.match(/<svg\b[^>]*\bviewBox=["']\s*([0-9.+-]+)[,\s]+([0-9.+-]+)[,\s]+([0-9.+-]+)[,\s]+([0-9.+-]+)\s*["']/i);
      if (!viewBox) throw new Error('SVG viewBox is missing');
      const [, , , widthText, heightText] = viewBox;
      const width = Number(widthText), height = Number(heightText);
      if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new Error('SVG viewBox is invalid');
      if (alive) { setRatio(width / height); setSrcWidth(width); setSvgXml(xml); }
    })().catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [isSvg, asset.id, asset.url, token]);
  // A wide picture (long music systems) squeezed to a phone width makes staves and
  // labels too small to read. Pictures at least WIDE_PICTURE_PX wide are shown at
  // WIDE_PICTURE_SCALE of their own width inside a sideways scroll, never cropped.
  const wide = srcWidth >= WIDE_PICTURE_PX;
  const wideWidth = Math.max(screenWidth, Math.round(srcWidth * WIDE_PICTURE_SCALE));
  if (failed) {
    return <View style={styles.assetWrap}>
      <Text style={styles.assetFailed}>This lesson picture could not be loaded.</Text>
      <Btn label="Retry pictures" onPress={onRetry} />
    </View>;
  }
  const image = isSvg
    ? svgXml
      ? <SvgXml xml={svgXml} width={wide ? wideWidth : '100%'} height={wide ? wideWidth / ratio : screenWidth / ratio} accessibilityLabel={lessonImageLabel(asset)} />
      : <Text style={styles.assetCaption}>Loading vector illustration…</Text>
    : (
      <Image
        source={{ uri: `${BASE_URL}${asset.url}`, headers: { Authorization: `Bearer ${token}` } }}
        style={wide ? { width: wideWidth, aspectRatio: ratio, backgroundColor: '#fff' } : { width: '100%', aspectRatio: ratio, backgroundColor: '#fff' }}
        resizeMode="contain"
        accessibilityLabel={lessonImageLabel(asset)}
        onLoad={(e: any) => {
          const src = e?.nativeEvent?.source;
          if (src?.width && src?.height) { setRatio(src.width / src.height); setSrcWidth(src.width); }
        }}
        onError={() => setFailed(true)}
      />
    );
  return (
    <View style={styles.assetWrap}>
      {wide
        ? <ScrollView horizontal showsHorizontalScrollIndicator>{image}</ScrollView>
        : image}
      {wide ? <Text style={styles.assetCaption}>Swipe sideways to see the whole picture.</Text> : null}
      {asset.caption ? <Text style={styles.assetCaption}>{asset.caption}</Text> : null}
    </View>
  );
}

// POST /learning/topics/:id/progress is explicitly excluded from the offline outbox
// (see api/client.ts) — it needs a live round trip and fails immediately,
// honestly, when offline. Once it's been called successfully at least once
// for a topic, though, the resulting `summary` comes back on every GET
// /learning/topics (a normal cached GET), so re-reading an
// already-completed topic works fully offline from then on.
export default function TopicDetailScreen({ route, navigation }: any) {
  const { topic: initialTopic, openListening } = route.params as { topic: any; openListening?: boolean };
  const routedToListening = useRef(false);

  // The French dialogue topic opens its listening activity first, then returns
  // to this lesson so the student can continue with the study notes and practice.
  useEffect(() => {
    if (openListening && !routedToListening.current) {
      routedToListening.current = true;
      navigation.navigate('FrenchListening', { topic: initialTopic });
    }
  }, [openListening, initialTopic, navigation]);
  const [topic, setTopic]           = useState(initialTopic);
  const [loading, setLoading]       = useState(false);
  const [practice, setPractice]     = useState<any[]>([]);
  const [generatedLesson, setGeneratedLesson] = useState<any | null>(null);
  const [practiceAvailable, setPracticeAvailable] = useState(true);
  const [completed, setCompleted] = useState(!!initialTopic.completed);
  const [revealed, setRevealed]     = useState<Record<number, boolean>>({});
  const [note, setNote]             = useState<string | undefined>(undefined);
  const [assets, setAssets]         = useState<any[]>([]);
  const [attributions, setAttributions] = useState<any[]>([]);
  const [token, setToken]           = useState<string | null>(null);
  const [infoDialog, setInfoDialog] = useState<{ title: string; message: string } | null>(null);

  const [assetError, setAssetError] = useState(false);
  const [assetsLoading, setAssetsLoading] = useState(false);
  const [assetAttempt, setAssetAttempt] = useState(0);
  const retryAssets = () => setAssetAttempt(n => n + 1);

  // Read the token AFTER the API request: its interceptor may refresh it.
  // Do not silently present a lesson as complete when its pictures failed.
  useEffect(() => {
    let alive = true;
    setAssets([]);
    setAttributions([]);
    setToken(null);
    setAssetError(false);
    setAssetsLoading(true);
    (async () => {
      try {
        const result = await loadLessonAssets(
          initialTopic.id, url => api.get(url), () => getSecureItem('access_token'),
        );
        if (alive) { setAssets(result.assets); setAttributions(result.attributions); setToken(result.token); }
      } catch {
        if (alive) setAssetError(true);
      } finally {
        if (alive) setAssetsLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [initialTopic.id, assetAttempt]);

  const loadLesson = async () => {
    if (topic.locked || loading) return;
    setLoading(true);
    setNote(undefined);
    try {
      const { data } = await api.post(`/learning/topics/${topic.id}/lesson`, undefined, { timeout: 90_000, _skipOfflineQueue: true } as any);
      if (!data?.lesson) {
        setPracticeAvailable(false);
        setNote(data?.note ?? 'This curriculum lesson is temporarily unavailable pending source review.');
        return;
      }
      setPracticeAvailable(data.practice_available !== false);
      setGeneratedLesson(data.lesson);
      setPractice(data.lesson.practice_questions ?? []);
      setRevealed({});
      setNote(data.note);
    } catch (e: any) {
      const msg = e?.response?.data?.error;
      setInfoDialog({
        title: 'Could not generate this lesson',
        message: msg ?? "You're offline — generating this curriculum lesson needs a connection. Try again once you're back online.",
      });
    } finally {
      setLoading(false);
    }
  };

  const markComplete = async () => {
    if (completed || !generatedLesson) return;
    setLoading(true);
    try {
      await api.post(`/learning/topics/${topic.id}/progress`, undefined, { _skipOfflineQueue: true } as any);
      setCompleted(true);
      setTopic((current: any) => ({ ...current, completed: true }));
      setNote('Your lesson has been marked as complete.');
    } catch (e: any) {
      setInfoDialog({
        title: 'Could not update your progress',
        message: e?.response?.data?.error ?? 'Your lesson is available, but progress could not be saved. Please retry.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!topic.locked) void loadLesson();
  }, [topic.id, topic.locked]);

  const takeAssessment = () => {
    // TakeAssessment lives in the Assessments tab's own stack, not the
    // Learning stack this screen is in — explicit nested navigation here
    // rather than a bare navigate('TakeAssessment', ...), which isn't
    // reliably guaranteed to resolve across sibling tab stacks.
    navigation.navigate('AssessmentsTab', {
      screen: 'TakeAssessment',
      params: {
        assessmentId: topic.generated_assessment_id,
        title: `${topic.title} — Topic Assessment`,
      },
    });
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: Colors.background }} contentContainerStyle={{ padding: Spacing.md }}>
      <Card>
        <SectionHeader title={topic.title} />
        {topic.description ? <Text style={styles.desc}>{topic.description}</Text> : null}

        {generatedLesson ? (
          <View style={{ marginTop: Spacing.sm }}>
            <Text style={styles.summaryLabel}>AI-generated curriculum lesson</Text>
            <Text style={styles.summaryText}>{generatedLesson.introduction}</Text>
            {generatedLesson.sections.map((section: any, index: number) => (
              <View key={index} style={{ marginTop: Spacing.md }}>
                <Text style={styles.summaryLabel}>{section.heading}</Text>
                <Text style={styles.summaryText}>{section.content}</Text>
              </View>
            ))}
            <Text style={[styles.summaryLabel, { marginTop: Spacing.md }]}>Lesson recap</Text>
            <Text style={styles.summaryText}>{generatedLesson.summary}</Text>
          </View>
        ) : topic.summary ? (
          <View style={{ marginTop: Spacing.sm }}>
            <Text style={styles.summaryLabel}>Previously generated study notes</Text>
            <Text style={styles.summaryText}>{topic.summary}</Text>
          </View>
        ) : null}
        {assetsLoading ? <Text style={styles.assetCaption}>Loading lesson pictures…</Text> : null}
        {assetError ? <View style={styles.assetWrap}>
          <Text style={styles.assetFailed}>Lesson pictures could not be checked. This lesson may be missing illustrations.</Text>
          <Btn label="Retry pictures" onPress={retryAssets} />
        </View> : null}
        {token && assets.length > 0 ? (
          <View style={{ marginTop: Spacing.md }}>
            {assets.map((a: any) => <LessonImage key={`${initialTopic.id}:${a.id}:${assetAttempt}`} asset={a} token={token} onRetry={retryAssets} />)}
          </View>
        ) : null}
        {attributions.map((a: any) => { const l = attributionLines(a); return (
          <View key={a.supplement_id} style={styles.attrBox} accessible accessibilityRole="summary">
            <Text style={styles.attrHeading}>{l.heading}</Text>
            <Text style={styles.attrText}>{l.notice}</Text>
            {l.credits.map(c => <Text key={c.key} style={styles.attrText} accessibilityLabel={c.accessibilityLabel}>{c.text}</Text>)}
          </View>); })}
        <Btn
          label={loading ? 'Generating lesson…' : generatedLesson ? 'Reload AI Lesson' : 'Generate AI Lesson'}
          onPress={loadLesson}
          loading={loading}
          style={{ marginTop: Spacing.sm }}
        />
        {generatedLesson ? (
          <Btn
            label={completed ? 'Topic completed' : loading ? 'Saving progress…' : 'Mark topic complete'}
            onPress={markComplete}
            loading={loading}
            disabled={completed || loading}
            variant={completed ? 'outline' : 'primary'}
            style={{ marginTop: Spacing.sm }}
          />
        ) : null}
        {completed && practiceAvailable ? (
          <Btn
            label="Adaptive AI Practice"
            onPress={() => navigation.navigate('AssessmentsTab', { screen: 'ClassPractice', params: { topic: { id: topic.id, title: topic.title, subject_id: topic.subject_id, subject_name: topic.subject_name, class_name: topic.class_name } } })}
            style={{ marginTop: Spacing.sm }}
          />
        ) : completed ? (
          <Text style={styles.assetCaption}>This lesson is available to study, but its saved lesson context is not available for adaptive practice yet. Please contact your school administrator.</Text>
        ) : null}

        {note && (
          <View style={styles.noteBox}>
            {note.toLowerCase().includes("source for this topic is brief")
              ? <Ionicons name="information-circle-outline" size={16} color={Colors.textSub} />
              : <Ionicons name="checkmark-circle-outline" size={16} color={Colors.success} />}
            <Text style={styles.noteText}>{note}</Text>
          </View>
        )}
      </Card>

      {topic.generated_assessment_id && (
        <Btn
          label="Take Topic Assessment"
          onPress={takeAssessment}
          style={{ marginTop: Spacing.md }}
        />
      )}

      {practice.length > 0 && (
        <Card style={{ marginTop: Spacing.md }}>
          <SectionHeader title="Practice Questions" />
          <Text style={styles.practiceHint}>Just for your own revision — these aren't graded.</Text>
          {practice.map((q: any, i: number) => (
            <View key={i} style={styles.practiceQ}>
              <Text style={styles.stem}>{i + 1}. {q.stem}</Text>
              {(q.options ?? []).map((o: any) => (
                <Text
                  key={o.key}
                  style={[
                    styles.option,
                    revealed[i] && (q.correct_keys ?? []).includes(o.key) && styles.correctOption,
                  ]}
                >
                  {o.key}. {o.text}
                </Text>
              ))}
              <TouchableOpacity onPress={() => setRevealed((r) => ({ ...r, [i]: !r[i] }))}>
                <Text style={styles.revealTxt}>{revealed[i] ? 'Hide answer' : 'Reveal answer'}</Text>
              </TouchableOpacity>
              {revealed[i] && (
                <View style={styles.explanationBox}>
                  <Text style={styles.explanationTitle}>Answer explanation</Text>
                  <Text style={styles.explanationText}>{(q.correct_keys ?? []).join(', ') || 'Review the explanation below.'}: {q.explanation ?? 'An explanation is not available for this question.'}</Text>
                </View>
              )}
            </View>
          ))}
        </Card>
      )}

      <View style={{ height: Spacing.xl }} />
      <ConfirmDialog visible={!!infoDialog} title={infoDialog?.title ?? ''} message={infoDialog?.message ?? ''} hideCancel onConfirm={() => setInfoDialog(null)} onCancel={() => setInfoDialog(null)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  desc: { fontSize: Fonts.sizes.sm, color: Colors.textSub, marginTop: 4 },
  summaryLabel: { fontSize: Fonts.sizes.sm, fontWeight: '700', color: Colors.primary, marginBottom: 4 },
  fallbackBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, backgroundColor: Colors.textSub + '15', padding: Spacing.sm, borderRadius: Radius.sm, marginBottom: Spacing.sm },
  fallbackText: { fontSize: Fonts.sizes.xs, color: Colors.textSub, flex: 1, lineHeight: 16 },
  summaryText: { fontSize: Fonts.sizes.sm, color: Colors.text, lineHeight: 20 },
  assetWrap: { marginBottom: Spacing.md },
  assetCaption: { fontSize: Fonts.sizes.xs, color: Colors.textSub, textAlign: 'center', marginTop: 4 },
  attrBox: { marginTop: Spacing.md, padding: Spacing.sm, borderRadius: Radius.sm, borderWidth: 1, borderColor: Colors.textSub + '55' },
  attrHeading: { fontSize: Fonts.sizes.xs, fontWeight: '700', color: Colors.text, marginBottom: 4 },
  attrText: { fontSize: Fonts.sizes.xs, color: Colors.textSub, marginBottom: 6 },
  assetFailed: { fontSize: Fonts.sizes.xs, color: Colors.textSub, fontStyle: 'italic', marginBottom: Spacing.md },
  noteBox: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: Spacing.sm, backgroundColor: Colors.success + '15', padding: Spacing.sm, borderRadius: Radius.sm },
  noteText: { fontSize: Fonts.sizes.xs, color: Colors.text, flex: 1 },
  practiceHint: { fontSize: Fonts.sizes.xs, color: Colors.textSub, fontStyle: 'italic', marginBottom: Spacing.sm },
  practiceQ: { marginBottom: Spacing.md, paddingBottom: Spacing.sm, borderBottomWidth: 1, borderBottomColor: Colors.border },
  stem: { fontSize: Fonts.sizes.sm, fontWeight: '700', color: Colors.text, marginBottom: 4 },
  option: { fontSize: Fonts.sizes.sm, color: Colors.text, paddingVertical: 2 },
  correctOption: { color: Colors.success, fontWeight: '700' },
  revealTxt: { fontSize: Fonts.sizes.xs, color: Colors.primary, fontWeight: '700', marginTop: 4 },
  explanationBox: { backgroundColor: Colors.primary + '10', borderRadius: Radius.sm, padding: Spacing.sm, marginTop: Spacing.sm },
  explanationTitle: { fontSize: Fonts.sizes.xs, color: Colors.primary, fontWeight: '700', marginBottom: 4 },
  explanationText: { fontSize: Fonts.sizes.sm, color: Colors.text, lineHeight: 20 },
});
