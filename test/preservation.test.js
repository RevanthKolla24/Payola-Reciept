import test from 'node:test';
import assert from 'node:assert/strict';
import { createPreservationTracker, createUnsavedWorkGuard } from '../preservation.js';

test('unload guard keeps independent history, manual and receipt dirty sources', () => {
  const target = new EventTarget(), guard = createUnsavedWorkGuard(target);
  const blocked = () => !target.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  assert.equal(blocked(), false);
  guard.set('history', true); guard.set('manual', true); guard.set('receipt', true);
  guard.set('history', false);
  assert.equal(blocked(), true, 'Backing up submitted history does not clear drafts');
  guard.set('manual', false);
  assert.equal(blocked(), true);
  guard.set('receipt', false);
  assert.equal(blocked(), false);
  guard.set('manual', true); guard.set('manual', true); guard.set('manual', false);
  assert.equal(blocked(), false, 'Repeated updates do not leave duplicate handlers');
});

test('sample/empty views never warn and cosmetic repaints preserve backup state', () => {
  const tracker = createPreservationTracker(), records = [];
  tracker.observe(['sample', records], false);
  assert.equal(tracker.unsaved, false);
  tracker.observe(['import', records], false);
  assert.equal(tracker.unsaved, false);
  tracker.observe(['manual', records], true);
  assert.equal(tracker.unsaved, true);
  tracker.downloaded();
  tracker.observe(['manual', records], true);
  assert.equal(tracker.unsaved, false);
});
test('edits during save stay unsaved and cloud deletion preserves independent downloads', () => {
  const tracker = createPreservationTracker();
  tracker.observe(['manual', 10], true);
  const captured = tracker.revision;
  tracker.observe(['manual', 20], true);
  tracker.cloudSaved(captured);
  assert.equal(tracker.unsaved, true);
  tracker.cloudSaved();
  assert.equal(tracker.unsaved, false);
  tracker.clearCloud();
  assert.equal(tracker.unsaved, true);
  tracker.downloaded(); tracker.cloudSaved(); tracker.clearCloud();
  assert.equal(tracker.unsaved, false);
});
test('restores form new identities while rejected/cancelled work leaves the current revision unchanged', () => {
  const tracker = createPreservationTracker(), source = {};
  tracker.observe([source], true); tracker.downloaded();
  const revision = tracker.revision;
  tracker.observe([source], true);
  assert.equal(tracker.revision, revision);
  assert.equal(tracker.unsaved, false);
  tracker.observe([{}], true);
  assert.equal(tracker.unsaved, true);
});