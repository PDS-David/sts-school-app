import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ADMIN_ONLY_PROMOTION_NOTE, availableActions, decisionLabel, promotionClassOptions, resolveSelectedClass, studentsInClass } from '../../mobile/src/utils/promotionClasses.ts';

test('promotion class options are normalized and de-duplicated from approved server results', () => {
  assert.deepEqual(promotionClassOptions(['Primary 2']), ['Primary 2']);
  assert.deepEqual(promotionClassOptions([' Primary 2 ', 'Primary 2', 'Primary 4', '']), ['Primary 2', 'Primary 4']);
});

test('no approved class-teacher classes means no promotion options', () => {
  assert.deepEqual(promotionClassOptions([]), []);
  assert.deepEqual(promotionClassOptions(null), []);
  assert.deepEqual(promotionClassOptions(undefined), []);
});

test('promotion screen loads class options from approved class-teacher scope, never legacy claims', () => {
  const screen = readFileSync('mobile/src/screens/PromoteStudentsScreen.tsx', 'utf8');
  assert.match(screen, /api\.get\('\/academic\/classes', \{ params: \{ scope: 'attendance' \} \}\)/);
  assert.doesNotMatch(screen, /user\?\.(?:assigned_class|assigned_class_names)/);
  assert.match(screen, /Retry approved classes/);
});

test('a single class is selected automatically; several require an explicit choice', () => {
  assert.equal(resolveSelectedClass(['Primary 2'], null), 'Primary 2');
  assert.equal(resolveSelectedClass(['Primary 2', 'Primary 4'], null), null);
  assert.equal(resolveSelectedClass(['Primary 2', 'Primary 4'], 'Primary 4'), 'Primary 4');
  assert.equal(resolveSelectedClass(['Primary 2', 'Primary 4'], 'Primary 3'), null, 'an unassigned class can never be selected');
});

test('only students of the selected class are listed', () => {
  const rows = [
    { id: 'a', class_name: 'Primary 2' },
    { id: 'b', class_name: 'Primary 4' },
    { id: 'c', class_name: 'Primary 2' },
  ];
  assert.deepEqual(studentsInClass(rows, 'Primary 2').map(r => r.id), ['a', 'c']);
  assert.deepEqual(studentsInClass(rows, 'Primary 4').map(r => r.id), ['b']);
  assert.deepEqual(studentsInClass(rows, null), []);
});

test('promotion screen wires the class selector to the roster request and every decision', () => {
  const screen = readFileSync('mobile/src/screens/PromoteStudentsScreen.tsx', 'utf8');
  assert.match(screen, /api\.get\('\/students', \{ params: \{ class_name: selectedClass \} \}\)/, 'roster is requested per selected class');
  assert.match(screen, /\{ action, expected_class_name: selectedClass \}/, 'each decision names the selected class');
  assert.match(screen, /Select a class/);
  const chooseClass = screen.slice(screen.indexOf('const chooseClass'), screen.indexOf('const fetchRoster'));
  for (const reset of ['setConfirm(null)', 'setInfo(null)', 'setStudents([])', 'setPickedClass(className)']) {
    assert.ok(chooseClass.includes(reset), `switching class must reset state via ${reset}`);
  }
  assert.match(screen, /action: 'demote'/, 'teacher screen exposes demotion as a progression decision');
  assert.ok(!/action: ['"]reinstate['"]/.test(screen), 'teacher screen never offers reinstatement');
});

test('an undecided student gets promote, retain, demote and remove when the previous class exists', () => {
  assert.deepEqual(availableActions({}), ['retain', 'promote', 'remove']);
  assert.deepEqual(availableActions({ can_demote: true }), ['retain', 'promote', 'demote', 'remove']);
  assert.deepEqual(availableActions({ roster_decision: null, can_demote: true }), ['retain', 'promote', 'demote', 'remove']);
  assert.equal(decisionLabel(null), null);
  assert.equal(decisionLabel('something-new'), null, 'an unknown value is treated as undecided, never as a label');
});

test('every student can be promoted, demoted or retained again, whatever was decided before', () => {
  for (const decision of ['promote', 'demote', 'promoted_in']) {
    assert.deepEqual(availableActions({ roster_decision: decision, can_demote: true }), ['retain', 'promote', 'demote'], `just ${decision}: all three movements stay open`);
    assert.deepEqual(availableActions({ roster_decision: decision }), ['retain', 'promote'], `${decision} without a previous class`);
    assert.ok(decisionLabel(decision), `${decision} has a label`);
  }
  assert.deepEqual(availableActions({ roster_decision: 'retain', can_demote: true }), ['promote', 'demote'], 'a retained student can still be promoted or demoted');
  assert.deepEqual(availableActions({ roster_decision: 'promote', admin_only_promotion: true, can_demote: true }), ['retain', 'demote']);
  assert.deepEqual(availableActions({ roster_decision: 'remove', can_demote: true }), [], 'a removed student is off the roster');
  assert.ok(decisionLabel('remove'));
});

test('promotion into another school is never offered to the teacher but retain and remove are', () => {
  assert.deepEqual(availableActions({ admin_only_promotion: true }), ['retain', 'remove']);
  assert.deepEqual(availableActions({ admin_only_promotion: true, can_demote: true }), ['retain', 'demote', 'remove']);
  assert.match(ADMIN_ONLY_PROMOTION_NOTE, /administrator/);
});

test('promotion screen keeps a retained student visible, marks the decision and offers undo only for own removals', () => {
  const screen = readFileSync('mobile/src/screens/PromoteStudentsScreen.tsx', 'utf8');
  assert.match(screen, /roster_decision: 'retain'/, 'retain marks the row instead of hiding it');
  assert.match(screen, /availableActions\(student\)/, 'buttons come from the shared helper');
  assert.match(screen, /api\.get\('\/students\/report-roster\/my-removals'/, 'undoable removals come from the teacher-scoped endpoint');
  assert.ok(!screen.includes("'/students/report-roster/removed'"), 'the administrator removed list is never requested');
  assert.match(screen, /\{ action: 'undo_remove', expected_class_name: selectedClass \}/, 'undo names the selected class');
  const chooseClass = screen.slice(screen.indexOf('const chooseClass'), screen.indexOf('const fetchRoster'));
  for (const reset of ['setConfirmUndo(null)', 'setRemoved([])']) {
    assert.ok(chooseClass.includes(reset), `switching class must reset ${reset}`);
  }
});
