import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const source = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('backend draft controller and service define transactional whole-batch contracts', async () => {
  const controller = await readFile(new URL('../../rag-lab/src/main/java/com/example/raglab/api/EvaluationCaseDraftController.java', import.meta.url), 'utf8');
  const service = await readFile(new URL('../../rag-lab/src/main/java/com/example/raglab/application/EvaluationCaseDraftService.java', import.meta.url), 'utf8');
  assert.match(controller, /@PostMapping\("\/batch\/submit"\)/);
  assert.match(controller, /@PostMapping\("\/batch\/review"\)/);
  assert.match(controller, /@PostMapping\("\/batch\/publish"\)/);
  assert.match(controller, /@RequestParam\(required=false\) Boolean shareOriginContent/);
  assert.match(service, /@Transactional public List<Map<String,Object>> batchSubmit/);
  assert.match(service, /@Transactional public List<Map<String,Object>> batchReview/);
  assert.match(service, /@Transactional public List<Map<String,Object>> batchPublish/);
  assert.match(service, /response\.put\("shareOriginContent",shared\)/);
});

test('seeded chunk sampling and semantic risk diagnostics match current backend implementation', async () => {
  const backend = await readFile(new URL('../../rag-lab/src/main/java/com/example/raglab/application/EvaluationGenerationService.java', import.meta.url), 'utf8');
  const create = await source('src/views/evaluation/EvaluationGenerationCreateView.vue');
  const detail = await source('src/views/evaluation/EvaluationGenerationDetailView.vue');
  assert.match(backend, /seededStratifiedIndexes\(.*request\.seed\(\)/);
  assert.match(backend, /snapshot\.put\("samplingAlgorithmVersion"/);
  assert.match(backend, /snapshot\.put\("seed",request\.seed\(\)\)/);
  assert.match(backend, /"cosineSimilarity"/);
  assert.match(backend, /"riskLevel"/);
  assert.match(create, /stratified source-chunk selection/);
  assert.doesNotMatch(create, /seed.*does not affect|seed.*not used/i);
  assert.match(detail, /Semantic risk diagnostics/);
  assert.match(detail, /NOT_EXECUTED.*no no-match conclusion/);
  assert.match(detail, /effective seed/i);
});

test('API reference sync takes a configurable backend source and preserves frontend-only notes', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'rag-api-reference-'));
  try {
    const sourcePath = join(directory, 'backend.md');
    const destinationPath = join(directory, 'frontend.md');
    await writeFile(sourcePath, '# Backend API\n\nCanonical contract.\n');
    await writeFile(destinationPath, '# Old copy\n\n### Configuration and frontend coordination\nLocal frontend notes.\n');
    const script = new URL('../scripts/sync-api-reference.mjs', import.meta.url);
    const first = spawnSync(process.execPath, [script.pathname, '--source', sourcePath, '--destination', destinationPath], { encoding: 'utf8' });
    assert.equal(first.status, 0, first.stderr);
    let result = await readFile(destinationPath, 'utf8');
    assert.match(result, /Canonical contract/);
    assert.match(result, /Local frontend notes/);
    await writeFile(sourcePath, '# Backend API v2\n\nUpdated canonical contract.\n');
    const second = spawnSync(process.execPath, [script.pathname, '--source', sourcePath, '--destination', destinationPath], { encoding: 'utf8' });
    assert.equal(second.status, 0, second.stderr);
    result = await readFile(destinationPath, 'utf8');
    assert.match(result, /Updated canonical contract/);
    assert.match(result, /Local frontend notes/);
    assert.doesNotMatch(result, /Old copy/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('repository API sync command has no developer-specific absolute path', async () => {
  const pkg = await source('package.json');
  const script = await source('scripts/sync-api-reference.mjs');
  assert.match(pkg, /"sync:api-reference": "node scripts\/sync-api-reference\.mjs"/);
  assert.match(script, /RAG_API_REFERENCE_SOURCE/);
  assert.match(script, /--source/);
  assert.match(script, /--destination/);
  assert.doesNotMatch(script, /\/Users\//);
});
