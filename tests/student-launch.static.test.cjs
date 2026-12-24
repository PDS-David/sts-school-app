// Run: node --test tests/student-launch.static.test.cjs
// Source-level regression checks only; not a substitute for API/device tests.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
test('results screen hooks are all declared before conditional loading/error returns', () => {
  const s = read('mobile/src/screens/MyResultsScreen.tsx');
  const hook = s.indexOf('const [pdfBusy, setPdfBusy] = useState');
  assert.ok(hook >= 0 && hook < s.indexOf('if (loading) return') && hook < s.indexOf('if (error)'));
});
test('PIN and sequence enforcement use the persisted policy while preserving free-launch defaults', () => {
  const learning = read('backend/src/routes/learning.ts');
  const policy = read('backend/src/utils/learningAccessPolicy.ts');
  assert.match(learning, /policy\?\.termPinEnforced/);
  assert.match(learning, /policy\?\.curriculumSequenceEnforced/);
  assert.match(learning, /termPinAllowsTopic\(group\[0\]\.term_label, redeemedTermLabels, pinEnforced, currentTermLabel/);
  assert.match(learning, /termPinAllowsTopic\(topic\.term_label, redeemedTerms, pinEnforced, currentTermLabel/);
  assert.match(policy, /stored\?\.free_launch_mode \?\? true/);
  assert.match(policy, /termPinEnforced: !freeLaunchMode && requestedTermPin/);
  assert.match(policy, /curriculumSequenceEnforced: !freeLaunchMode && requestedSequence/);
});

test('free launch defers the student expiry gate (not approval) and retains identity safeguards', () => {
  const auth = read('backend/src/middleware/auth.ts');
  assert.match(auth, /readLearningAccessPolicy\(\)/);
  assert.match(auth, /accessPolicy\.freeLaunchMode && dbUser\.role === 'student'\) && dbUser\.access_expires_at/);
  // Pending-approval gate (DEF-004): free-launch mode no longer waives approval for any role, so
  // `effectivelyPending` is exactly the stored flag, and only the explicit allowlist is reachable.
  assert.match(auth, /const effectivelyPending = !!dbUser\.pending_admin_review;/);
  assert.match(auth, /if \(effectivelyPending && !PENDING_ALLOWED\.has\(key\)\) \{\s*return res\.status\(403\)\.json\(\{ error: PENDING_APPROVAL_MESSAGE, code: 'PENDING_APPROVAL' \}\);/);
  assert.match(auth, /const PENDING_ALLOWED = new Set\(\['GET \/auth\/me', 'POST \/auth\/logout'\]\);/);
  assert.match(auth, /if \(dbUser\.student_deleted\)/);
  assert.match(auth, /if \(!dbUser \|\| !dbUser\.is_active\)/);
});
test('AI curriculum lesson generation and progress completion are separate actions', () => {
  const s = read('mobile/src/screens/TopicDetailScreen.tsx');
  assert.match(s, /Generate AI Lesson/);
  assert.match(s, /onPress=\{loadLesson\}/);
  assert.match(s, /Mark topic complete/);
  assert.match(s, /onPress=\{markComplete\}/);
});
test('submitted assessments cannot overwrite existing grades', () => {
  const s = read('backend/src/routes/learning.ts');
  assert.match(s, /ON CONFLICT\(assessment_id,student_id\) DO NOTHING/);
  assert.match(s, /status\(409\)/);
});
test('invalid assessment answer bodies are rejected', () => {
  const s = read('backend/src/routes/learning.ts');
  assert.match(s, /Array\.isArray\(answers\)/);
  assert.match(s, /status\(400\)/);
});
test('unknown question types are rejected before marking', () => {
  const s = read('backend/src/routes/learning.ts');
  assert.match(s, /\['mcq', 'essay'\]\.includes\(q\.type\)/);
  assert.match(s, /status\(422\)/);
});

test('SS1 French dialogue topic routes through its lesson into the listening activity', () => {
  const topics = read('mobile/src/screens/SubjectTopicsScreen.tsx');
  const detail = read('mobile/src/screens/TopicDetailScreen.tsx');
  assert.match(topics, /openListening: String\(subjectName\)\.toLowerCase\(\)\.includes\('french'\)/);
  assert.match(topics, /\/dialo\(\?:gue\|que\)\/i\.test/);
  assert.match(detail, /if \(openListening && !routedToListening\.current\)/);
  assert.match(detail, /navigation\.navigate\('FrenchListening'/);
});
test('SS1 French approved replacement lessons are delivered through the student lesson route', () => {
  const route = read('backend/src/routes/learning.ts');
  const adapter = read('backend/src/utils/ss1FrenchDeliveryCorrection.ts');
  assert.match(route, /resolveSs1FrenchDelivery\(topic\)/);
  assert.match(route, /retireStaleSs1FrenchCache\(query, topic\.id, frenchDelivery\)/);
  assert.match(adapter, /package_status !== 'IMPLEMENTED'/);
  assert.match(adapter, /content_approval !== 'APPROVED'/);
  assert.match(adapter, /sourceHash !== replacement\.sourceHash/);
  assert.match(adapter, /PRACTICE QUESTIONS AND MARKING GUIDE/);
});

test('French listening activity speaks the lesson dialogue and provides transcript and comprehension', () => {
  const screen = read('mobile/src/screens/FrenchListeningScreen.tsx');
  const pkg = read('mobile/package.json');
  assert.match(screen, /Speech\.speak\(/);
  assert.match(screen, /language: 'fr-FR'/);
  assert.match(screen, /Speech\.getAvailableVoicesAsync\(\)/);
  assert.match(screen, /Speech\.stop\(\)/);
  const content = read('mobile/src/data/frenchListening.ts');
  assert.match(screen, /FRENCH_DIALOGUE as DIALOGUE/);
  assert.match(screen, /FRENCH_LISTENING_QUESTIONS as QUESTIONS/);
  assert.match(screen, /gradeFrenchListeningAnswers\(selectedAnswers\)/);
  assert.match(content, /export const FRENCH_DIALOGUE/);
  assert.match(content, /export const FRENCH_LISTENING_QUESTIONS/);
  assert.match(screen, /Dialogue transcript/);
  assert.match(screen, /Compréhension orale/);
  assert.match(pkg, /"expo-speech": "~56\.0\.3"/);
});

test('French listening screen plays the two committed offline dialogue recordings', () => {
  const screen = read('mobile/src/screens/FrenchListeningScreen.tsx');
  const pkg = read('mobile/package.json');
  assert.match(screen, /from 'expo-audio'/);
  assert.match(screen, /useAudioPlayer\(STANDARD_AUDIO\)/);
  assert.match(screen, /useAudioPlayer\(SLOW_AUDIO\)/);
  assert.match(screen, /SS1_French_Dialogue_standard\.mp3/);
  assert.match(screen, /SS1_French_Dialogue_slow\.mp3/);
  assert.match(pkg, /"expo-audio": "~56\.0\.13"/);
  for (const asset of [
    'mobile/assets/french/SS1_French_Dialogue_standard.mp3',
    'mobile/assets/french/SS1_French_Dialogue_slow.mp3',
  ]) {
    assert.ok(fs.statSync(path.join(root, asset)).size > 10000, asset + ' must be a real audio asset');
  }
});

test('DEF-004: free-launch mode never waives pending approval for any role', () => {
  const auth = read('backend/src/routes/auth.ts');
  const mw = read('backend/src/middleware/auth.ts');
  for (const [name, src] of [['routes/auth.ts', auth], ['middleware/auth.ts', mw]]) {
    assert.doesNotMatch(src, /pending[^\n]{0,80}freeLaunchMode/i, name);
    assert.doesNotMatch(src, /freeLaunchMode[^\n]{0,80}pending_admin_review/, name);
  }
  assert.match(auth, /approval_required: true/);
  assert.doesNotMatch(auth, /readLearningAccessPolicy/, 'routes/auth.ts has no remaining free-launch dependency');
});


test('student registration exposes a tappable Android learning-class selector and persists the chosen class', () => {
  const screen = read('mobile/src/screens/SelfRegisterScreen.tsx');
  const auth = read('backend/src/routes/auth.ts');
  assert.match(screen, /accessibilityLabel="Choose your learning class"/);
  assert.match(screen, /onPress=\{\(\) => setClassPickerOpen\(open => !open\)\}/);
  assert.match(screen, /classes\.map\(name =>/);
  assert.match(screen, /setClassName\(name\)/);
  assert.match(screen, /class_name: className/);
  assert.match(screen, /Retry loading classes/);
  assert.match(auth, /router\.get\('\/self-claim\/classes'/);
  assert.match(auth, /SELECT name FROM classes WHERE school_code=\$1 ORDER BY id/);
});
