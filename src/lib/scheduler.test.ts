import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from './seed';
import { fallbackParseDisruption } from './parser';
import {
  applyProposalToState,
  generateIcsCalendar,
  generateRescueProposal,
  validateAssignment,
  validateWholeTimetable,
} from './scheduler';

test('Demo 1: Patil sir on leave after 11 rescues SY-B DSA with Deshmukh and keeps Room 302', () => {
  const state = createInitialState();
  const parsed = fallbackParseDisruption(
    'Patil sir is on leave after 11.',
    state.currentTimetable,
    state.resources
  );

  assert.equal(parsed.requires_clarification, false);
  assert.equal(parsed.disruption_type, 'teacher_unavailable');
  assert.equal(parsed.resource_name, 'Patil');
  assert.equal(parsed.start_time, '11:00');
  assert.equal(parsed.end_time, '13:00');

  const proposal = generateRescueProposal(state, parsed);
  assert.equal(proposal.affectedClasses.length, 1);
  assert.equal(proposal.resolvedCount, 1);
  assert.equal(proposal.unresolvedCount, 0);
  assert.equal(proposal.allValid, true);

  const resolution = proposal.affectedClasses[0];
  assert.equal(resolution.originalEntry.className, 'SY-B');
  assert.equal(resolution.originalEntry.subject, 'DSA');
  assert.equal(resolution.proposedFaculty, 'Deshmukh');
  assert.equal(resolution.proposedRoom, '302');
  assert.ok(resolution.checks.every((c) => c.passed));

  const { nextState, createdNotifications, record } = applyProposalToState(state, proposal);
  assert.equal(nextState.version, 2);
  assert.equal(record.status, 'resolved');

  const updatedEntry = nextState.currentTimetable.find((e) => e.id === 'tt-syb-dsa-11');
  assert.equal(updatedEntry?.faculty, 'Deshmukh');
  assert.equal(updatedEntry?.room, '302');
  assert.equal(updatedEntry?.status, 'rescued');
  assert.equal(updatedEntry?.originalFaculty, 'Patil');

  const studentNotice = createdNotifications.find((n) => n.audience === 'students');
  assert.ok(studentNotice);
  assert.ok(studentNotice.message.includes('SY-B'));
  assert.ok(studentNotice.message.includes('DSA'));
  assert.ok(studentNotice.message.includes('Deshmukh'));
  assert.ok(studentNotice.message.includes('Room 302'));
});

test('Demo 2: Sequential Lab 2 failure preserves Demo 1 rescue and honestly reports no valid replacement', () => {
  const initialState = createInitialState();

  // Apply Demo 1 first
  const parsed1 = fallbackParseDisruption(
    'Patil sir is on leave after 11.',
    initialState.currentTimetable,
    initialState.resources
  );
  const proposal1 = generateRescueProposal(initialState, parsed1);
  const { nextState: stateAfterDemo1 } = applyProposalToState(initialState, proposal1);

  // Now run Demo 2 against the ALREADY UPDATED timetable (v2)
  const parsed2 = fallbackParseDisruption(
    'Lab 2 PCs are down today.',
    stateAfterDemo1.currentTimetable,
    stateAfterDemo1.resources
  );
  assert.equal(parsed2.requires_clarification, false);
  assert.equal(parsed2.disruption_type, 'equipment_failure');
  assert.equal(parsed2.resource_name, 'Lab 2');
  assert.equal(parsed2.start_time, '10:00');
  assert.equal(parsed2.end_time, '13:00');

  const proposal2 = generateRescueProposal(stateAfterDemo1, parsed2);
  assert.equal(proposal2.baseVersion, 2);
  assert.equal(proposal2.affectedClasses.length, 1);
  assert.equal(proposal2.resolvedCount, 0);
  assert.equal(proposal2.unresolvedCount, 1);
  assert.equal(proposal2.allValid, false);

  // Verify Demo 1 change was preserved during re-evaluation
  assert.equal(proposal2.preservedEarlierChanges.length, 1);
  assert.ok(proposal2.preservedEarlierChanges[0].summary.includes('Deshmukh'));

  const res = proposal2.affectedClasses[0];
  assert.equal(res.originalEntry.className, 'SY-A');
  assert.equal(res.originalEntry.subject, 'DBMS Lab');
  assert.equal(res.status, 'unresolved');
  assert.equal(res.proposedFaculty, null);
  assert.equal(res.proposedRoom, null);

  const combinedFailures = res.failureReasons.join(' ');
  assert.ok(combinedFailures.includes('Lab 1'));
  assert.ok(combinedFailures.includes('Room 303'));
  assert.ok(combinedFailures.includes('Kulkarni'));
});

test('Demo 3: Room 302 unavailable 12 to 1 moves SY-B Maths to Room 303 keeping Joshi', () => {
  const state = createInitialState();
  const parsed = fallbackParseDisruption(
    'Room 302 is unavailable from 12 to 1.',
    state.currentTimetable,
    state.resources
  );
  assert.equal(parsed.disruption_type, 'room_unavailable');
  assert.equal(parsed.resource_name, '302');
  assert.equal(parsed.start_time, '12:00');
  assert.equal(parsed.end_time, '13:00');

  const proposal = generateRescueProposal(state, parsed);
  assert.equal(proposal.resolvedCount, 1);
  assert.equal(proposal.affectedClasses[0].proposedRoom, '303');
  assert.equal(proposal.affectedClasses[0].proposedFaculty, 'Joshi');
});

test('Demo 4: Kulkarni unavailable from 12 onwards has zero affected classes', () => {
  const state = createInitialState();
  const parsed = fallbackParseDisruption(
    'Kulkarni sir is unavailable from 12 onwards.',
    state.currentTimetable,
    state.resources
  );
  assert.equal(parsed.disruption_type, 'teacher_unavailable');
  assert.equal(parsed.resource_name, 'Kulkarni');
  assert.equal(parsed.start_time, '12:00');
  assert.equal(parsed.end_time, '13:00');

  const proposal = generateRescueProposal(state, parsed);
  assert.equal(proposal.affectedClasses.length, 0);
  assert.equal(proposal.allValid, true);
});

test('Ambiguous input triggers clarification question instead of guessing', () => {
  const state = createInitialState();
  const parsed = fallbackParseDisruption(
    'There is a problem with one of the classes',
    state.currentTimetable,
    state.resources
  );
  assert.equal(parsed.requires_clarification, true);
  assert.ok(parsed.clarification_question && parsed.clarification_question.length > 10);
});

test('Deterministic validator rejects non-lab room for lab session', () => {
  const state = createInitialState();
  const labEntry = state.currentTimetable.find((e) => e.id === 'tt-sya-dbmslab-11')!;
  const checks = validateAssignment({
    entry: labEntry,
    candidateFaculty: 'Kulkarni',
    candidateRoom: '303',
    timetable: state.currentTimetable,
    resources: state.resources,
    restrictions: [],
    keepOriginalFaculty: true,
    keepOriginalRoom: false,
  });

  const labCheck = checks.find((c) => c.id === 'lab_requirement');
  assert.equal(labCheck?.passed, false);
});

test('Whole timetable validation passes initial schedule and generates valid ICS output', () => {
  const state = createInitialState();
  const checks = validateWholeTimetable(state.currentTimetable, state.resources, []);
  assert.ok(checks.every((c) => c.passed));

  const ics = generateIcsCalendar(state.currentTimetable, 'RSCOE');
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('SUMMARY:SY-B - DSA'));
  assert.ok(ics.includes('END:VCALENDAR'));
});
