import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { pool } from '../dist/db/pool.js';

const identity = await pool.query(
  "SELECT current_database() AS name, to_regclass('public.app_bootstrap') IS NOT NULL AS bootstrapped",
);
assert.equal(identity.rows[0].name, 'sts_school_staging_db');
assert.equal(identity.rows[0].bootstrapped, true);

const adminPassword = process.env.STAGING_ADMIN_PASSWORD;
assert.ok(adminPassword && adminPassword.length >= 12);
const primaryAdmin = await pool.query(
  'SELECT id,role,school_code,is_active FROM users WHERE username=$1',
  ['staging_qa_primary_admin'],
);
if (primaryAdmin.rows.length === 0) {
  const passwordHash = await bcrypt.hash(adminPassword, 10);
  await pool.query(
    "INSERT INTO users(username,password_hash,role,school_code,full_name,must_change_pw,is_active) VALUES($1,$2,'admin','primary','STS Staging Primary QA Administrator',FALSE,TRUE)",
    ['staging_qa_primary_admin', passwordHash],
  );
} else {
  assert.equal(primaryAdmin.rows[0].role, 'admin');
  assert.equal(primaryAdmin.rows[0].school_code, 'primary');
  assert.equal(primaryAdmin.rows[0].is_active, true);
}

const classes = [
  ...['Primary 1','Primary 2','Primary 3','Primary 4','Primary 5','Primary 6'].map(className => ({ className, schoolCode: 'primary' })),
  ...['JSS 1','JSS 2','JSS 3'].map(className => ({ className, schoolCode: 'secondary' })),
];

for (const item of classes) {
  const subject = await pool.query(
    "INSERT INTO subjects(school_code,name) VALUES($1,'STS QA Learning Fixture') ON CONFLICT(school_code,name) DO UPDATE SET name=EXCLUDED.name RETURNING id",
    [item.schoolCode],
  );
  const term = await pool.query(
    "SELECT id FROM terms WHERE school_code=$1 AND name='1st Term' AND academic_year='2026/2027' LIMIT 1",
    [item.schoolCode],
  );
  assert.ok(term.rows[0]?.id);
  const title = `STS QA-only learning fixture for ${item.className}`;
  let topic = await pool.query(
    'SELECT id FROM topics WHERE school_code=$1 AND subject_id=$2 AND class_name=$3 AND title=$4 LIMIT 1',
    [item.schoolCode, subject.rows[0].id, item.className, title],
  );
  if (!topic.rows[0]) {
    topic = await pool.query(
      "INSERT INTO topics(school_code,subject_id,class_name,term_id,title,description,summary,term_label,source_reference,curriculum_source) VALUES($1,$2,$3,$4,$5,$6,$7,'1st Term',$7,'LEGACY') RETURNING id",
      [
        item.schoolCode, subject.rows[0].id, item.className, term.rows[0].id, title,
        'Staging-only synthetic QA fixture. Not NERDC curriculum and never valid as real student content.',
        'Synthetic fixture for testing student lesson delivery, practice generation and progress persistence.',
      ],
    );
  }
  console.log(JSON.stringify({ fixture: item.className, school: item.schoolCode, topicId: topic.rows[0].id }));
}
await pool.end();
