import test from 'node:test';
import assert from 'node:assert/strict';
import { appendCheck, emptyHistory, listDaysInWindow } from '../scripts/lib/history.mjs';

test('appendCheck agrège les vérifications par jour', () => {
  let history = emptyHistory('site');
  history = appendCheck(
    history,
    { status: 'up', code: 200, responseTime: 100, checkedAt: '2026-12-20T10:00:00.000Z' },
    new Date('2026-12-20T10:00:00.000Z'),
  );
  history = appendCheck(
    history,
    { status: 'down', code: 503, responseTime: 300, checkedAt: '2026-12-20T10:05:00.000Z' },
    new Date('2026-12-20T10:05:00.000Z'),
  );
  history = appendCheck(
    history,
    { status: 'up', code: 200, responseTime: 200, checkedAt: '2026-12-21T00:00:00.000Z' },
    new Date('2026-12-21T00:00:00.000Z'),
  );

  assert.equal(history.startTime, '2026-12-20T10:00:00.000Z');
  assert.equal(history.checks.length, 3);
  assert.deepEqual(history.daily['2026-12-20'], {
    up: 1,
    degraded: 0,
    down: 1,
    maintenance: 0,
    total: 2,
    ms: 200,
  });
  assert.deepEqual(history.daily['2026-12-21'], {
    up: 1,
    degraded: 0,
    down: 0,
    maintenance: 0,
    total: 1,
    ms: 200,
  });
});

test('listDaysInWindow retourne 90 jours et remonte dans le passé', () => {
  const current = listDaysInWindow('2026-12-20', 90, 0);
  assert.equal(current.days.length, 90);
  assert.equal(current.startKey, '2026-09-22');
  assert.equal(current.endKey, '2026-12-20');
  const previous = listDaysInWindow('2026-12-20', 90, 1);
  assert.equal(previous.endKey, '2026-09-21');
  assert.equal(previous.days.length, 90);
});
