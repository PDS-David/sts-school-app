import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const specs = [
  {
    file: 'P2_CCA.json',
    id: 'P2_CCA',
    subject: 'Cultural & Creative Arts',
    hash: '4482028ef5b886f7229d05204fc9228c0bc46f001bd03772f6b11784daa1fed7',
    bytes: 1282937,
    pages: 31,
    topics: [
      'Drawing simple objects','Colouring Tools and Materials','Cutting Patterns','Craft Methods and Materials',
      'Functional Arts','Paper Decorations','Basic Shapes','Lines','Colouring','Print','Make Up',
      'Cultural Ceremonies in Nigeria','Writing the Musical Alphabets','Traditional Songs','Traditional Dance',
      'Storytelling','Morals and Values','Playing Roles',
    ],
  },
  {
    file: 'P2_SOCIAL_CITIZENSHIP_STUDIES.json',
    id: 'P2_SOCIAL_CITIZENSHIP_STUDIES',
    subject: 'Social and Citizenship Studies',
    hash: '3c262baecd0fc25b66b2a6f88c65a004f2826aecbbc60b1101c34dc45b5a12c9',
    bytes: 674526,
    pages: 37,
    topics: [
      'Citizenship','Community','Leaders in our Community','Followers','Volunteerism',
      'Civic Responsibilities and Community Mobilisation','Real Nigerian','Culture',
      'Cultural Awareness (traditional practices)','Indigenous Nigerian foods',
      'Indigenous Nigerian Foods and nutritional value','Healthy cooking','Attitudes and values',
      'Types of governments practised in Nigeria: Traditional system of government',
      'Types of governments practised in Nigeria: Colonial Rule',
      'Types of governments practised in Nigeria: Democratic government','Election',
      'Election Materials','Free and Fair Election','Money','Acquisition of Money',
      'Trafficking in persons: Meaning and effects',
    ],
  },
];

for (const spec of specs) {
  test(`${spec.id} preserves all official TOC topics, outcomes and page provenance`, async () => {
    const file = path.join(root, 'docs/curriculum/nerdc-source-material', spec.file);
    const bundle = JSON.parse(await readFile(file, 'utf8'));
    assert.equal(bundle.schema_version, 'nerdc-topic-source-material-v1');
    assert.equal(bundle.source_id, spec.id);
    assert.equal(bundle.class, 'Primary 2');
    assert.equal(bundle.subject, spec.subject);
    assert.equal(bundle.edition, 'September 2025');
    assert.equal(bundle.binary_sha256, spec.hash);
    assert.equal(bundle.binary_bytes, spec.bytes);
    assert.equal(bundle.pdf_pages, spec.pages);
    assert.equal(bundle.topic_count, spec.topics.length);
    assert.equal(bundle.mapped_topic_count, spec.topics.length);
    assert.equal(bundle.unresolved_topic_count, 0);
    assert.deepEqual(bundle.topics.map(x => x.topic), spec.topics);
    assert.equal(new Set(bundle.topics.map(x => x.official_page)).size, spec.topics.length);
    for (const topic of bundle.topics) {
      assert.equal(topic.class, 'Primary 2');
      assert.equal(topic.subject, spec.subject);
      assert.ok(topic.theme?.trim());
      assert.ok(topic.pdf_learning_outcome?.trim());
      assert.ok(topic.pdf_focal_competency?.trim());
      assert.ok(topic.source_material?.length > 300);
      assert.equal(topic.term_allocation, 'NOT_SPECIFIED');
      assert.equal(topic.pdf_page_index, topic.pdf_physical_page - 1);
      assert.ok(Array.isArray(topic.pdf_page_indices) && topic.pdf_page_indices.length > 0);
      assert.ok(Array.isArray(topic.pdf_physical_pages) && topic.pdf_physical_pages.length > 0);
      assert.equal(topic.pdf_page_indices.length, topic.pdf_physical_pages.length);
      assert.match(topic.source_material, /Learning outcome\s*:/i);
    }
  });
}

test('P2 Social and Citizenship multi-page topic spans are retained without TOC renumbering', async () => {
  const bundle = JSON.parse(await readFile(
    path.join(root, 'docs/curriculum/nerdc-source-material/P2_SOCIAL_CITIZENSHIP_STUDIES.json'),
    'utf8',
  ));
  const food = bundle.topics.find(x => x.topic === 'Indigenous Nigerian Foods and nutritional value');
  const cooking = bundle.topics.find(x => x.topic === 'Healthy cooking');
  assert.equal(food.official_page, '11');
  assert.equal(food.pdf_printed_page, '11-12');
  assert.deepEqual(food.pdf_physical_pages, [23, 24]);
  assert.equal(cooking.official_page, '13');
  assert.equal(cooking.pdf_printed_page, '13-14');
  assert.deepEqual(cooking.pdf_physical_pages, [25, 26]);
});

test('source bundles do not claim owner approval, lesson completion, assessment QA or student release', async () => {
  for (const spec of specs) {
    const bundle = JSON.parse(await readFile(
      path.join(root, 'docs/curriculum/nerdc-source-material', spec.file),
      'utf8',
    ));
    assert.equal(bundle.student_delivery_approved, undefined);
    assert.equal(bundle.owner_approval, undefined);
    assert.equal(bundle.package_status, undefined);
  }
});
