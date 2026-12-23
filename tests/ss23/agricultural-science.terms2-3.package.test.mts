import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { packageSchema } from '../../backend/src/db/ss23/subjectPackageSchema.js';

const packagePath = new URL('../../backend/src/db/ss23/subjects/agricultural-science.json', import.meta.url);
const sourceMapPath = new URL('../../docs/ss23/subjects/agricultural-science/SOURCE_MAP.json', import.meta.url);
const pkg = packageSchema.parse(JSON.parse(readFileSync(packagePath, 'utf8')));
const sourceMap = JSON.parse(readFileSync(sourceMapPath, 'utf8'));

test('SS2 Agricultural Science includes all mapped Second- and Third-Term instructional topics', () => {
  const second = pkg.units.filter(unit => unit.term === '2nd Term');
  const third = pkg.units.filter(unit => unit.term === '3rd Term');
  assert.equal(second.length, 6);
  assert.deepEqual(second.map(unit => unit.week_label), ['1-2', '3', '4', '5-6', '7-8', '9']);
  assert.equal(third.length, 5);
  assert.deepEqual(third.map(unit => unit.week_label), ['1-2', '3-4', '5-6', '7-8', '9-10']);
  const economics = third.find(unit => unit.id.endsWith('T3-W05-06-ECONOMIC-PRINCIPLES'));
  assert.ok(economics);
  assert.equal(economics.practice.length, 5);
  assert.match(economics.practice[2].answer, /8 kg per bag/);
  assert.match(economics.practice[2].answer, /6\.67 kg per bag/);
});

test('new terms are bound to the exact registered original source files', () => {
  const sources = new Map(pkg.sources.map(source => [source.source_id, source]));
  const second = sources.get('SS23-SRC-cd612ad10f40');
  const third = sources.get('SS23-SRC-6abb32818845');
  assert.ok(second);
  assert.ok(third);
  assert.equal(second.sha256, 'cd612ad10f404af75ceb55b288d606e49ab534388dda2151239b9114180f82b5');
  assert.equal(second.bytes, 344064);
  assert.equal(second.class_name, 'SS 2');
  assert.equal(second.term, '2nd Term');
  assert.equal(third.sha256, '6abb32818845fa3739f287d2cc3e274149313bfb381074a623a2bce8c02b2811');
  assert.equal(third.bytes, 408064);
  assert.equal(third.class_name, 'SS 2');
  assert.equal(third.term, '3rd Term');
  for (const unit of pkg.units.filter(unit => unit.term !== '1st Term')) {
    assert.ok(unit.provenance.some(ref =>
      ref.role === 'ORIGINAL_SOURCE' &&
      ref.source_id === (unit.term === '2nd Term' ? second.source_id : third.source_id),
    ));
  }
});

test('new lessons have substantive bodies, authored answer guidance and no false approvals', () => {
  const added = pkg.units.filter(unit => unit.term !== '1st Term');
  assert.equal(added.length, 11);
  for (const unit of added) {
    assert.ok(unit.body.trim().length >= 500, unit.id + ' has a thin body');
    assert.equal(unit.state.content_approval, 'PENDING');
    assert.equal(unit.state.implementation, 'DRAFT');
    assert.equal(unit.state.verification, 'DEFERRED');
    assert.ok(unit.practice.length >= 4);
    for (const question of unit.practice) {
      assert.equal(question.answer_origin, 'AUTHORED_SUPPLEMENT');
      assert.ok(question.explanation.trim().length >= 30);
      assert.equal(question.marking.reduce((sum, item) => sum + item.marks, 0), question.marks);
    }
  }
  assert.equal(pkg.package_status, 'PENDING');
});


test('external factual corrections are source-bound and covered', () => {
  const external = new Map(pkg.external_sources.map(source => [source.source_id, source]));
  const expected = [
    'SS23-EXT-FAO-SILVICULTURE',
    'SS23-EXT-WHO-PESTICIDE-FORMULATION',
    'SS23-EXT-NAFDAC-PESTICIDE-REGS',
    'SS23-EXT-UMN-PHYTOPHTHORA',
    'SS23-EXT-PENNSTATE-PLANT-DISEASE-SIGNS',
    'SS23-EXT-OPENSTAX-GENETICS',
    'SS23-EXT-USDA-NRCS-FEED',
    'SS23-EXT-UMD-ANIMAL-MINERALS',
    'SS23-EXT-WHO-ANTIMICROBIALS',
    'SS23-EXT-NCSU-BALSAM',
    'SS23-EXT-UFIFAS-CAULIFLOWER',
    'SS23-EXT-KEW-MEGATHYRSUS-MAXIMUS',
    'SS23-EXT-APSNET-MAIZE-SMUT',
    'SS23-EXT-NCSU-MAIZE-RUST',
    'SS23-EXT-APSNET-CASSAVA-MOSAIC',
    'SS23-EXT-CABI-CASSAVA-BLIGHT',
    'SS23-EXT-ICCO-COCOA-BLACK-POD',
    'SS23-EXT-CABI-PHYTOPHTHORA-OOMYCETE',
    'SS23-EXT-UCIPM-ROOT-KNOT',
    'SS23-EXT-FAO-IPM',
    'SS23-EXT-NAFDAC-PESTICIDE-REG',
    'SS23-EXT-NAFDAC-BANNED-PESTICIDES-2026',
    'SS23-EXT-FAO-FARMSTEAD-PLANNING',
  ];
  for (const id of expected) {
    assert.ok(external.has(id), 'missing external reference ' + id);
    assert.ok(pkg.coverage.some(row => row.source_id === id && row.status === 'SUPPORTED' && row.unit_ids.length === 1));
  }
  for (const unit of pkg.units.filter(unit => unit.term !== '1st Term')) {
    for (const ref of unit.provenance.filter(ref => ref.source_id.startsWith('SS23-EXT-'))) {
      assert.equal(external.get(ref.source_id)?.sha256, ref.source_sha256);
    }
  }
});





test('First-Term textbook page gaps have accessible supplementary reading alternatives', () => {
  const replacements = [
    ['SUP-SS2-AGRICULTURAL-SCIENCE-T1-W03-FARM-MACHINERY', 'AG2-T1-W03-READING-REFERENCE'],
    ['SUP-SS2-AGRICULTURAL-SCIENCE-T1-W04-05-FARM-SURVEY-PLANNING', 'AG2-T1-W04-05-READING-REFERENCE'],
    ['SUP-SS2-AGRICULTURAL-SCIENCE-T1-W06-IRRIGATION-DRAINAGE', 'AG2-T1-W06-READING-REFERENCE'],
    ['SUP-SS2-AGRICULTURAL-SCIENCE-T1-W07-ENVIRONMENTAL-FACTORS', 'AG2-T1-W07-READING-REFERENCE'],
    ['SUP-SS2-AGRICULTURAL-SCIENCE-T1-W08-09-PLANT-NUTRIENTS-CYCLES', 'AG2-T1-W08-09-READING-REFERENCE'],
    ['SUP-SS2-AGRICULTURAL-SCIENCE-T1-W10-FARMING-PRACTICES', 'AG2-T1-W10-READING-REFERENCE'],
  ];
  for (const [unitId, oldItem] of replacements) {
    const unit = pkg.units.find(item => item.id === unitId);
    assert.ok(unit);
    assert.match(unit.body, /Further reading — accessible supplementary resources/);
    assert.match(unit.body, /not claimed to be page-equivalent/);
    assert.ok(unit.provenance.some(ref => pkg.external_sources.some(source => source.source_id === ref.source_id)));
    assert.ok(!pkg.open_items.some(item => item.id === oldItem));
    assert.ok(pkg.coverage.some(row => row.unit_ids.includes(unitId) && row.id.includes('READING') && row.status === 'SUPPORTED'));
  }
  assert.equal(pkg.open_items.filter(item => !item.blocks_delivery).length, 1);
});

test('pest-control supplement requires monitoring-led IPM and current Nigerian pesticide registration', () => {
  const pests = pkg.units.find(unit => unit.id === 'SUP-SS2-AGRICULTURAL-SCIENCE-T2-W07-08-CROP-PESTS');
  assert.ok(pests);
  assert.match(pests.body, /non-chemical methods first/);
  assert.match(pests.body, /registered for the intended crop and use in Nigeria/);
  assert.match(pests.body, /pre-harvest interval/);
  assert.match(pests.body, /NAFDAC.*banned-pesticide list/);
  const question = pests.practice.find(item => item.id === 'SUP-SS2-AGRICULTURAL-SCIENCE-T2-W07-08-CROP-PESTS-T2-PESTS-MCQ');
  assert.ok(question);
  assert.match(question.question, /Classify each of the following/);
  assert.match(question.answer, /currently registered for the crop and target pest/);
  assert.match(question.answer, /integrated pest management/i);
  for (const id of ['SS23-EXT-FAO-IPM', 'SS23-EXT-NAFDAC-PESTICIDE-REG', 'SS23-EXT-NAFDAC-BANNED-PESTICIDES-2026']) {
    assert.ok(pests.provenance.some(ref => ref.source_id === id));
    assert.ok(pkg.coverage.some(row => row.source_id === id && row.status === 'SUPPORTED' && row.unit_ids.includes(pests.id)));
  }
  assert.ok(pkg.open_items.some(item => item.id === 'AG2-T2-PEST-TABLE' && item.blocks_delivery));
});

test('crop-disease examples use externally supported causal agents and retain the full-review blocker', () => {
  const disease = pkg.units.find(unit => unit.id === 'SUP-SS2-AGRICULTURAL-SCIENCE-T2-W05-06-CROP-DISEASES');
  assert.ok(disease);
  assert.match(disease.body, /Ustilago maydis/);
  assert.match(disease.body, /Puccinia sorghi.*Puccinia polysora/);
  assert.match(disease.body, /Bemisia tabaci/);
  assert.match(disease.body, /Xanthomonas axonopodis.*manihotis/);
  assert.match(disease.body, /Phytophthora palmivora.*P. megakarya/);
  assert.match(disease.body, /Meloidogyne.*species/);
  const ids = ['SS23-EXT-APSNET-MAIZE-SMUT', 'SS23-EXT-NCSU-MAIZE-RUST', 'SS23-EXT-APSNET-CASSAVA-MOSAIC', 'SS23-EXT-CABI-CASSAVA-BLIGHT', 'SS23-EXT-ICCO-COCOA-BLACK-POD', 'SS23-EXT-CABI-PHYTOPHTHORA-OOMYCETE', 'SS23-EXT-UCIPM-ROOT-KNOT'];
  for (const id of ids) {
    assert.ok(disease.provenance.some(ref => ref.source_id === id));
    assert.ok(pkg.coverage.some(row => row.source_id === id && row.status === 'SUPPORTED' && row.unit_ids.includes(disease.id)));
  }
  assert.ok(pkg.open_items.some(item => item.id === 'AG2-T2-DISEASE-TAXONOMY' && item.blocks_delivery));
});

test('floriculture botanical clarifications are externally sourced and preserve the unresolved source spelling', () => {
  const floriculture = pkg.units.find(unit => unit.id === 'SUP-SS2-AGRICULTURAL-SCIENCE-T2-W04-FLORICULTURE');
  assert.ok(floriculture);
  assert.match(floriculture.body, /Impatiens balsamina.*herbaceous annual/);
  assert.match(floriculture.body, /cauliflower.*vegetable crop/);
  assert.match(floriculture.body, /Panicum maximum.*Megathyrsus maximus/);
  assert.match(floriculture.body, /"carnality".*remains unresolved/);
  const mcq = floriculture.practice.find(question => question.id.endsWith('T2-FLORICULTURE-MCQ'));
  assert.ok(mcq);
  assert.match(mcq.answer, /herbaceous annual/);
  assert.match(mcq.answer, /grass, not a legume/);
  for (const id of ['SS23-EXT-NCSU-BALSAM', 'SS23-EXT-UFIFAS-CAULIFLOWER', 'SS23-EXT-KEW-MEGATHYRSUS-MAXIMUS']) {
    assert.ok(floriculture.provenance.some(ref => ref.source_id === id));
    assert.ok(pkg.coverage.some(row => row.source_id === id && row.status === 'SUPPORTED' && row.unit_ids.includes(floriculture.id)));
  }
  assert.ok(pkg.open_items.some(item => item.id === 'AG2-T2-FLORICULTURE-SPECIES' && item.blocks_delivery));
});

function addedPracticeCount() {
  return pkg.units.filter(unit => unit.term !== '1st Term').reduce((total, unit) => total + unit.practice.length, 0);
}

test('revision and examination remain assessment markers, not invented lessons', () => {
  const markerCoverage = pkg.coverage.filter(row =>
    row.id.includes('T2-W10') || row.id.includes('T2-W11-12') ||
    row.id.includes('T3-W11') || row.id.includes('T3-W12'),
  );
  assert.equal(markerCoverage.length, 4);
  assert.equal(pkg.coverage.filter(row => row.id.startsWith('AG2-ASSESS-')).length, 11);
  assert.equal(addedPracticeCount(), 45);
  assert.ok(markerCoverage.every(row => row.status === 'MARKER' && row.unit_ids.length === 0));
  const added = pkg.units.filter(unit => unit.term !== '1st Term');
  assert.ok(!added.some(unit => unit.title.toLowerCase().includes('revision')));
  assert.ok(!added.some(unit => unit.title.toLowerCase().includes('examination')));
});

test('known technical and assessment blockers remain explicit', () => {
  const ids = new Set(pkg.open_items.map(item => item.id));
  for (const id of [
    'AG2-T2-DISEASE-TAXONOMY',
    'AG2-T2-ASSESSMENT-KEYS',
    'AG2-T3-ACCOUNTING-EXAMPLE',
    'AG2-T3-FEED-THRESHOLD-ANTIBIOTICS',
    'AG2-T3-ASSESSMENT-KEYS',
  ]) assert.ok(ids.has(id), 'missing blocker ' + id);
  const farm = sourceMap.sources.find(source => source.source_id === 'SS23-SRC-6abb32818845');
  const week78 = farm.body_mapping.find(row => row.topic === 'Farm Records and Farm Accounts');
  assert.equal(week78.status, 'SOURCE_BODY_MAPPED');
  assert.ok(week78.anchors.includes('WEEK SEVEN AND EIGHT'));
});


test('corrective drafts trace all 49 partially covered and uncovered NERDC objectives', () => {
  const registerPath = new URL('../../docs/ss23/sources/nerdc-october-2025/AGRICULTURAL_SCIENCE_CORRECTIVE_DRAFT_OBJECTIVE_REGISTER_20261223.md', import.meta.url);
  const register = readFileSync(registerPath, 'utf8');
  const ids = [...register.matchAll(/^\| (AG2-NERDC-PO-\d{2}-\d{2}) \|/gm)].map(match => match[1]);
  assert.equal(ids.length, 49);
  assert.equal(new Set(ids).size, 49);
  const drafts = [
    'DRAFT_LESSON_NURSERY_ESTABLISHMENT.md',
    'DRAFT_LESSON_CLASSIFICATION_SELECTED_CROPS.md',
    'DRAFT_LESSON_CULTIVATION_SELECTED_CROPS.md',
    'DRAFT_LESSON_CLASSIFICATION_FARM_ANIMALS.md',
    'DRAFT_LESSON_ANATOMY_PHYSIOLOGY_FARM_ANIMALS.md',
    'DRAFT_LESSON_ANIMAL_REPRODUCTION.md',
    'DRAFT_LESSON_LIVESTOCK_MANAGEMENT.md',
    'DRAFT_LESSON_AGRICULTURAL_ENTREPRENEURSHIP.md',
    'DRAFT_LESSON_ROCK_FORMATION.md',
    'DRAFT_SUPPLEMENT_FERTILIZER_TECHNOLOGY.md',
    'DRAFT_LESSON_AGRICULTURAL_POLLUTION.md',
    'DRAFT_SUPPLEMENT_MACHINERY_MAINTENANCE_SAFETY.md',
    'DRAFT_LESSON_PROBLEMS_AGRICULTURAL_MECHANIZATION.md',
    'DRAFT_LESSON_SOURCES_FARM_POWER.md',
  ];
  for (const file of drafts) {
    const lesson = readFileSync(new URL('../../docs/ss23/sources/nerdc-october-2025/' + file, import.meta.url), 'utf8');
    assert.match(lesson, /Objective-level traceability/);
    assert.match(lesson, /unsequenced|No term\/week allocation|No term\/week is assigned/i);
  }
  assert.match(register, /No matrix objective is promoted to verified/);
});


test('all 195 package practice items have an item-level assessment disposition', () => {
  const mapFiles = [
    'ASSESSMENT_OBJECTIVE_MAP_T1_W01_SOIL.md',
    'ASSESSMENT_OBJECTIVE_MAP_T1_W02_SOIL_FORMATION.md',
    'ASSESSMENT_OBJECTIVE_MAP_T1_W03_FARM_MACHINERY.md',
    'ASSESSMENT_OBJECTIVE_MAP_T1_W04_05_FARM_SURVEY.md',
    'ASSESSMENT_OBJECTIVE_MAP_T1_W06_IRRIGATION_DRAINAGE.md',
    'ASSESSMENT_OBJECTIVE_MAP_T1_W07_ENVIRONMENTAL_FACTORS.md',
    'ASSESSMENT_OBJECTIVE_MAP_T1_W08_09_PLANT_NUTRIENTS.md',
    'ASSESSMENT_OBJECTIVE_MAP_T1_W10_FARMING_PRACTICES.md',
    'ASSESSMENT_OBJECTIVE_MAP_T2_W01_02_PASTURE.md',
    'ASSESSMENT_OBJECTIVE_MAP_T2_W03_FOREST_LEGACY.md',
    'ASSESSMENT_OBJECTIVE_MAP_T2_W04_FLORICULTURE_LEGACY.md',
    'ASSESSMENT_OBJECTIVE_MAP_T2_W05_06_CROP_DISEASES.md',
    'ASSESSMENT_OBJECTIVE_MAP_T2_W07_08_CROP_PESTS.md',
    'ASSESSMENT_OBJECTIVE_MAP_T2_W09_PEST_CONTROL.md',
    'ASSESSMENT_OBJECTIVE_MAP_T3_W01_02_WEEDS.md',
    'ASSESSMENT_OBJECTIVE_MAP_T3_W03_04_CROP_IMPROVEMENT_LEGACY.md',
    'ASSESSMENT_OBJECTIVE_MAP_T3_W05_06_AGRICULTURAL_ECONOMICS_LEGACY.md',
    'ASSESSMENT_OBJECTIVE_MAP_T3_W07_08_FARM_RECORDS_LEGACY.md',
    'ASSESSMENT_OBJECTIVE_MAP_T3_W09_10_ANIMAL_NUTRITION.md',
  ];
  const mapped = new Set();
  for (const file of mapFiles) {
    const map = readFileSync(new URL('../../docs/ss23/sources/nerdc-october-2025/' + file, import.meta.url), 'utf8');
    for (const match of map.matchAll(/^\|\s*((?:SUP-SS2|AG2)-[A-Z0-9-]+)\s*\|/gm)) mapped.add(match[1]);
  }
  const practiceIds = pkg.units.flatMap(unit => unit.practice.map(question => question.id));
  assert.equal(practiceIds.length, 195);
  assert.equal(mapped.size, 195);
  for (const id of practiceIds) assert.ok(mapped.has(id), 'missing assessment disposition for ' + id);
  for (const id of mapped) assert.ok(practiceIds.includes(id), 'assessment map contains unknown item ' + id);
});
