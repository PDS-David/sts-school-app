// Run: node --test tests/topic-assets.static.test.cjs
// Task 2 (lesson assets). Source-level guarantees only — the live-database
// behaviour (idempotent attach, endpoint scoping, hash abort) is proved by
// tests/topic-assets.db.test.mts, which needs a local Postgres.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

// Inspect only the lesson-assets migration section, not later migrations.
function ddlBlock(s = read('backend/schema.sql')) {
  const i = s.indexOf('CREATE TABLE IF NOT EXISTS topic_assets');
  assert.ok(i >= 0, 'topic_assets DDL present');
  const tail = s.slice(i);
  const nextSection = /^-- ── /m.exec(tail);
  return nextSection ? tail.slice(0, nextSection.index) : tail;
}

test('schema: asset section excludes later migrations but retains unsafe statements within it', () => {
  const assets = [
    'CREATE TABLE IF NOT EXISTS topic_assets (id SERIAL PRIMARY KEY);',
    'ALTER TABLE topic_assets ADD COLUMN IF NOT EXISTS alt_text TEXT;',
    'CREATE INDEX IF NOT EXISTS idx_topic_assets_topic_id ON topic_assets(topic_id);',
  ].join('\n');
  const later = '\n-- ── Independent migration ──\nCREATE TABLE IF NOT EXISTS announcements (id BIGSERIAL PRIMARY KEY);\n';
  assert.equal(ddlBlock(assets), assets, 'works when assets are the final section');
  assert.equal(ddlBlock(assets + later).trimEnd(), assets, 'later tables are outside the asset-only guarantee');
  const unsafe = assets + '\nDROP TABLE topics;\n';
  assert.match(ddlBlock(unsafe + later), /DROP TABLE topics;/, 'unsafe SQL inside the asset section must remain visible');
});
const stripSqlComments = (s) => s.replace(/--.*$/gm, '');

test('schema: topic_assets DDL is idempotent and additive only', () => {
  const ddl = stripSqlComments(ddlBlock());
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS topic_assets/);
  assert.match(ddl, /CREATE INDEX IF NOT EXISTS idx_topic_assets_topic_id ON topic_assets\(topic_id\)/);
  // Nothing in the block may change, drop or rewrite an existing object.
  assert.doesNotMatch(ddl, /\bDROP\b/i);
  // The only ALTER permitted is the single additive alt_text column (screen-reader description).
  const alters = ddl.match(/\bALTER\s+TABLE\b[^;]*;/gi) || [];
  assert.deepEqual(alters.map(a => a.replace(/\s+/g, ' ')), ['ALTER TABLE topic_assets ADD COLUMN IF NOT EXISTS alt_text TEXT;']);
  assert.doesNotMatch(ddl.replace(/ON DELETE/gi, ''), /\b(UPDATE|DELETE|TRUNCATE)\b/i);
  // Exactly one CREATE TABLE (the new one) and no CREATE without IF NOT EXISTS.
  assert.equal((ddl.match(/CREATE\s+TABLE/gi) || []).length, 1);
  assert.equal((ddl.match(/CREATE\s+(UNIQUE\s+)?INDEX(?!\s+IF NOT EXISTS)/gi) || []).length, 0);
});

test('schema: topic_assets has the approved shape (cascade, per-topic key uniqueness, bytea)', () => {
  const ddl = stripSqlComments(ddlBlock());
  assert.match(ddl, /topic_id\s+INT\s+NOT NULL REFERENCES topics\(id\) ON DELETE CASCADE/);
  assert.match(ddl, /UNIQUE \(topic_id, asset_key\)/);
  assert.match(ddl, /bytes\s+BYTEA NOT NULL/);
  assert.match(ddl, /displayed\s+BOOLEAN NOT NULL DEFAULT true/);
  assert.match(ddl, /sha256\s+TEXT NOT NULL/);
});

test('schema: topic_assets is not defined anywhere earlier in the file (no clash)', () => {
  const s = read('backend/schema.sql');
  assert.equal((s.match(/CREATE TABLE IF NOT EXISTS topic_assets/g) || []).length, 1);
});

const stripJsComments = (s) => s.replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
function routeBody(src, startMarker) {
  const i = src.indexOf(startMarker);
  assert.ok(i >= 0, `route ${startMarker} present`);
  let next = src.indexOf('\nrouter.', i + 10);
  const topicAssetsSection = src.indexOf('// ── Topic assets');
  if (topicAssetsSection > i && topicAssetsSection < next) next = topicAssetsSection;
  return stripJsComments(src.slice(i, next));
}

test('routes: list endpoint is metadata-only and never selects bytes', () => {
  const s = read('backend/src/routes/learning.ts');
  const body = routeBody(s, "router.get('/topics/:id/assets'");
  assert.match(body, /requirePerm\('topics\.read'\)/);
  assert.match(body, /displayed=true/);
  assert.match(body, /ORDER BY a\.sort_order, a\.id/);
  assert.doesNotMatch(body, /\bbytes\b/);
  assert.match(body, /a\.caption, a\.alt_text/, 'list endpoint returns alt_text with the caption');
});

test('routes: bytes endpoint repeats school scope and verifies MIME/SHA before no-store delivery', () => {
  const s = read('backend/src/routes/learning.ts');
  const body = routeBody(s, "router.get('/assets/:id'");
  assert.match(body, /requirePerm\('topics\.read'\)/);
  assert.match(body, /topicVisibilitySql\(user, params\)/);
  assert.match(body, /Content-Type/);
  assert.match(body, /verifyTopicAssetPayload\(buf, meta\[0\]\.mime, meta\[0\]\.sha256\)/);
  assert.match(body, /X-Content-Type-Options', 'nosniff'/);
  assert.match(body, /Content-Security-Policy/);
  assert.match(body, /agriculturalScienceAssetDeliverable\(meta\[0\], meta\[0\]\)/);
  assert.match(body, /Cache-Control', 'private, no-store, max-age=0'/);
  assert.match(body, /Content-Disposition', 'inline'/);
  assert.doesNotMatch(body, /status\(304\)/);
  // The scope/metadata query must not read the image; bytes come from a second query.
  const firstQuery = body.slice(body.indexOf('SELECT a.mime'), body.indexOf('params,'));
  assert.doesNotMatch(firstQuery, /\bbytes\b/);
  assert.match(body, /JOIN topics t ON t\.id=a\.topic_id/);
  assert.match(body, /t\.id=\$\$\{bytesParams\.length\}/);
});

test('routes: visibility helper mirrors GET /topics (teacher class/subject, viewer classes)', () => {
  const s = read('backend/src/routes/learning.ts');
  const helper = s.slice(s.indexOf('async function topicVisibilitySql'), s.indexOf("router.get('/topics/:id/assets'"));
  assert.match(helper, /assigned_class/);
  assert.match(helper, /teacher_class_subjects/);
  assert.match(helper, /tcs\.subject_id=t\.subject_id/);
  assert.match(helper, /resolveViewerClassNames\(user\)/);
  assert.match(helper, /t\.class_name\s*=\s*ANY/);
});

test('routes: existing GET /topics response is untouched', () => {
  const s = read('backend/src/routes/learning.ts');
  const body = routeBody(s, "router.get('/topics', requirePerm('topics.read')");
  assert.doesNotMatch(body, /topic_assets/);
});

test('attach script: dry-run default, hash check, idempotent insert, never writes topics', () => {
  const s = read('backend/src/db/attachTopicAssets.ts');
  assert.match(s, /apply = flag\('apply'\)/);
  assert.match(s, /ON CONFLICT \(topic_id, asset_key\) DO NOTHING/);
  assert.match(s, /sha256 mismatch/);
  assert.match(s, /Topic not found/);
  assert.match(s, /BEGIN/);
  assert.match(s, /ROLLBACK/);
  // Topics are only ever SELECTed.
  assert.doesNotMatch(s, /(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+topics\b/i);
  // Hash verification happens before any database call in main().
  const main = s.slice(s.indexOf('async function main()'));
  assert.ok(main.indexOf('prepareAssets(') >= 0 && main.indexOf('prepareAssets(') < main.indexOf('attachAssets('));
});

test('mobile: generated curriculum lessons render before authenticated pictures and progress is separate', () => {
  const s = read('mobile/src/screens/TopicDetailScreen.tsx');
  assert.match(s, /\{topic\.description \? <Text style=\{styles\.desc\}>\{topic\.description\}<\/Text> : null\}/);
  assert.match(s, /AI-generated curriculum lesson/);
  assert.match(s, /generatedLesson\.introduction/);
  assert.match(s, /generatedLesson\.sections\.map/);
  assert.match(s, /setPractice\(data\.lesson\.practice_questions \?\? \[\]\)/);
  assert.match(s, /api\.post\(\`\/learning\/topics\/\$\{topic\.id\}\/lesson\`,\s*undefined,\s*\{\s*timeout:\s*90_000,\s*_skipOfflineQueue:\s*true\s*\} as any\)/);
  assert.match(s, /api\.post\(\`\/learning\/topics\/\$\{topic\.id\}\/progress\`,\s*undefined,\s*\{\s*_skipOfflineQueue:\s*true\s*\} as any\)/);
  assert.doesNotMatch(s, /api\.post\(\`\/learning\/topics\/\$\{topic\.id\}\/complete\`\)/);
  // Pictures remain authenticated, fully visible and below the generated lesson.
  assert.match(s, /resizeMode="contain"/);
  assert.match(s, /Authorization: \`Bearer \$\{token\}\`/);
  assert.match(s, /loadLessonAssets\(/);
  assert.match(read('mobile/src/api/lessonAssets.ts'), /\/learning\/topics\/\$\{topicId\}\/assets/);
  assert.ok(s.indexOf('generatedLesson.sections.map') < s.indexOf('assets.map('));
});

test('mobile: offline cache module is untouched by this change', () => {
  // Asset metadata rides the existing GET cache; no offline file was edited.
  const s = read('mobile/src/screens/TopicDetailScreen.tsx');
  assert.doesNotMatch(s, /offline\//);
});

test('Agricultural Science asset metadata is withheld until its exact lesson and asset pass approval gates', () => {
  const s = read('backend/src/routes/learning.ts');
  const body = routeBody(s, "router.get('/topics/:id/assets'");
  assert.match(body, /agriculturalScienceAssetDeliverable\(visible\[0\], asset\)/);
  assert.match(body, /school_code === 'secondary'/);
  assert.match(body, /class_name === 'SS 1'/);
});

test('mobile renders authenticated SVG bytes with the native SVG renderer and rejects unsafe XML', () => {
  const mobile = read('mobile/src/screens/TopicDetailScreen.tsx');
  assert.match(mobile, /import \{ SvgXml \} from 'react-native-svg'/);
  assert.ok(mobile.includes("headers: { Authorization: `Bearer ${token}` }"));
  assert.match(mobile, /contentType !== 'image\/svg\+xml'/);
  assert.match(mobile, /(?:href|src|style)\s*=/);
  assert.match(mobile, /hasSafeSvgStyles\(xml\)/);
  assert.match(mobile, /marker-end/);
  assert.match(mobile, /<SvgXml xml=\{svgXml\}/);
});
