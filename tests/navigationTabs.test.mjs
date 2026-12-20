import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TAB_STATE_VERSION, closePlan, keysToClose, latestFallback,
  restoreTabSnapshot, safeEvictionCandidate, sanitizeTabForStorage, tabIdentity,
} from '../src/navigation/tabModel.mjs';
import { buildBreadcrumbTrail } from '../src/navigation/breadcrumbModel.mjs';

const tabs = () => [
  { key: 'home', name: 'home', fixed: true, dirty: false, lastVisited: 1 },
  { key: 'documents', name: 'documents', fixed: false, dirty: false, lastVisited: 2 },
  { key: 'document-detail:documentId=a', name: 'document-detail', fixed: false, dirty: true, lastVisited: 5 },
  { key: 'evaluation-tasks', name: 'evaluation-tasks', fixed: false, dirty: false, lastVisited: 4 },
];

test('fixed pages remain a single identity and query changes do not affect the key', () => {
  assert.equal(tabIdentity('home'), tabIdentity('home', { page: '2' }, []));
  assert.equal(tabIdentity('documents'), tabIdentity('documents', {}, []));
});

test('different dynamic resources and result IDs have isolated identities', () => {
  assert.notEqual(tabIdentity('document-detail', { documentId: 'a' }, ['documentId']), tabIdentity('document-detail', { documentId: 'b' }, ['documentId']));
  assert.notEqual(tabIdentity('evaluation-result-detail', { taskId: 't', resultId: 'r1' }, ['taskId', 'resultId']), tabIdentity('evaluation-result-detail', { taskId: 't', resultId: 'r2' }, ['taskId', 'resultId']));
  assert.notEqual(tabIdentity('evaluation-case-edit', { datasetId: 'd', caseId: 'a' }, ['datasetId', 'caseId']), tabIdentity('evaluation-case-edit', { datasetId: 'd', caseId: 'b' }, ['datasetId', 'caseId']));
});

test('tab identity encoding keeps arbitrary resource IDs stable', () => {
  assert.equal(tabIdentity('detail', { id: 'a/b' }, ['id']), 'detail:id=a%2Fb');
});

test('Close, Others, Left, Right and All never include the pinned Dashboard', () => {
  const current = tabs();
  for (const action of ['close', 'others', 'left', 'right', 'all']) assert.ok(!keysToClose(current, 'document-detail:documentId=a', action).includes('home'));
  assert.deepEqual(keysToClose(current, 'document-detail:documentId=a', 'close'), ['document-detail:documentId=a']);
  assert.deepEqual(keysToClose(current, 'document-detail:documentId=a', 'left'), ['documents']);
  assert.deepEqual(keysToClose(current, 'document-detail:documentId=a', 'right'), ['evaluation-tasks']);
  assert.deepEqual(keysToClose(current, 'document-detail:documentId=a', 'refresh'), []);
});

test('closing current uses the most recently visited survivor; closing another leaves current active', () => {
  const current = tabs();
  const currentPlan = closePlan(current, ['document-detail:documentId=a'], 'document-detail:documentId=a');
  assert.equal(currentPlan.nextKey, 'evaluation-tasks');
  assert.equal(currentPlan.closesCurrent, true);
  const otherPlan = closePlan(current, ['documents'], 'evaluation-tasks');
  assert.equal(otherPlan.nextKey, 'evaluation-tasks');
  assert.equal(otherPlan.closesCurrent, false);
});

test('batch-close plan reports inactive dirty tabs and preserves them for one confirmation', () => {
  const plan = closePlan(tabs(), ['documents', 'document-detail:documentId=a', 'home'], 'evaluation-tasks');
  assert.deepEqual(plan.closing, ['documents', 'document-detail:documentId=a']);
  assert.deepEqual(plan.dirty, ['document-detail:documentId=a']);
  assert.equal(plan.closesCurrent, false);
});

test('Close All keeps Dashboard even when Dashboard is not the context target', () => {
  const plan = closePlan(tabs(), keysToClose(tabs(), 'evaluation-tasks', 'all'), 'evaluation-tasks');
  assert.deepEqual(plan.closing, ['documents', 'document-detail:documentId=a', 'evaluation-tasks']);
  assert.equal(plan.nextKey, 'home');
});

test('Close Others activates the context tab when it survives the batch', () => {
  const current = tabs();
  const plan = closePlan(current, keysToClose(current, 'documents', 'others'), 'evaluation-tasks', 'home', 'documents');
  assert.deepEqual(plan.closing, ['document-detail:documentId=a', 'evaluation-tasks']);
  assert.equal(plan.nextKey, 'documents');
});

test('fallback selects the latest valid survivor and otherwise returns Dashboard', () => {
  assert.equal(latestFallback(tabs(), new Set(['document-detail:documentId=a'])), 'evaluation-tasks');
  assert.equal(latestFallback(tabs(), new Set(['documents', 'document-detail:documentId=a', 'evaluation-tasks'])), 'home');
});

test('tab-cap eviction only chooses the oldest clean inactive non-fixed page', () => {
  assert.equal(safeEvictionCandidate(tabs(), 'evaluation-tasks'), 'documents');
  assert.equal(safeEvictionCandidate(tabs().map(tab => ({ ...tab, dirty: true })), 'evaluation-tasks'), undefined);
  assert.equal(safeEvictionCandidate(tabs().filter(tab => tab.key === 'home'), 'home'), undefined);
});

test('left and right close plans do not disturb a current page outside the selected side', () => {
  const current = tabs();
  const left = closePlan(current, keysToClose(current, 'evaluation-tasks', 'left'), 'evaluation-tasks');
  const right = closePlan(current, keysToClose(current, 'documents', 'right'), 'documents');
  assert.equal(left.nextKey, 'evaluation-tasks');
  assert.equal(left.closesCurrent, false);
  assert.equal(right.nextKey, 'documents');
  assert.equal(right.closesCurrent, false);
});

test('storage sanitizer only persists allowlisted navigation data', () => {
  const stored = sanitizeTabForStorage({ name: 'document-detail', title: 'sensitive title', location: '/documents/a?secret=x', params: { documentId: 'a', private: 'secret' }, query: { tab: 'content', secret: 'value' }, lastVisited: 10 }, { tabParams: ['documentId'], persistQuery: ['tab'] });
  assert.deepEqual(stored, { name: 'document-detail', params: { documentId: 'a' }, query: { tab: 'content' }, lastVisited: 10 });
  assert.equal(JSON.stringify(stored).includes('secret'), false);
});

test('restoration checks version, scope, route permission, required params and allowlists', () => {
  const policies = { 'document-detail': { tabParams: ['documentId'], persistQuery: ['tab'] }, ask: { persistQuery: ['documentId'] } };
  const snapshot = JSON.stringify({ version: TAB_STATE_VERSION, scope: 'u:d:USER', tabs: [
    { name: 'document-detail', params: { documentId: 'doc-1', privateId: 'x' }, query: { tab: 'metadata', secret: 'x' }, lastVisited: 7 },
    { name: 'document-detail', params: { documentId: 'doc-1' }, query: {}, lastVisited: 8 },
    { name: 'document-detail', params: {}, query: {}, lastVisited: 9 },
    { name: 'removed-route', params: {}, query: {} },
    { name: 'ask', params: {}, query: { documentId: 'doc-2', prompt: 'private text' } },
  ] });
  const restored = restoreTabSnapshot(snapshot, 'u:d:USER', policies, name => name !== 'ask');
  assert.deepEqual(restored, [{ name: 'document-detail', params: { documentId: 'doc-1' }, query: { tab: 'metadata' }, lastVisited: 7 }]);
  assert.deepEqual(restoreTabSnapshot(snapshot, 'other-user', policies, () => true), []);
});

test('restoration permits multiple records of one dynamic route but de-duplicates the same resource', () => {
  const policies = { 'document-detail': { tabParams: ['documentId'] } };
  const restored = restoreTabSnapshot(JSON.stringify({ version: TAB_STATE_VERSION, scope: 'scope', tabs: [
    { name: 'document-detail', params: { documentId: 'doc-a' }, lastVisited: 1 },
    { name: 'document-detail', params: { documentId: 'doc-b' }, lastVisited: 2 },
    { name: 'document-detail', params: { documentId: 'doc-a' }, lastVisited: 3 },
  ] }), 'scope', policies, () => true);
  assert.deepEqual(restored.map(item => item.params.documentId), ['doc-a', 'doc-b']);
});

test('corrupt, stale-version and non-array tab storage safely restore empty state', () => {
  assert.deepEqual(restoreTabSnapshot('{', 'scope', {}, () => true), []);
  assert.deepEqual(restoreTabSnapshot(JSON.stringify({ version: 0, scope: 'scope', tabs: [] }), 'scope', {}, () => true), []);
  assert.deepEqual(restoreTabSnapshot(JSON.stringify({ version: TAB_STATE_VERSION, scope: 'scope', tabs: {} }), 'scope', {}, () => true), []);
  assert.deepEqual(restoreTabSnapshot(null, 'scope', {}, () => true), []);
});

test('breadcrumb trail avoids repeated menu parents and carries safe dynamic route params', () => {
  const trail = buildBreadcrumbTrail({ groupLabel: 'Evaluation', menuLabel: 'Tasks', menuRouteName: 'evaluation-tasks', parents: [{ label: 'Tasks', routeName: 'evaluation-tasks' }, { label: 'Task Details', routeName: 'evaluation-task-detail', params: ['taskId'] }], routeParams: { taskId: 'task-7' }, currentLabel: 'Result Details' });
  assert.deepEqual(trail, [
    { label: 'Evaluation' }, { label: 'Task Details', routeName: 'evaluation-task-detail', params: { taskId: 'task-7' } }, { label: 'Result Details' },
  ]);
});

test('breadcrumb does not generate a dynamic link when a required parameter is missing', () => {
  const trail = buildBreadcrumbTrail({ groupLabel: 'Evaluation', menuLabel: 'Datasets', menuRouteName: 'evaluation-datasets', parents: [{ label: 'Datasets' }, { label: 'Dataset Details', routeName: 'evaluation-dataset-detail', params: ['datasetId'] }], routeParams: {}, currentLabel: 'New Case' });
  assert.deepEqual(trail[1], { label: 'Dataset Details' });
  assert.equal(trail.at(-1).label, 'New Case');
});
