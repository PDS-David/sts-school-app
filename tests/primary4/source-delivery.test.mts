import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import manifest from '../../backend/src/db/primary4/sourceManifest.json' with { type: 'json' };
import archiveCorrections from '../../backend/src/db/primary4/researched/archiveLessonCorrections.json' with { type: 'json' };
import { resolvePrimary4SourceDelivery, safePrimary4Topic, primary4WithdrawnAssessmentIds, primary4AssessmentDeliverable, retireStalePrimary4Cache } from '../../backend/src/utils/primary4Delivery.ts';

const outline = 'WEEK 1:\u00a0CHANGES IN NATURE\n\nUNITS:\n\nTypes of changes :Temporary changes(reversible) and Permanent changes (irreversible)';
const baseTopic = {
  id: 208, school_code: 'primary', class_name: 'Primary 4',
  subject_name: 'Basic Science', term_label: '1st Term', order_index: 1,
  title: ':\u00a0CHANGES IN NATURE', source_reference: outline,
  summary: null, generated_assessment_id: null,
};

test('Primary 4 export manifest records 248 unique topic identities across the 11 assigned subjects', () => {
  assert.equal(manifest.records.length, 248);
  assert.equal(new Set(manifest.records.map((record: any) => record.id)).size, 248);
  assert.equal(manifest.expected_subjects.length, 11);
  assert.deepEqual(manifest.expected_terms, ['1st Term', '2nd Term', '3rd Term']);
  assert.equal(manifest.provenance.original_archive_independently_rehashed, false);
});

test('Primary 4 archive manifest records all exact mappings and keeps unresolved rows unmapped', () => {
  const verified = (manifest.records as any[]).filter(record => record.source_provenance?.matched === true);
  const unresolved = (manifest.records as any[]).filter(record => !record.source_provenance?.matched);
  assert.equal(verified.length, 153);
  assert.equal(unresolved.length, 95);
  assert.equal(verified.filter(record => Array.isArray(record.source_provenance.archive_member_aliases)).length, 142);
  assert.equal(unresolved.filter(record => record.review_flag === 'SHORT_SOURCE_REVIEW' || record.review_flag === 'HIGH_SHORT_SOURCE').length, 44,
    'short-source flagged rows remain unresolved unless an approved correction explicitly replaces them');
  assert.equal(manifest.provenance.original_archive_independently_rehashed, false,
    'partial topic mapping must not be misrepresented as full archive-to-topic verification');
  const approved = (manifest.records as any[]).filter(record => record.review_flag === 'APPROVED_VERIFIED');
  assert.equal(approved.length, 152);
  assert.equal(manifest.owner_release_approval.approved_count, 152);
  assert.deepEqual(approved.map(record => record.id).sort((a,b) => a-b), manifest.owner_release_approval.topic_ids);
  assert.ok(approved.every(record => record.source_provenance?.matched === true));
  const shortMatched = manifest.records.find((record: any) => record.id === 313) as any;
  assert.equal(shortMatched.review_flag, 'SHORT_SOURCE_REVIEW');
  assert.equal(shortMatched.source_provenance?.matched, true);
});

test('approved archive correction takes precedence over the superseded Primary 4 export source', () => {
  const result = resolvePrimary4SourceDelivery(baseTopic);
  assert.equal(result?.kind, 'matched');
  if (result?.kind === 'matched') {
    assert.equal(result.source, 'archive-correction');
    assert.equal(result.displayTitle, 'CHANGES IN NATURE');
    assert.match(result.text, /Content approval: APPROVED/);
    assert.match(result.text, /Assessment rebuild: VERIFIED/);
  }
});

test('topic 337 has exact source provenance and is released under the owner-approved 152-topic allowlist', async () => {
  const record = manifest.records.find((item: any) => item.id === 337) as any;
  assert.ok(record?.source_provenance);
  const source = await readFile(new URL('../fixtures/primary4/topic-337-source-reference.txt', import.meta.url), 'utf8');
  const excerpt = await readFile(new URL('../fixtures/primary4/topic-337-original-document-excerpt.txt', import.meta.url), 'utf8');
  const hash = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
  const normalizeSource = (value: string) => value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('en');
  assert.equal(hash(source), record.source_sha256);
  assert.equal(hash(source), record.source_provenance.source_reference_sha256);
  assert.equal(normalizeSource(excerpt).includes(normalizeSource(source)), true,
    'the complete exported topic source must be present in the extracted original document excerpt');
  assert.equal(record.source_provenance.archive_sha256, manifest.provenance.original_archive_sha256);
  assert.equal(record.source_provenance.archive_member_sha256, '16bd62fbe283e7ebed6b78efbd471208ab656ccc3b23302a2047a12000b25a37');
  assert.equal(record.source_provenance.extracted_text_sha256, 'ac0ab91f1c57e07965f132f29adcffba0df9007ce9a2e8651986119b398fc13b');
  const topic = {
    id: record.id, school_code: 'primary', class_name: 'Primary 4',
    subject_name: record.subject, term_label: record.term, order_index: record.order_index,
    title: record.title, source_reference: source, source_file: 'PRY 4 Basic Science 2nd term 2.docx',
    summary: 'old summary', generated_assessment_id: 77,
  };
  const result = resolvePrimary4SourceDelivery(topic);
  assert.equal(result?.kind, 'matched');
  if (result?.kind === 'matched') {
    assert.equal(result.source, 'primary4-export');
    assert.equal(result.sourceHash, record.source_sha256);
    assert.equal(result.reviewRequired, false);
    assert.equal(result.reviewFlag, 'APPROVED_VERIFIED');
  }
  const safe = safePrimary4Topic(topic);
  assert.equal(safe.source_reference, source);
  assert.equal((safe as any).primary4_delivery.status, 'source-export-match');
  assert.equal((safe as any).primary4_delivery.source_review_required, false);
});

test('verified same-byte archive aliases in the owner-approved set are delivered to students', async () => {
  const record = manifest.records.find((item: any) => item.id === 234) as any;
  const source = await readFile(new URL('../fixtures/primary4/topic-234-source-reference.txt', import.meta.url), 'utf8');
  assert.ok(record.source_provenance.archive_member_aliases.length >= 2);
  const topic = {
    id: record.id, school_code: 'primary', class_name: 'Primary 4',
    subject_name: record.subject, term_label: record.term, order_index: record.order_index,
    title: record.title, source_reference: source, summary: 'stale summary', generated_assessment_id: 17,
  };
  const result = resolvePrimary4SourceDelivery(topic);
  assert.equal(result?.kind, 'matched');
  if (result?.kind !== 'matched') return;
  assert.equal(result.source, 'primary4-export');
  assert.equal(result.reviewRequired, false);
  assert.equal(result.reviewFlag, 'APPROVED_VERIFIED');
  const safe = safePrimary4Topic(topic);
  assert.equal(safe.source_reference, source);
  assert.equal((safe as any).primary4_delivery.source_review_required, false);
});

test('short-source original topic 313 stays outside the allowlist while its approved correction remains deliverable', async () => {
  const record = manifest.records.find((item: any) => item.id === 313) as any;
  assert.equal(record.review_flag, 'SHORT_SOURCE_REVIEW');
  assert.equal(record.source_provenance?.matched, true);
  assert.equal(manifest.owner_release_approval.topic_ids.includes(313), false);
  const exported = JSON.parse(await readFile(new URL('../fixtures/primary4/topic-source-export.json', import.meta.url), 'utf8'));
  const row = exported.rows.find((item: any) => item.id === 313);
  const topic = {
    id: record.id, school_code: 'primary', class_name: 'Primary 4',
    subject_name: record.subject, term_label: record.term, order_index: record.order_index,
    title: record.title, source_reference: row.source_reference, source_file: row.source_file,
    summary: 'stale summary', generated_assessment_id: 17,
  };
  const delivery = resolvePrimary4SourceDelivery(topic);
  assert.equal(delivery?.kind, 'matched');
  if (!delivery || delivery.kind !== 'matched') return;
  assert.equal(delivery.source, 'archive-correction',
    'the unapproved short export is replaced by its separately approved correction');
  assert.equal(delivery.reviewRequired, false);
  assert.match(delivery.text, /proper fraction/i);
  const safe = safePrimary4Topic(topic);
  assert.equal(safe.source_reference, delivery.text);
  assert.equal(safe.summary, null);
  assert.equal(safe.generated_assessment_id, null);
  assert.equal((safe as any).primary4_delivery.status, 'archive-correction-match');
});

test('unresolved original archive provenance blocks exported Primary 4 text from student AI grounding', async () => {
  const record = (manifest.records as any[]).find(item => !item.source_provenance);
  assert.ok(record, 'the unresolved remainder must stay explicitly unmapped');
  const exported = JSON.parse(await readFile(new URL('../fixtures/primary4/topic-source-export.json', import.meta.url), 'utf8'));
  const row = exported.rows.find((item: any) => item.id === record.id);
  assert.ok(row?.source_reference, 'unresolved row must retain its original exported source text for audit');
  const topic = {
    id: record.id, school_code: 'primary', class_name: 'Primary 4',
    subject_name: record.subject, term_label: record.term, order_index: record.order_index,
    title: record.title, source_reference: row.source_reference, source_file: row.source_file,
    summary: 'stale summary', generated_assessment_id: 17,
  };
  const result = resolvePrimary4SourceDelivery(topic);
  assert.equal(result?.kind, 'withheld');
  if (result?.kind === 'withheld') assert.match(result.reason, /archive member has not been independently matched/i);
  const safe = safePrimary4Topic(topic);
  assert.equal(safe.source_reference, null);
  assert.equal(safe.summary, null);
  assert.equal(safe.generated_assessment_id, null);
});

test('Basic Science short-source flags remain withheld or use an approved verified correction only', () => {
  const flagged = (manifest.records as any[]).filter(record => record.subject === 'Basic Science' && ['HIGH_SHORT_SOURCE', 'SHORT_SOURCE_REVIEW'].includes(record.review_flag));
  assert.ok(flagged.length > 0);
  const corrections = new Map((archiveCorrections.corrections as any[]).map(record => [record.topic_id, record]));
  const hidden = new Set(archiveCorrections.hidden_topic_ids as number[]);
  for (const record of flagged) {
    if (hidden.has(record.id)) {
      const topic = { id: record.id, school_code: 'primary', class_name: 'Primary 4', subject_name: record.subject, term_label: record.term, order_index: record.order_index, title: record.title, source_reference: 'outline only', summary: 'stale', generated_assessment_id: 99 };
      assert.equal(resolvePrimary4SourceDelivery(topic)?.kind, 'withheld', String(record.id));
      continue;
    }
    const correction = corrections.get(record.id) as any;
    assert.ok(correction, `Basic Science short-source row ${record.id} lacks an approved replacement or explicit suppression`);
    assert.equal(correction.content_approval, 'APPROVED', String(record.id));
    assert.equal(correction.pedagogical_verification, 'VERIFIED', String(record.id));
    assert.equal(correction.assessment_rebuild_status, 'VERIFIED', String(record.id));
  }
});

test('an exact Primary 4 original-source match is delivered only when its topic ID is owner-approved', async () => {
  const record = manifest.records.find((item: any) => item.id === 337) as any;
  assert.ok(record);
  const source = await readFile(new URL('../fixtures/primary4/topic-337-source-reference.txt', import.meta.url), 'utf8');
  const topic = {
    id: record.id, school_code: 'primary', class_name: 'Primary 4',
    subject_name: record.subject, term_label: record.term, order_index: record.order_index,
    title: record.title, source_reference: source, summary: 'stale lesson', generated_assessment_id: 91,
  };
  const delivery = resolvePrimary4SourceDelivery(topic);
  assert.equal(delivery?.kind, 'matched');
  if (!delivery || delivery.kind !== 'matched') return;
  assert.equal(delivery.reviewRequired, false);
  assert.equal(delivery.reviewFlag, 'APPROVED_VERIFIED');
  const safe = safePrimary4Topic(topic);
  assert.equal(safe.source_reference, source);
  assert.equal((safe as any).primary4_delivery.source_review_required, false);

  const calls: Array<{ sql: string; params?: unknown[] }> = [];
  const query = async (sql: string, params?: unknown[]) => {
    calls.push({ sql, params });
    if (sql.startsWith('SELECT content_fingerprint')) return { rows: [{ content_fingerprint: delivery.sourceHash }] };
    if (sql.includes('JOIN assessments a')) return { rows: [{ ...topic, content_fingerprint: delivery.sourceHash }] };
    return { rows: [{ retired: 1, closed_assessments: 1, updated_topics: 1 }] };
  };
  const assessment = await primary4AssessmentDeliverable(query, 91);
  assert.equal(assessment.ok, true);
  assert.equal(calls.some(call => call.sql.includes("UPDATE assessments a SET status='closed'")), false);
  const retirement = calls.find(call => call.sql.includes('WITH target AS MATERIALIZED'));
  assert.equal(retirement, undefined,
    'an owner-approved exact source match must not retire an assessment merely because the topic was previously gated');
});

test('source delivery does not match another class, school, subject, term, title, order or changed body', () => {
  assert.equal(resolvePrimary4SourceDelivery({ ...baseTopic, class_name: 'Primary 5' }), null);
  assert.equal(resolvePrimary4SourceDelivery({ ...baseTopic, school_code: 'secondary' }), null);
  for (const changed of [
    { subject_name: 'Basic Technology' }, { term_label: '2nd Term' },
    { title: 'Different title' }, { order_index: 2 },
  ]) {
    assert.equal(resolvePrimary4SourceDelivery({ ...baseTopic, ...changed })?.kind, 'withheld');
  }
});

test('safe topic projection removes a drifted original export source, summary and assessment link', () => {
  const record = manifest.records.find((item: any) => item.id === 300) as any;
  const topic = {
    id: record.id, school_code: 'primary', class_name: 'Primary 4',
    subject_name: record.subject, term_label: record.term, order_index: record.order_index,
    title: record.title, source_reference: 'changed original source body',
    summary: 'stale lesson', generated_assessment_id: 91,
  };
  const safe = safePrimary4Topic(topic);
  assert.equal(safe.source_reference, null);
  assert.equal(safe.summary, null);
  assert.equal(safe.generated_assessment_id, null);
  assert.equal((safe as any).primary4_delivery.status, 'withheld');
});

test('retiring an approved archive correction closes stale assessment and clears cached summary/link', async () => {
  const calls: Array<{ sql: string; params?: unknown[] }> = [];
  const query = async (sql: string, params?: unknown[]) => {
    calls.push({ sql, params });
    return { rows: [{ retired: 1, closed_assessments: 1, updated_topics: 1 }] };
  };
  const correction = (archiveCorrections.corrections as any[])[0];
  const result = resolvePrimary4SourceDelivery({
    ...baseTopic, id: correction.topic_id, subject_name: correction.subject, term_label: correction.term,
    order_index: correction.source_order_index, title: correction.source_title,
  });
  assert.equal(result?.kind, 'matched');
  if (!result || result.kind !== 'matched') return;
  const retired = await retireStalePrimary4Cache(query, correction.topic_id, result);
  assert.deepEqual(retired, { retired: true, closedAssessments: 1, updatedTopic: true });
  assert.match(calls[0].sql, /UPDATE assessments a SET status='closed'/);
  assert.match(calls[0].sql, /generated_assessment_id=CASE WHEN EXISTS/);
  assert.equal(calls[0].params?.[1], result.sourceHash);
  assert.equal(calls[0].params?.[3], true);
});

test('Primary 4 assessment is rejected when its linked correction fingerprint is stale', async () => {
  const correction = (archiveCorrections.corrections as any[])[0];
  const topic = {
    ...baseTopic, id: correction.topic_id, subject_name: correction.subject, term_label: correction.term,
    order_index: correction.source_order_index, title: correction.source_title,
    generated_assessment_id: 91, content_fingerprint: null,
  };
  let linkedRead = false;
  const query = async (sql: string) => {
    if (sql.startsWith('SELECT content_fingerprint')) return { rows: [{ content_fingerprint: null }] };
    if (sql.includes('JOIN assessments a')) {
      linkedRead = true;
      return { rows: [topic] };
    }
    return { rows: [{ retired: 1, closed_assessments: 1, updated_topics: 1 }] };
  };
  const result = await primary4AssessmentDeliverable(query, 91);
  assert.equal(linkedRead, true);
  assert.equal(result.ok, false);
  assert.match(result.reason, /withdrawn/i);
});

test('withdrawn assessment lookup hides only stale or withheld Primary 4 assessments', async () => {
  const query = async (sql: string) => {
    if (sql.includes('left(content_fingerprint')) return { rows: [] };
    if (sql.includes('JOIN assessments a')) return { rows: [
      { ...baseTopic, source_reference: outline + ' changed', generated_assessment_id: 91, content_fingerprint: null },
      { ...baseTopic, class_name: 'Primary 5', generated_assessment_id: 92, content_fingerprint: null },
    ] };
    return { rows: [{ retired: 1, closed_assessments: 1, updated_topics: 1 }] };
  };
  const ids = await primary4WithdrawnAssessmentIds(query, [91, 92, 93]);
  assert.deepEqual([...ids], [91]);
});


test('archive correction package contains structurally complete lessons and explicit approval gates', () => {
  assert.equal(archiveCorrections.corrections.length, 33);
  assert.equal(archiveCorrections.hidden_topic_ids.length, 16);
  assert.equal(archiveCorrections.provenance.archive_sha256, '69731806a1c59185a4d5f8f408cb87fb0897778265d654676e134615b88d4da5');
  const ids = archiveCorrections.corrections.map((record: any) => record.topic_id);
  assert.equal(new Set(ids).size, ids.length);
  for (const record of archiveCorrections.corrections as any[]) {
    const sourceIdentity = manifest.records.find((item: any) => item.id === record.topic_id) as any;
    assert.ok(sourceIdentity, record.title);
    assert.equal(record.source_title, sourceIdentity.title);
    assert.equal(record.source_order_index, sourceIdentity.order_index);
    assert.equal(record.subject, sourceIdentity.subject);
    assert.equal(record.term, sourceIdentity.term);
    assert.ok(record.objectives.length >= 2, record.title);
    assert.ok(record.lesson.length >= 350, record.title);
    assert.ok(record.examples.length >= 2, record.title);
    assert.ok(record.activity.length >= 20, record.title);
    assert.ok(record.evaluation.length >= 3, record.title);
    assert.equal(record.content_approval, 'APPROVED');
    assert.equal(record.pedagogical_verification, 'VERIFIED');
    assert.equal(record.assessment_rebuild_status, 'VERIFIED');
  }
});

test('approved archive corrections replace the stale exported lesson body', () => {
  const correction = (archiveCorrections.corrections as any[])[0];
  const topic = {
    ...baseTopic,
    id: correction.topic_id,
    subject_name: correction.subject,
    term_label: correction.term,
    order_index: correction.source_order_index,
    title: correction.source_title,
    source_reference: 'old short export outline',
    summary: 'stale generated summary',
    generated_assessment_id: 77,
  };
  const result = resolvePrimary4SourceDelivery(topic);
  assert.equal(result?.kind, 'matched');
  if (result?.kind === 'matched') {
    assert.equal(result.source, 'archive-correction');
    assert.equal(result.displayTitle, correction.title);
  }
  const safe = safePrimary4Topic(topic);
  assert.equal(safe.source_reference, result && result.kind === 'matched' ? result.text : null);
  assert.equal(safe.title, correction.title);
  assert.equal((safe as any).primary4_delivery.status, 'archive-correction-match');
});

test('superseded Primary 4 outline and merged rows are explicitly hidden from student delivery', () => {
  const record = manifest.records.find((item: any) => item.id === 432) as any;
  assert.ok(record);
  const topic = {
    id: record.id,
    school_code: 'primary',
    class_name: 'Primary 4',
    subject_name: record.subject,
    term_label: record.term,
    order_index: record.order_index,
    title: record.title,
    source_reference: record.source_reference,
    summary: 'stale outline summary',
    generated_assessment_id: 88,
  };
  const result = resolvePrimary4SourceDelivery(topic);
  assert.equal(result?.kind, 'withheld');
  if (result?.kind === 'withheld') {
    assert.equal(result.source, 'archive-correction');
    assert.equal(result.hideFromStudent, true);
  }
  const safe = safePrimary4Topic(topic);
  assert.equal((safe as any).primary4_delivery.hide_from_student, true);
  assert.equal(safe.source_reference, null);
  assert.equal(safe.generated_assessment_id, null);
});


test('every retired Primary 4 outline/merged row matches a known export identity before hiding', () => {
  for (const id of archiveCorrections.hidden_topic_ids as number[]) {
    const record = manifest.records.find((item: any) => item.id === id) as any;
    assert.ok(record, `missing manifest row for hidden id ${id}`);
    const topic = {
      id,
      school_code: 'primary',
      class_name: 'Primary 4',
      subject_name: record.subject,
      term_label: record.term,
      order_index: record.order_index,
      title: record.title,
      source_reference: 'old outline source',
      summary: 'stale summary',
      generated_assessment_id: 91,
    };
    const delivery = resolvePrimary4SourceDelivery(topic);
    assert.equal(delivery?.kind, 'withheld', `hidden id ${id}`);
    if (delivery?.kind === 'withheld') assert.equal(delivery.hideFromStudent, true, `hidden id ${id}`);
  }
});

test('every length-flagged Primary 4 export row is corrected or explicitly suppressed', () => {
  const flagged = (manifest.records as any[]).filter(record => ['HIGH_SHORT_SOURCE', 'SHORT_SOURCE_REVIEW'].includes(record.review_flag));
  const corrected = new Set((archiveCorrections.corrections as any[]).map(record => record.topic_id));
  const hidden = new Set(archiveCorrections.hidden_topic_ids as number[]);
  assert.equal(flagged.length, 45);
  const unresolved = flagged.filter(record => !corrected.has(record.id) && !hidden.has(record.id));
  assert.deepEqual(unresolved, []);
  assert.equal(flagged.filter(record => corrected.has(record.id)).length, 32);
  assert.equal(flagged.filter(record => hidden.has(record.id)).length, 13);
});

test('Roman Numerals lesson correction expands the source table into explicit rules and worked examples', () => {
  const correction = (archiveCorrections.corrections as any[]).find(record => record.topic_id === 311);
  assert.ok(correction);
  assert.equal(correction.source_title, 'Roman Numerals');
  assert.equal(correction.source_order_index, 4);
  assert.match(correction.lesson, /I = 1, V = 5, X = 10, L = 50 and C = 100/);
  assert.match(correction.lesson, /IV = 4 and IX = 9/);
  assert.ok(correction.evaluation.length >= 5);
});
