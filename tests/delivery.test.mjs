/** Run with Node 22.7+ using node --test tests/delivery.test.mjs. No network or model. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspectBatch, replay, retest } from '../frontend/delivery.js';

const cases = JSON.parse(readFileSync(new URL('../frontend/cases.json', import.meta.url), 'utf8'));
const sample = (id) => cases.find((item) => item.id === id);

test('Out-of-order results return to their original SKU', () => {
  const run = replay(cases, 'shuffled');
  assert.deepEqual(
    run.task.results.map((r) => r.index),
    [2, 1],
  );
  assert.deepEqual(
    run.check.queue.map((r) => r.sku),
    ['coffee-01', 'garden-02'],
  );
  assert.deepEqual(
    run.check.queue.map((r) => r.suggested_file),
    ['images/CS02b.jpg', 'images/CS05b.jpg'],
  );
});

test('All four combinations of input order use the public results for that order', () => {
  for (const flipped of [
    [false, false],
    [true, false],
    [false, true],
    [true, true],
  ]) {
    const { catalog, task, check } = replay(cases, 'shuffled', flipped);
    for (const i of [0, 1]) {
      const original = sample(i === 0 ? 'CS02' : 'CS05');
      const result = flipped[i] ? original.reverse : original;
      const row = task.results.find((r) => r.index === i + 1);
      assert.equal(row.probability_a, result.probability_a);
      assert.equal(row.probability_b, result.probability_b);
      assert.equal(row.winner, result.winner);
      assert.equal(catalog[i].image_a, flipped[i] ? original.image_b : original.image_a);
      assert.equal(check.queue[i].suggested_file, original.image_b);
    }
  }
});

for (const fault of ['duplicate', 'missing', 'mismatch']) {
  test(fault + ' blocks all files until the original batch is checked again', () => {
    const before = replay(cases, fault, [true, false]);
    const evidence = JSON.stringify(before);
    assert.equal(before.check.state, 'blocked');
    assert.deepEqual(before.check.queue, []);
    const after = retest(cases, before);
    assert.equal(JSON.stringify(before), evidence);
    assert.equal(after.task.task_id, before.taskId);
    assert.equal(after.check.state, 'matched');
    assert.equal(after.check.queue.length, 2);
    assert.equal(after.check.queue[0].winner, sample('CS02').reverse.winner);
  });
}

test('Only the failed item gets a new task. Both task IDs survive in the combined queue', () => {
  const before = replay(cases, 'partial', [true, true]);
  assert.equal(before.check.state, 'partial');
  assert.equal(before.check.queue[0].code, 'CS504');
  assert.ok(!('suggested_file' in before.check.queue[0]));
  const after = retest(cases, before);
  assert.equal(after.task.total, 1);
  assert.equal(after.catalog[0].sku, 'coffee-01');
  assert.notEqual(after.task.task_id, before.taskId);
  assert.equal(after.check.queue[0].task_id, after.taskId);
  assert.equal(after.check.queue[0].suggested_file, 'images/CS02b.jpg');
  assert.deepEqual(after.check.queue[1], before.check.queue[1]);
});

test('Invalid task totals, indices, outcomes and incomplete batches release no partial recommendations', () => {
  const { catalog, taskId, task } = replay(cases, 'shuffled');
  for (const patch of [
    { total: 1 },
    { failed: -1 },
    { total: '2' },
    { success: 1.5 },
    { status: 'running' },
    { failed: 1, success: 1 },
    { results: null },
  ]) {
    assert.equal(inspectBatch(taskId, catalog, { ...task, ...patch }).state, 'blocked');
  }
  for (const patch of [
    { winner: 'X' },
    { status: 'failed', code: '' },
    { status: 'pending' },
    { index: 0 },
    { index: true },
    { index: 3 },
    { index: 1.2 },
    { index: '1' },
    { code: 'invalid' },
  ]) {
    const altered = { ...task, results: [task.results[0], { ...task.results[1], ...patch }] };
    const out = inspectBatch(taskId, catalog, altered);
    assert.equal(out.state, 'blocked');
    assert.deepEqual(out.queue, []);
  }
});

test('A synthetic tie triggers review without suggesting a file', () => {
  const catalog = [{ sku: 'test', image_a: 'test-a', image_b: 'test-b' }];
  const task = {
    task_id: 'test',
    status: 'done',
    total: 1,
    success: 1,
    failed: 0,
    results: [{ index: 1, status: 'ok', winner: 'tie' }],
  };
  const { queue } = inspectBatch('test', catalog, task);
  assert.equal(queue[0].winner, 'tie');
  assert.ok(!('suggested_file' in queue[0]));
});
