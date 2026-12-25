import { Buffer } from 'node:buffer';

export type Primary1PlannedLegacyTopic = {
  subjectName: string;
  termLabel: string;
  sourceFile: string;
  sourceSha256: string;
  sequence: number;
  weekLabel: string;
  title: string;
  sourceReference: string;
};

export type Primary1ExistingLegacyTopic = {
  id: number;
  subjectName: string;
  termLabel: string;
  sourceFile: string;
  orderIndex: number;
  title: string;
  sourceReference: string;
  hasSummary: boolean;
  generatedAssessmentId: string | null;
  completionCount: number;
  lessonCacheCount: number;
};

export type Primary1LegacyTopicUpdate = {
  id: number;
  subjectName: string;
  termLabel: string;
  sourceFile: string;
  previousOrderIndex: number;
  temporaryOrderIndex: number;
  orderIndex: number;
  preservedTitle: string;
  sourceReference: string;
  matchedWeekLabel: string;
};

export type Primary1LegacyTopicInsert = {
  subjectName: string;
  termLabel: string;
  sourceFile: string;
  sourceSha256: string;
  orderIndex: number;
  weekLabel: string;
  title: string;
  sourceReference: string;
};

export type Primary1LegacyReconciliationPlan = {
  updates: Primary1LegacyTopicUpdate[];
  inserts: Primary1LegacyTopicInsert[];
  existingCount: number;
  plannedCount: number;
  resultingCount: number;
};

const SOURCE_RULES = [
  { file: 'PRY 1 ENGLISH IST TERM(1).doc', subject: 'English Language', term: '1st Term', sha256: '59761b3ee5c29a3cb3c0331873117ee0b889e4f3df26375ecb6680e658ddb0a7', planned: 10, existing: 2 },
  { file: 'PRY 1 BASIC SCI IST TERM.doc', subject: 'Basic Science', term: '1st Term', sha256: '71b8be03cc31d2af62acb9511a95e26ea9cc7a7a72dc35feb83d566be7a19219', planned: 9, existing: 2 },
  { file: 'PRY 1 CCA IST TERM.doc', subject: 'Cultural & Creative Arts', term: '1st Term', sha256: 'a10e6c04693f1a7a9db26634a7c6ebebb22ffc839d006bde4757574b40ddd338', planned: 5, existing: 1 },
  { file: 'PRY 1 Civic 3rd term.doc', subject: 'Civic Education', term: '3rd Term', sha256: 'a88d1973976b206379b0c147e53361993bac360ed6b0af56dd8fd7abd9a455d3', planned: 10, existing: 8 },
  { file: 'PRY 1 Basci tech. third term.doc', subject: 'Basic Technology', term: '3rd Term', sha256: '7fd9e6b5fa0b85ceb3b8cc2df2bf8e7eff4b7d4beea86132c22d09cce318a351', planned: 8, existing: 7 },
] as const;

const key = (subject: string, term: string, file: string) => [subject, term, file].join('|');
const normalize = (value: string) => value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('en');

function weekIdentity(value: string): string | null {
  const match = /^\s*week\s*[:.]?\s*(\d+(?:\s*(?:&|and|,|-|\/)\s*\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)(?=\b|\s|$)/i.exec(value);
  if (!match) return null;
  const words: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10' };
  return match[1].toLowerCase()
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/g, word => words[word])
    .replace(/\band\b/g, '&')
    .replace(/\s+/g, '');
}

function sourceWeekIdentity(sourceReference: string): string | null {
  const firstLine = sourceReference.split(/\r?\n/, 1)[0] ?? '';
  return weekIdentity(firstLine);
}

function plannedWeekIdentity(topic: Primary1PlannedLegacyTopic): string | null {
  return weekIdentity(topic.weekLabel);
}

function findPlannedMatch(existing: Primary1ExistingLegacyTopic, planned: Primary1PlannedLegacyTopic[]): Primary1PlannedLegacyTopic | null {
  const file = existing.sourceFile;
  if (file === 'PRY 1 ENGLISH IST TERM(1).doc') {
    const title = normalize(existing.title);
    const target = title === 'phonemic awareness 2' ? 'Phonemic awareness 2'
      : title === 'phonics 4' ? 'Phonics 4' : null;
    return target ? planned.find(topic => normalize(topic.title) === normalize(target)) ?? null : null;
  }
  if (file === 'PRY 1 CCA IST TERM.doc') {
    return normalize(existing.title) === 'functional arts'
      ? planned.find(topic => plannedWeekIdentity(topic) === '2/3') ?? null
      : null;
  }
  const week = sourceWeekIdentity(existing.sourceReference);
  if (!week) return null;
  if (file === 'PRY 1 BASIC SCI IST TERM.doc') {
    return ['3', '8'].includes(week) ? planned.find(topic => plannedWeekIdentity(topic) === week) ?? null : null;
  }
  if (file === 'PRY 1 Civic 3rd term.doc') {
    return ['3', '4', '5', '6', '7', '8', '9', '10'].includes(week)
      ? planned.find(topic => plannedWeekIdentity(topic) === week) ?? null
      : null;
  }
  if (file === 'PRY 1 Basci tech. third term.doc') {
    return ['1', '2', '3', '5', '6', '8', '9'].includes(week)
      ? planned.find(topic => plannedWeekIdentity(topic) === week) ?? null
      : null;
  }
  return null;
}

/**
 * Build a no-write reconciliation plan for the five Primary 1 legacy source
 * files whose parsed source blocks exceed the live learner-addressable rows.
 *
 * Existing titles and topic IDs are preserved. Existing rows are updated only
 * to point at their exact source block and correct sequence position; new
 * source blocks become new topic rows. The caller must apply all temporary
 * order positions before final positions to avoid the unique ingestion index.
 */
export function planPrimary1LegacyTopicReconciliation(
  existingRows: Primary1ExistingLegacyTopic[],
  plannedRows: Primary1PlannedLegacyTopic[],
): Primary1LegacyReconciliationPlan {
  const updates: Primary1LegacyTopicUpdate[] = [];
  const inserts: Primary1LegacyTopicInsert[] = [];
  const matchedPlanned = new Set<Primary1PlannedLegacyTopic>();
  const matchedExisting = new Set<number>();

  for (const rule of SOURCE_RULES) {
    const bucketKey = key(rule.subject, rule.term, rule.file);
    const planned = plannedRows
      .filter(row => key(row.subjectName, row.termLabel, row.sourceFile) === bucketKey)
      .sort((a, b) => a.sequence - b.sequence);
    const existing = existingRows
      .filter(row => key(row.subjectName, row.termLabel, row.sourceFile) === bucketKey)
      .sort((a, b) => a.orderIndex - b.orderIndex);

    if (planned.length !== rule.planned) {
      throw new Error(`Expected ${rule.planned} parsed source blocks for ${rule.file}; received ${planned.length}.`);
    }
    if (existing.length !== rule.existing) {
      throw new Error(`Expected ${rule.existing} existing learner topic rows for ${rule.file}; received ${existing.length}.`);
    }
    if (planned.some(row => row.sourceSha256 !== rule.sha256)) {
      throw new Error(`Source fingerprint mismatch for ${rule.file}; reconciliation is blocked.`);
    }
    if (planned.some(row => !row.title.trim() || row.sourceReference.trim().length < 100)) {
      throw new Error(`An empty or insubstantial source block was parsed from ${rule.file}; reconciliation is blocked.`);
    }
    const sequences = planned.map(row => row.sequence);
    if (new Set(sequences).size !== sequences.length || sequences.some((value, index) => value !== index + 1)) {
      throw new Error(`Source sequence for ${rule.file} must be unique and contiguous from 1.`);
    }

    for (const row of existing) {
      if (row.hasSummary || row.generatedAssessmentId || row.completionCount > 0 || row.lessonCacheCount > 0) {
        throw new Error(`Existing topic ${row.id} has learner history or cached delivery; manual preservation review is required before changing its source.`);
      }
      const match = findPlannedMatch(row, planned);
      if (!match || matchedPlanned.has(match)) {
        throw new Error(`Cannot uniquely map existing topic ${row.id} (${row.subjectName} / ${row.title}) to one source block in ${rule.file}.`);
      }
      matchedPlanned.add(match);
      matchedExisting.add(row.id);
      updates.push({
        id: row.id,
        subjectName: row.subjectName,
        termLabel: row.termLabel,
        sourceFile: row.sourceFile,
        previousOrderIndex: row.orderIndex,
        temporaryOrderIndex: 100000 + row.id,
        orderIndex: match.sequence,
        preservedTitle: row.title,
        sourceReference: match.sourceReference,
        matchedWeekLabel: match.weekLabel,
      });
    }

    for (const row of planned) {
      if (!matchedPlanned.has(row)) {
        inserts.push({
          subjectName: row.subjectName,
          termLabel: row.termLabel,
          sourceFile: row.sourceFile,
          sourceSha256: row.sourceSha256,
          orderIndex: row.sequence,
          weekLabel: row.weekLabel,
          title: row.title,
          sourceReference: row.sourceReference,
        });
      }
    }
  }

  const expectedExisting = SOURCE_RULES.reduce((sum, rule) => sum + rule.existing, 0);
  const expectedPlanned = SOURCE_RULES.reduce((sum, rule) => sum + rule.planned, 0);
  if (matchedExisting.size !== expectedExisting || updates.length !== expectedExisting) {
    throw new Error(`Only ${updates.length} of ${expectedExisting} existing rows were safely matched.`);
  }
  if (matchedPlanned.size + inserts.length !== expectedPlanned) {
    throw new Error('The reconciliation plan does not account for every source block exactly once.');
  }
  if (inserts.length !== 22 || expectedPlanned - expectedExisting !== 22) {
    throw new Error(`Expected exactly 22 new learner-addressable topics; plan contains ${inserts.length}.`);
  }

  return {
    updates,
    inserts,
    existingCount: expectedExisting,
    plannedCount: expectedPlanned,
    resultingCount: expectedPlanned,
  };
}


export type Primary1DisposableReconciliationClient = {
  query(sql: string, parameters?: unknown[]): Promise<{ rows: Array<Record<string, unknown>>; rowCount: number | null }>;
};

/**
 * Apply a prepared plan only to a uniquely named disposable-test class.
 *
 * This is deliberately not used by the read-only CLI and refuses the real
 * "Primary 1" class name. Production migration/import remains a separate,
 * owner-approved operation.
 */
export async function applyPrimary1LegacyTopicReconciliationToDisposableDb(
  client: Primary1DisposableReconciliationClient,
  plan: Primary1LegacyReconciliationPlan,
  options: {
    authorization: 'DISPOSABLE_TEST_DB_ONLY';
    schoolCode: string;
    className: string;
  },
): Promise<{ updatedIds: number[]; insertedIds: number[] }> {
  if (process.env.NODE_ENV === 'production'
    || options.authorization !== 'DISPOSABLE_TEST_DB_ONLY'
    || options.schoolCode !== 'primary'
    || !/^Primary 1 Reconciliation Test [a-f0-9-]{20,}$/i.test(options.className)) {
    throw new Error('Topic reconciliation writes are restricted to a uniquely named disposable Primary 1 test class.');
  }
  if (plan.updates.length !== 20 || plan.inserts.length !== 22 || plan.resultingCount !== 42) {
    throw new Error('Refusing to apply a plan that does not contain the audited 20-update / 22-insert Primary 1 split.');
  }

  await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
  try {
    const ids = plan.updates.map(row => row.id);
    const { rows: unsafeRows } = await client.query(
      `SELECT t.id
       FROM topics t
       WHERE t.id = ANY($1::int[])
         AND t.school_code = $2
         AND t.class_name = $3
         AND (
           t.summary IS NOT NULL
           OR t.generated_assessment_id IS NOT NULL
           OR EXISTS (SELECT 1 FROM topic_completions c WHERE c.topic_id=t.id)
           OR EXISTS (SELECT 1 FROM curriculum_generated_lessons l WHERE l.topic_id=t.id)
         )`,
      [ids, options.schoolCode, options.className],
    );
    if (unsafeRows.length) {
      throw new Error('A disposable topic acquired learner history or cached delivery after planning; no changes were committed.');
    }

    const updatedIds: number[] = [];
    for (const row of plan.updates) {
      const moved = await client.query(
        `UPDATE topics t
         SET order_index=$1
         FROM subjects s
         WHERE t.id=$2
           AND t.subject_id=s.id
           AND s.name=$3
           AND t.school_code=$4
           AND t.class_name=$5
           AND t.term_label=$6
           AND t.source_file=$7
           AND t.order_index=$8
         RETURNING t.id`,
        [row.temporaryOrderIndex, row.id, row.subjectName, options.schoolCode, options.className, row.termLabel, row.sourceFile, row.previousOrderIndex],
      );
      if (moved.rows.length !== 1) {
        throw new Error(`Existing disposable topic ${row.id} changed since planning; no changes were committed.`);
      }
    }

    for (const row of plan.updates) {
      const updated = await client.query(
        `UPDATE topics t
         SET order_index=$1, source_reference=$2
         FROM subjects s
         WHERE t.id=$3
           AND t.subject_id=s.id
           AND s.name=$4
           AND t.school_code=$5
           AND t.class_name=$6
           AND t.term_label=$7
           AND t.source_file=$8
           AND t.order_index=$9
         RETURNING t.id`,
        [row.orderIndex, row.sourceReference, row.id, row.subjectName, options.schoolCode, options.className, row.termLabel, row.sourceFile, row.temporaryOrderIndex],
      );
      if (updated.rows.length !== 1) {
        throw new Error(`Unable to assign the verified source block to existing topic ${row.id}; no changes were committed.`);
      }
      updatedIds.push(row.id);
    }

    const insertedIds: number[] = [];
    for (const row of plan.inserts) {
      const inserted = await client.query(
        `INSERT INTO topics(
           school_code, subject_id, class_name, term_label, title,
           source_reference, order_index, source_file, created_by
         )
         SELECT $1, s.id, $2, $3, $4, $5, $6, $7, NULL
         FROM subjects s
         WHERE s.school_code=$1 AND s.name=$8
         ORDER BY s.id
         LIMIT 1
         RETURNING id`,
        [options.schoolCode, options.className, row.termLabel, row.title, row.sourceReference, row.orderIndex, row.sourceFile, row.subjectName],
      );
      if (inserted.rows.length !== 1) {
        throw new Error(`Unable to insert the verified source block ${row.sourceFile} / ${row.weekLabel}; no changes were committed.`);
      }
      insertedIds.push(Number(inserted.rows[0].id));
    }

    const buckets = new Map<string, { subjectName: string; termLabel: string; sourceFile: string; expected: number }>();
    for (const row of [...plan.updates, ...plan.inserts]) {
      const bucketKey = key(row.subjectName, row.termLabel, row.sourceFile);
      const current = buckets.get(bucketKey);
      if (current) current.expected += 1;
      else buckets.set(bucketKey, { subjectName: row.subjectName, termLabel: row.termLabel, sourceFile: row.sourceFile, expected: 1 });
    }
    for (const bucket of buckets.values()) {
      const { rows: countRows } = await client.query(
        `SELECT count(*)::int AS count
         FROM topics t
         JOIN subjects s ON s.id=t.subject_id
         WHERE t.school_code=$1
           AND t.class_name=$2
           AND s.name=$3
           AND t.term_label=$4
           AND t.source_file=$5`,
        [options.schoolCode, options.className, bucket.subjectName, bucket.termLabel, bucket.sourceFile],
      );
      if (Number(countRows[0]?.count) !== bucket.expected) {
        throw new Error(`Post-reconciliation topic count mismatch for ${bucket.subjectName}; no changes were committed.`);
      }
    }

    await client.query('COMMIT');
    return { updatedIds, insertedIds };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}


export type Primary1LegacyReconciliationSqlOptions = {
  schoolCode: 'primary';
  className: string;
  expectedClassRowsBefore: number;
  expectedClassRowsAfter: number;
};

/**
 * Render a reviewable SQL migration from a verified plan. This function never
 * connects to or writes to a database. The generated SQL has preflight guards,
 * transactional updates/inserts and postflight row-count assertions.
 */
export function renderPrimary1LegacyReconciliationSql(
  plan: Primary1LegacyReconciliationPlan,
  options: Primary1LegacyReconciliationSqlOptions,
): string {
  if (plan.updates.length !== 20 || plan.inserts.length !== 22 || plan.resultingCount !== 42) {
    throw new Error('Cannot render SQL unless the verified plan contains exactly 20 updates and 22 inserts.');
  }
  if (options.schoolCode !== 'primary') {
    throw new Error('Primary 1 legacy reconciliation SQL is restricted to the primary school code.');
  }
  if (options.className === 'Primary 1') {
    if (options.expectedClassRowsBefore !== 220 || options.expectedClassRowsAfter !== 242) {
      throw new Error('Production SQL must guard the verified 220-to-242 Primary 1 topic-row transition.');
    }
  } else if (
    !/^Primary 1 Reconciliation Test [a-f0-9-]{20,}$/i.test(options.className)
    || options.expectedClassRowsBefore !== 20
    || options.expectedClassRowsAfter !== 42
  ) {
    throw new Error('Non-production SQL is restricted to a uniquely named disposable reconciliation test class with 20-to-42 rows.');
  }

  const literal = (value: string) => `'${value.replace(/'/g, "''")}'`;
  const updateJson = Buffer.from(JSON.stringify(plan.updates.map(row => ({
    id: row.id,
    subject_name: row.subjectName,
    term_label: row.termLabel,
    source_file: row.sourceFile,
    previous_order_index: row.previousOrderIndex,
    temporary_order_index: row.temporaryOrderIndex,
    order_index: row.orderIndex,
    preserved_title: row.preservedTitle,
    source_reference: row.sourceReference,
  }))), 'utf8').toString('base64');
  const insertJson = Buffer.from(JSON.stringify(plan.inserts.map(row => ({
    subject_name: row.subjectName,
    term_label: row.termLabel,
    source_file: row.sourceFile,
    order_index: row.orderIndex,
    title: row.title,
    source_reference: row.sourceReference,
    week_label: row.weekLabel,
    source_sha256: row.sourceSha256,
  }))), 'utf8').toString('base64');
  const expectedBuckets = SOURCE_RULES.map(rule =>
    `(${literal(rule.subject)}, ${literal(rule.term)}, ${literal(rule.file)}, ${rule.planned})`,
  ).join(',\n      ');
  const schoolCode = literal(options.schoolCode);
  const className = literal(options.className);

  return `-- Generated Primary 1 legacy source reconciliation SQL.
-- Source archive and document hashes were verified by the shared source manifest.
-- Review this file before execution. The planner itself performs no database writes.
BEGIN;

CREATE TEMP TABLE _p1_legacy_updates ON COMMIT DROP AS
SELECT *
FROM jsonb_to_recordset(
  convert_from(decode('${updateJson}', 'base64'), 'UTF8')::jsonb
) AS x(
  id bigint,
  subject_name text,
  term_label text,
  source_file text,
  previous_order_index integer,
  temporary_order_index integer,
  order_index integer,
  preserved_title text,
  source_reference text
);

CREATE TEMP TABLE _p1_legacy_inserts ON COMMIT DROP AS
SELECT *
FROM jsonb_to_recordset(
  convert_from(decode('${insertJson}', 'base64'), 'UTF8')::jsonb
) AS x(
  subject_name text,
  term_label text,
  source_file text,
  order_index integer,
  title text,
  source_reference text,
  week_label text,
  source_sha256 text
);

DO $$
BEGIN
  IF (SELECT count(*) FROM topics WHERE school_code=${schoolCode} AND class_name=${className}) <> ${options.expectedClassRowsBefore} THEN
    RAISE EXCEPTION 'Primary 1 reconciliation preflight failed: unexpected class topic-row count.';
  END IF;

  IF (SELECT count(*) FROM _p1_legacy_updates) <> 20 OR (SELECT count(*) FROM _p1_legacy_inserts) <> 22 THEN
    RAISE EXCEPTION 'Primary 1 reconciliation preflight failed: plan row counts changed.';
  END IF;

  IF (
    SELECT count(*)
    FROM _p1_legacy_updates u
    JOIN topics t ON t.id=u.id
    JOIN subjects s ON s.id=t.subject_id
    WHERE t.school_code=${schoolCode}
      AND t.class_name=${className}
      AND s.school_code=${schoolCode}
      AND s.name=u.subject_name
      AND t.term_label=u.term_label
      AND t.source_file=u.source_file
      AND t.order_index=u.previous_order_index
      AND t.title=u.preserved_title
  ) <> 20 THEN
    RAISE EXCEPTION 'Primary 1 reconciliation preflight failed: one or more existing rows changed since the plan was created.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM _p1_legacy_updates u
    JOIN topics t ON t.id=u.id
    WHERE t.summary IS NOT NULL
       OR t.generated_assessment_id IS NOT NULL
       OR EXISTS (SELECT 1 FROM topic_completions c WHERE c.topic_id=t.id)
       OR EXISTS (SELECT 1 FROM curriculum_generated_lessons l WHERE l.topic_id=t.id)
  ) THEN
    RAISE EXCEPTION 'Primary 1 reconciliation blocked: an affected topic has learner history or cached lesson delivery.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM topics t
    JOIN _p1_legacy_updates u
      ON t.school_code=${schoolCode}
     AND t.class_name=${className}
     AND t.order_index=u.temporary_order_index
     AND t.id<>u.id
  ) THEN
    RAISE EXCEPTION 'Primary 1 reconciliation blocked: temporary order-index collision.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM _p1_legacy_inserts i
    WHERE NOT EXISTS (
      SELECT 1 FROM subjects s
      WHERE s.school_code=${schoolCode} AND s.name=i.subject_name
    )
  ) THEN
    RAISE EXCEPTION 'Primary 1 reconciliation blocked: a required subject is missing.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM _p1_legacy_inserts i
    JOIN subjects s ON s.school_code=${schoolCode} AND s.name=i.subject_name
    JOIN topics t ON t.school_code=${schoolCode}
      AND t.class_name=${className}
      AND t.subject_id=s.id
      AND t.term_label=i.term_label
      AND t.order_index=i.order_index
  ) THEN
    RAISE EXCEPTION 'Primary 1 reconciliation blocked: a planned insert order index is already occupied.';
  END IF;
END $$;

DO $$
DECLARE affected integer;
BEGIN
  UPDATE topics t
  SET order_index=u.temporary_order_index
  FROM _p1_legacy_updates u
  JOIN subjects s ON s.school_code=${schoolCode} AND s.name=u.subject_name
  WHERE t.id=u.id
    AND t.subject_id=s.id
    AND t.school_code=${schoolCode}
    AND t.class_name=${className}
    AND t.term_label=u.term_label
    AND t.source_file=u.source_file
    AND t.order_index=u.previous_order_index
    AND t.title=u.preserved_title;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 20 THEN
    RAISE EXCEPTION 'Primary 1 reconciliation stopped: expected to move 20 existing rows, moved %.', affected;
  END IF;

  UPDATE topics t
  SET order_index=u.order_index,
      source_reference=u.source_reference
  FROM _p1_legacy_updates u
  JOIN subjects s ON s.school_code=${schoolCode} AND s.name=u.subject_name
  WHERE t.id=u.id
    AND t.subject_id=s.id
    AND t.school_code=${schoolCode}
    AND t.class_name=${className}
    AND t.term_label=u.term_label
    AND t.source_file=u.source_file
    AND t.order_index=u.temporary_order_index;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 20 THEN
    RAISE EXCEPTION 'Primary 1 reconciliation stopped: expected to update 20 source references, updated %.', affected;
  END IF;

  INSERT INTO topics(
    school_code, subject_id, class_name, term_label, title,
    source_reference, order_index, source_file, created_by
  )
  SELECT
    ${schoolCode},
    (SELECT s.id FROM subjects s WHERE s.school_code=${schoolCode} AND s.name=i.subject_name ORDER BY s.id LIMIT 1),
    ${className},
    i.term_label,
    i.title,
    i.source_reference,
    i.order_index,
    i.source_file,
    NULL
  FROM _p1_legacy_inserts i
  ORDER BY i.subject_name, i.term_label, i.source_file, i.order_index;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 22 THEN
    RAISE EXCEPTION 'Primary 1 reconciliation stopped: expected to insert 22 new topics, inserted %.', affected;
  END IF;

  IF (SELECT count(*) FROM topics WHERE school_code=${schoolCode} AND class_name=${className}) <> ${options.expectedClassRowsAfter} THEN
    RAISE EXCEPTION 'Primary 1 reconciliation postflight failed: resulting class topic-row count is incorrect.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM (VALUES
      ${expectedBuckets}
    ) AS expected(subject_name, term_label, source_file, expected_count)
    LEFT JOIN (
      SELECT s.name AS subject_name, t.term_label, t.source_file, count(*)::integer AS actual_count
      FROM topics t
      JOIN subjects s ON s.id=t.subject_id
      WHERE t.school_code=${schoolCode} AND t.class_name=${className}
      GROUP BY s.name, t.term_label, t.source_file
    ) actual
      ON actual.subject_name=expected.subject_name
     AND actual.term_label=expected.term_label
     AND actual.source_file=expected.source_file
    WHERE coalesce(actual.actual_count,0) <> expected.expected_count
  ) THEN
    RAISE EXCEPTION 'Primary 1 reconciliation postflight failed: one or more affected subject/term buckets have incorrect counts.';
  END IF;
END $$;

COMMIT;
`;
}
