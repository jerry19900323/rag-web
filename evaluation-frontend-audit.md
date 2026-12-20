# Evaluation Frontend Functional and API Consistency Audit

**Audit date:** 2026-12-20  
**Scope:** Read-only inspection of the current frontend worktree. Only this report was added. No business source, configuration, route, test, or API-reference file was changed for this audit.  
**Runtime status:** `NOT_VERIFIED`. Neither `localhost:3100` nor `localhost:8080/actuator/health` accepted a connection. No evaluation data was created or changed and no model/task was started.

## 1. Evidence and method

Inspected the actual Vue Router, navigation metadata, layout, stores, API modules, TypeScript DTOs, evaluation Vue files, components, composables, utility modules, tests, HTTP client, Vite configuration, and the current `dist` directory. The sibling backend workspace is available at `../rag-lab`; controller and service sources were inspected directly, as well as `../rag-lab/docs/decisions/api-reference.md`. This is source/document consistency checking, not a running HTTP integration test.

The root `api-reference.md` is present in the worktree but does not contain the Phase 7 `/api/evaluation-generation` section. The sibling backend API reference does. Therefore Phase 7 is checked against the backend source and sibling backend reference, while this missing section is recorded as a documentation synchronization defect.

Status vocabulary follows the requested rules: `IMPLEMENTED`, `PARTIAL`, `API_ONLY`, `RESERVED`, `MISSING`, `BLOCKED`; runtime state is recorded separately as `VERIFIED`, `NOT_VERIFIED`, `FAILED`, or `NOT_APPLICABLE`.

## 2. M01–M18 completion matrix

| ID | Module | Frontend status | Runtime | Evidence-based finding |
|---|---|---|---|---|
| M01 | Evaluation datasets | IMPLEMENTED | NOT_VERIFIED | List, create/edit, copy, delete, activate/archive/restore, revision-aware edits, case counts, KB scope, JSON/XLSX export, template download, import validation/commit, and source selection are present. No runtime confirmation. |
| M02 | Evaluation cases and shared editor | IMPLEMENTED | NOT_VERIFIED | `EvaluationCaseForm.vue` is used by formal case editor and draft editor. It maps case/turn fields, facts, sources, expected behavior/route, keywords, notes, turn scoring, and ordering. Formal save uses dataset case DTO; draft save uses draft DTO and revision. |
| M03 | Evaluation tasks | IMPLEMENTED | NOT_VERIFIED | Create, dataset/case/policy selection, compatibility check, start, cancel, rerun, delete, progress, result paging, snapshots, and legacy policy-free tasks are wired. |
| M04 | Policies and scoring engine integration | IMPLEMENTED | NOT_VERIFIED | Dynamic evaluator/dimension/model capabilities, templates, create/edit/copy/status/delete, validate, compatibility, task links/snapshot, weights, thresholds, hard gates and revision conflict handling are represented. Backend execution remains unverified. |
| M05 | Embedding semantic scoring | PARTIAL | NOT_VERIFIED | UI consumes capability descriptors and displays semantic dimensions/results where returned. Model purpose is represented in model settings/capability. This is not an independent semantic-scoring configuration UI; unavailable states depend on backend response. |
| M06 | LLM Judge | PARTIAL | NOT_VERIFIED | Judge model capability is surfaced and public structured findings/reasons/conflicts are rendered in result detail. No prompt/internal chain is rendered. Actual inference success and all backend reason variants are not runtime-verified. |
| M07 | Results and turn detail | IMPLEMENTED | NOT_VERIFIED | Turn result list/detail includes actual/reference question-answer context, facts, expected/actual behavior and route, retrieved/context/cited sources, dimensions, scoring and trace diagnostics, usage and review history. |
| M08 | Human result review | PARTIAL | NOT_VERIFIED | Queue is based on `REVIEW_REQUIRED` results for a selected task; result detail can submit PASS/FAIL and show history. There is no backend-provided global review queue endpoint in inspected controller; the UI is task/result filtered rather than a unified queue. |
| M09 | Advanced reports | PARTIAL | NOT_VERIFIED | Summary cards, metric cards, status/failure lists, grouped/dimension/retrieval/performance/model-usage tables, config descriptions, raw JSON foldout, result paging, JSON/XLSX download exist. No chart library or actual chart visualization is present; some analytics sections are displayed as structured values/raw JSON rather than dedicated visual analyses. |
| M10 | Experiments and task comparison | PARTIAL | NOT_VERIFIED | Experiment list/create/detail, compatibility preview, multiple control pairs in summary, quality gate, paged case differences, config-difference endpoint, changed-only filter, and export exist. Detail drawer renders only one `control` alongside baseline, so it does not provide a full side-by-side detail for every control task. |
| M11 | Draft management | PARTIAL | NOT_VERIFIED | List/detail/edit, submit, approve/reject/return, publish, batch review and publish, history, revision and share flag exist. `batchSubmitEvaluationDrafts` is exported but not called by a page; the page's bulk submit path needs verification. Source options can be selected while editing, but dedicated replacement UX for invalid sources and the promised full original-vs-curated side-by-side view are incomplete/limited. |
| M12 | Single/multi-turn chat-to-draft | IMPLEMENTED | NOT_VERIFIED | Chat action opens a three-step dialog, pins conversation ID/request ID, uses eligibility stable request IDs, selects contiguous ranges, previews/revalidates, uses shared case form, defaults reference answers empty, requires explicit copy action and explicit origin-content sharing, creates draft, optionally submits and links to draft. No live SSE/browser regression run was possible. |
| M13 | Failed result to regression draft | IMPLEMENTED | NOT_VERIFIED | Result detail has “Create regression draft”; request contains target dataset, task/result IDs, `includeSuccessful:false`, share flag; UI states original result remains unchanged and duplicate source is idempotent. |
| M14 | AI-generated evaluation cases | IMPLEMENTED | NOT_VERIFIED | AI Generation list/create/detail, capabilities, validate/scope preview, KB/document/chunk selection, rules/budgets, create/start, progress, results/drafts, cancel/retry/copy are present and wired to actual controller routes. |
| M15 | Generation quality, semantic duplicate risk, seed | PARTIAL | NOT_VERIFIED | Exact duplicate and semantic-risk signals/counters/status are presented when returned. Semantic check is capability-gated and described as review-only. Seed is saved, but backend source's current source sampling does not use seed to randomize selected chunks; UI says so. There is no demonstrated seed reproducibility/variation test against a running worker. |
| M16 | Model purposes/model management | IMPLEMENTED | NOT_VERIFIED | Provider, usage-type, connection, provider-model, test, assignment APIs are used. Usage types and provider support come from backend catalogs; EVIDENCE_REVIEW, EVALUATION_JUDGE, EVALUATION_GENERATION, and EMBEDDING are not the sole hardcoded list. Actual backend catalog values were not fetched live. |
| M17 | Permissions, institution isolation, data safety | PARTIAL | NOT_VERIFIED | Router guards ADMIN routes; menu filtering uses role; API calls carry bearer token; draft history API is caller-scoped and source response is backend-filtered by contract; share is opt-in. Institution isolation is primarily server-side and cannot be proven from UI source. Frontend route permissions are coarse role checks; no route-level per-institution/client authorization test was run. |
| M18 | Menu, breadcrumb, tabs, cache | PARTIAL | NOT_VERIFIED | Two-level unified nav, role-filtered menu, route highlights, breadcrumb metadata and Ask-only KeepAlive exist. Tabs are in-memory only, keyed mostly by route name, update ordinary query path on the same tab; there is no sessionStorage restore, user/institution cache isolation, close-other/left/right/all, tab/cache cap, or global protection for unsaved inactive tabs. |

## 3. Actual evaluation routes and pages

There are **19 evaluation route records backed by Vue components**, implemented by **19 routed Vue components** under `src/views/evaluation`. Two additional evaluation Vue components are mounted inside parent pages rather than directly routed. Routes below include hidden detail/create/edit routes; “hidden” means no separate sidebar item, not inaccessible.

| Module | Page / Vue file | URL | Route name | Sidebar ownership | Actual page function / status |
|---|---|---|---|---|---|
| M01 | `src/views/evaluation/EvaluationDatasetsView.vue` | `/evaluation/datasets` | `evaluation-datasets` | Evaluation / Datasets | Dataset search, paging, create/edit modal, copy, delete. IMPLEMENTED. |
| M01/M02 | `src/views/evaluation/EvaluationDatasetDetailView.vue` | `/evaluation/datasets/:datasetId` | `evaluation-dataset-detail` | Datasets (hidden child) | Dataset overview/status, cases and transfer tabs. IMPLEMENTED. |
| M02 | `src/views/evaluation/EvaluationCaseEditorView.vue` | `/evaluation/datasets/:datasetId/cases/new` and `.../cases/:caseId` | `evaluation-case-new`, `evaluation-case-edit` | Datasets | Shared form, source selection, create/edit. IMPLEMENTED. |
| M02 | `src/views/evaluation/EvaluationDatasetCases.vue` | Embedded in dataset detail | — | Datasets | Case filters, paging, batch enable/disable/delete, copy, reorder. IMPLEMENTED as embedded component. |
| M01 | `src/views/evaluation/EvaluationDatasetTransfer.vue` | Embedded in dataset detail | — | Datasets | Import validation/commit, JSON/XLSX export and template. IMPLEMENTED as embedded component. |
| M04 | `src/views/evaluation/EvaluationPoliciesView.vue` | `/evaluation/policies` | `evaluation-policies` | Evaluation / Policies | Policy list, templates, copy, status, delete. IMPLEMENTED. |
| M04 | `src/views/evaluation/EvaluationPolicyEditorView.vue` | `/evaluation/policies/new`, `/evaluation/policies/:policyId/edit` | `evaluation-policy-new`, `evaluation-policy-edit` | Policies (hidden child) | Dynamic structured policy form and validation. IMPLEMENTED. |
| M04 | `src/views/evaluation/EvaluationPolicyDetailView.vue` | `/evaluation/policies/:policyId` | `evaluation-policy-detail` | Policies (hidden child) | Policy detail, validate, associated tasks. IMPLEMENTED. |
| M03 | `src/views/evaluation/EvaluationTasksView.vue` | `/evaluation/tasks` | `evaluation-tasks` | Evaluation / Tasks | Task list/create/start/cancel. IMPLEMENTED. |
| M03/M07 | `src/views/evaluation/EvaluationTaskDetailView.vue` | `/evaluation/tasks/:taskId` | `evaluation-task-detail` | Tasks (hidden child) | Status, polling, snapshot, result list, rerun/delete. IMPLEMENTED. |
| M07/M08/M13 | `src/views/evaluation/EvaluationResultDetailView.vue` | `/evaluation/tasks/:taskId/results/:resultId` | `evaluation-result-detail` | Tasks (hidden child) | Turn detail, dimensions, review history/action, create regression draft. IMPLEMENTED. |
| M09 | `src/views/evaluation/EvaluationReportsView.vue` | `/evaluation/reports` | `evaluation-reports` | Evaluation / Reports | Select/search tasks and open report. IMPLEMENTED. |
| M09 | `src/views/evaluation/EvaluationReportDetailView.vue` | `/evaluation/reports/:taskId` | `evaluation-report-detail` | Reports (hidden child) | Report cards/tables/raw diagnostics/export/results. PARTIAL visualization. |
| M08 | `src/views/evaluation/EvaluationReviewsView.vue` | `/evaluation/reviews` | `evaluation-reviews` | Evaluation / Reviews | Select task and page `REVIEW_REQUIRED` result turns. PARTIAL queue scope. |
| M11 | `src/views/evaluation/EvaluationDraftsView.vue` | `/evaluation/drafts` | `evaluation-drafts` | Evaluation / Drafts | Draft list, editor, review/publish and batch operations. PARTIAL source replacement/side-by-side and batch-submit wrapper. |
| M10 | `src/views/evaluation/EvaluationExperimentsView.vue` | `/evaluation/experiments` | `evaluation-experiments` | Evaluation / Experiments | List, delete, create navigation/export. IMPLEMENTED baseline. |
| M10 | `src/views/evaluation/EvaluationExperimentCreateView.vue` | `/evaluation/experiments/new` | `evaluation-experiment-new` | Experiments (hidden child) | Select baseline/controls, comparability, create. IMPLEMENTED. |
| M10 | `src/views/evaluation/EvaluationExperimentDetailView.vue` | `/evaluation/experiments/:comparisonId` | `evaluation-experiment-detail` | Experiments (hidden child) | Multi-control summary, gate, differences, configuration and export; single-control case detail limitation. PARTIAL. |
| M14/M15 | `src/views/evaluation/EvaluationGenerationTasksView.vue` | `/evaluation/generation` | `evaluation-generation` | Evaluation / AI Generation | Task page, status filter and task actions. IMPLEMENTED. |
| M14/M15 | `src/views/evaluation/EvaluationGenerationCreateView.vue` | `/evaluation/generation/new` | `evaluation-generation-create` | AI Generation (hidden child) | Five-step generation create/validate/preview/start. IMPLEMENTED. |
| M14/M15 | `src/views/evaluation/EvaluationGenerationDetailView.vue` | `/evaluation/generation/:taskId` | `evaluation-generation-detail` | AI Generation (hidden child) | Task progress/results/drafts/config/actions and polling. IMPLEMENTED. |

Reusable/non-routed evaluation components include `src/components/EvaluationCaseForm.vue` and `src/components/EvaluationChatDraftDialog.vue`. There are no missing Vue targets among the evaluation route imports observed in `src/router/index.ts`. Navigation does not add direct menu entries for hidden detail/create pages, as intended.

## 4. API wrapper and call-site inventory

### 4.1 HTTP construction

- `src/utils/http.ts`: Axios `baseURL = VITE_API_BASE_URL || ''`, timeout 150,000 ms; token from `localStorage.rag_access_token`; adds Bearer header; 401 removes token and emits `auth:unauthorized`.
- `vite.config.ts`: dev proxy matches `/api`, target `VITE_API_TARGET || http://localhost:8080`, `changeOrigin:true`; timeout and proxyTimeout use `VITE_CHAT_TIMEOUT_MS` via `chatTimeoutMs`. No `/api` rewrite is configured. Calls use `/api/...`, so no duplicate/missing prefix is introduced by this source configuration.
- Production proxy behavior is outside this repository’s Vite dev proxy and was not inspected. No runtime network request could be made.
- No checked-in `.env*`, Nginx, Docker Compose, Caddy, Netlify, or Vercel proxy/deployment config was found by the workspace filename scan. Source references are limited to `VITE_API_BASE_URL`, `VITE_API_TARGET`, `VITE_PORT`, and `VITE_CHAT_TIMEOUT_MS`; environment values were not printed or inspected.

### 4.2 API groups

The seven evaluation/model API modules contain **104 exported request wrappers**. Counting is by exported method, not distinct endpoint template; the analytics API has two wrappers for download behavior, and the section helper maps one method to six documented section paths.

| Module | Wrapper count | Root | Main request families | Page call sites |
|---|---:|---|---|---|
| `src/api/evaluation.ts` | 23 | `/api/evaluation-datasets` | metadata; datasets; cases; batch/reorder; tags/sources; import/export/template | Dataset list/detail/cases/transfer/editor, task creation, draft/chat dialog, generation create, failed-result draft dataset chooser |
| `src/api/evaluationTasks.ts` | 17 | `/api/evaluation-tasks` | metadata/list/create/detail/snapshot/progress/report/start/cancel/rerun/delete/results/case results/dimensions/reviews | Tasks, task detail, report, result detail, reviews, experiment task selectors |
| `src/api/evaluationPolicies.ts` | 16 | `/api/evaluation-policies` | CRUD/copy/status/validate/templates/capabilities/compatibility/tasks/snapshot | Policies list/editor/detail, task create/detail |
| `src/api/evaluationDrafts.ts` | 15 | `/api/evaluation-case-drafts` | history eligibility/preview/create, result-to-draft, list/get/update/submit/review/publish/batch/history/duplicates | Chat dialog, drafts page, result detail |
| `src/api/evaluationAnalytics.ts` | 11 | `/api/evaluation-analytics` | task report/sections, comparability, comparisons, differences, configuration, exports | Reports, experiments list/create/detail |
| `src/api/evaluationGeneration.ts` | 13 | `/api/evaluation-generation` | capabilities/validate/scope preview/tasks/progress/results/drafts/start/cancel/retry/copy | Generation list/create/detail |
| `src/api/modelSettings.ts` | 9 | `/api/admin` | providers/usage types/connections/models/test/assignments | Model Settings |

### 4.3 Exported API methods without page call sites

| Module | Wrapper | Declared endpoint | Finding |
|---|---|---|---|
| evaluationTasks | `getCaseResults` | `GET /api/evaluation-tasks/{taskId}/cases/{caseResultId}` | API_ONLY; result page uses paged turn-results and individual result instead. |
| evaluationDrafts | `batchSubmitEvaluationDrafts` | `POST /api/evaluation-case-drafts/batch/submit` | API_ONLY; no page call found. Draft list has batch selection/review/publish paths, but this method is not wired. |
| evaluationDrafts | `checkEvaluationDraftDuplicates` | `POST /api/evaluation-case-drafts/duplicates/check` | API_ONLY; chat create preview handles duplicate indication; no direct call found. |
| evaluationAnalytics | `taskAnalytics` | `GET /api/evaluation-analytics/tasks/{taskId}/{dimensions|groups|performance|tokens|retrieval|behavior|failures}` | API_ONLY; current report page reads the aggregate report endpoint instead. |
| evaluationAnalytics | `exportAnalytics` | Dynamic path with `?format=...` | API_ONLY and overlaps `downloadAnalytics`; no call found. |

No wrapper was found whose path obviously has a duplicate `/api` prefix or a missing `/api` prefix relative to the inspected controllers. Detailed request/response notes:

- Dataset, task, policy, draft and generation wrappers use camelCase request properties consistent with inspected Java record/DTO names; some persisted task rows are snake_case and generation UI includes explicit snake/camel accessors.
- Pagination requests use `page` and `size`. Backend `PagedResult` fields are consumed as `items,page,size,totalElements,totalPages` (same frontend `PageResult` contract); source inspection matches the common wrapper shape. Runtime JSON was not captured.
- Policy status sends `{status, expectedRevision}`; dataset lifecycle sends `{expectedRevision}`. Draft revision is query `expectedRevision`; share-origin optional flag is also query string. These align with inspected controllers/API reference.
- History conversion request uses `requestIds` and `scoredRequestIds`, and `includeOriginalContent`; create uses nested `history`, `caseInput`, and `useOriginalAnswersAsReference`, matching the backend source contracts inspected.
- Generation create includes `taskName,description,datasetId,knowledgeBaseIds,documentIds,targetCases,language,questionTypes,difficultyDistribution,multiTurnRatio,maxTurns,allowCrossDocument,includeNoAnswer,includePartial,idempotencyKey,seed,maxModelCalls,maxOutputTokens,maxTokenBudget,chunkRanges,semanticDuplicateCheck`. `chunkRanges` contains `documentId,startChunkIndex,endChunkIndex`. Copy sends only name, idempotency key and seed choice fields. These match the inspected current DTO.
- `src/api/evaluationAnalytics.ts` declares `Record<string, unknown>` for most analytics DTOs, so compile-time field validation is weak. The create comparison input is `Record<string, unknown>` rather than a DTO type. This is a maintainability/type-safety gap, not evidence of a wrong field at runtime.
- `exportAnalytics` and `downloadAnalytics` build dynamic URL strings; the wired pages call `downloadAnalytics` with the documented `/api/evaluation-analytics/.../export` path. No double prefix found in call sites.

## 5. Module-specific findings

### M01–M04: Datasets, cases, tasks and policies

- Dataset list query fields: `page,size,query,status,knowledgeBaseId,createdBy,sort`; detail API includes lifecycle actions and expected revision. Case list supports code/query/difficulty/tag/enabled/multiTurn/behavior/sort. UI covers core CRUD and lifecycle; import/export is a child tab, not a separate route.
- Shared editor is real reuse: the formal editor imports `EvaluationCaseForm`; the drafts page imports the same component. Form converters live in `src/utils/evaluationCaseForm.ts`. Draft-owned state is not intentionally placed in formal case DTO fields.
- Task creation loads active datasets/policies and model capabilities; selected policy compatibility is checked before submit. A task without a policy remains represented as legacy rule scoring.
- Policies load capabilities/templates dynamically. “Available” is capability status from backend, not a hardcoded evaluator readiness flag.

### M05–M10: Scoring, results, reports and experiments

- Scoring dimensions and evaluator descriptors are capability-driven; result details render returned dimension rows and public judge findings. Missing scores generally use `N/A`; measured zero values are preserved in utility tests.
- Report page uses base report and advanced analytics, plus a raw advanced diagnostics foldout. It provides tables/cards, not charts. It has report JSON/XLSX export and paginated result navigation.
- Experiment create supports a baseline and a list of controls and calls comparability before creation. Detail summary iterates pairs. The selected case drawer is structurally singular (`selected.control`), a concrete mismatch with full multi-control side-by-side detail.
- Config-diff utility recursively flattens objects and protects secret-like keys; arrays preserve order unless a stable identity key is recognized. UI exposes changed-only. Runtime comparisons were not tested.

### M11–M15: Draft lifecycle and generation

- Draft page distinguishes reviewable evaluation-case drafts from M08 execution-result review. It has draft CRUD/review/publish endpoints. The backend also exposes batch-submit and duplicate check, but these two wrappers are not called by pages.
- For chat draft sharing, dialog defaults the checkbox false and previews with `includeOriginalContent`; draft save includes the same choice. Draft edit omits `shareOriginContent` when no known value/change is sent. Source availability is rechecked before create. Preview source options do not include original source text; UI explicitly says that.
- Result-to-draft is present on result detail; source relation includes `taskId` and `turnResultId`. The form has no dedicated batch-result-to-draft operation.
- Generation routes/API operations correspond to `EvaluationGenerationController`. List backend supports pagination and status only. The create page gets question type/difficulty/model/limits from capabilities and selects readable KBs/documents using existing document APIs. Detail page reads results/drafts through the generation endpoints and sends draft links to the existing Drafts page.
- Backend source says semantic duplicate detection is risk-only and capability/model constrained; UI does not claim cases are removed. Seed is accepted/stored, but current source sampling is deterministic and does not use seed for randomized selection; so M15 is not a functioning seed-based sampling feature.

### M16–M18: Model settings, security and navigation

- Model settings makes catalog calls to `/api/admin/model-providers`, `/model-usage-types`, `/model-connections`, and `/model-assignments`. Purpose selector is built from `usageTypes` response. `supportedPurposes` filters provider support. No live catalog response was available.
- Auth store persists only token/expiry in localStorage (security caveat: token is client storage as existing design). Evaluation navigation/tab records are not persisted. Router ADMIN guard redirects unauthorized users to home; backend isolation remains authoritative.
- Navigation has five groups; `Settings` contains Institutions and Users. `visibleNavigation` filters ADMIN items; hidden route menu metadata maps detail/editor pages. Breadcrumb uses metadata and route values; its dynamic label branch still uses a few route-name prefix checks.
- AppLayout tab list is a local ref. Tab key is route name (not resource identity), close-one only, current tab URL changes on query changes, Ask gets the sole KeepAlive exception. It does not implement session restoration, multi-tab close controls, cache limits, identity-keyed details or dirty-page global close protection. Existing router `beforeEach` remains for auth/admin; no cross-tab dirty form registry was found.

## 6. Route and test coverage observations

- Root router currently declares 44 route-name occurrences including compatibility redirects; the 19 evaluation pages are listed above. Every listed evaluation route uses a resolvable dynamic import in source. This is compile-verified by the build but not opened in a browser.
- Route names with no direct sidebar item use `hiddenRouteMenu` and page metadata. `evaluation-draft-detail` exists in hidden metadata but there is no named draft detail route: draft detail is rendered inside the `evaluation-drafts` page using query state. This entry is stale metadata, not a missing functional route.
- Tests: **103 passing, 0 failing**. Test files cover chat tracing/SSE, analytics utilities, case mapping/form, evaluation center, chat drafts, draft operations, generation, scoring and model-purpose behavior. Most evaluation tests are Node tests against TypeScript-transpiled utilities/source assertions, not full mounted Vue/browser flows. There is no E2E/browser test dependency in `package.json`.
- No lint script is defined in `package.json`.
- Full `npx vue-tsc --noEmit` passed. Production build passed using `/tmp/rag-web-evaluation-audit-dist` to avoid replacing root `dist`. `git diff --check` passed.
- Current root `dist` includes hashed AI Generation assets and an `index.html`, but it is a checked-in/worktree artifact with many unrelated changes. It is not proof of deployment or current browser use. A fresh build in `/tmp` emitted the same 3,344 transformed modules.

## 7. Backend/API consistency and gaps

### Confirmed against backend source

- Controllers inspected: `EvaluationDatasetController`, `EvaluationTaskController`, `EvaluationPolicyController`, `EvaluationCaseDraftController`, `EvaluationAnalyticsController`, and `EvaluationGenerationController` under `../rag-lab/src/main/java/com/example/raglab/api`.
- Main path roots and verbs used by wrappers match the controller mappings inspected. The full generation request DTO matches the `CreateRequest` record. Generation copy is constrained to backend-supported fields by the current UI.
- Draft history eligibility/preview/create, result conversion, update/revision, review and publish endpoint paths match controller mappings.
- Report and comparison export endpoints are GET with `format`; frontend uses blob requests.

### Documentation synchronization

- Root `api-reference.md`: no Evaluation Generation endpoint section found. Sibling backend `docs/decisions/api-reference.md` includes it (lines around 4944 onward), including status, generation request, seed behavior, semantic duplicate check and copy DTO. The local frontend-facing API doc should be synchronized by its owner in a separate documentation change.
- Since backend source was accessible, this report is not limited to documentation-only comparison. However, all runtime compatibility remains `NOT_VERIFIED`.

### Frontend gaps versus available backend endpoints

1. Batch draft submission endpoint is wrapped but uncalled by the UI (`batchSubmitEvaluationDrafts`).
2. Duplicate check endpoint is wrapped but uncalled directly (`checkEvaluationDraftDuplicates`); current chat conversion uses duplicate signals returned by preview.
3. Analytics granular section endpoints are wrapped by `taskAnalytics` but not used by the report page; aggregate advanced report is used instead.
4. `getCaseResults` and `exportAnalytics` have no page call sites.
5. Experiment detail does not render each control task’s case answer/source/judge/review side-by-side; current case drawer presents only one control object.
6. Advanced report has no charts and doesn’t present a clearly separate visual section for every backend-supported analysis dimension. It preserves much of the backend report in structured rows/raw JSON, but is not a fully visual report.
7. Draft invalid-source replacement is not a distinct workflow, and the page does not provide the requested full source-origin versus curated-standard comparison for all provenance types.
8. Global M08 review queue is task-scoped because backend controller exposes task result review history/actions, not a dedicated all-task queue API.
9. Tabs/cache behavior is incomplete relative to the previous navigation requirements (no persistence/identity isolation/bulk-close/cache cap/global inactive dirty protection).
10. Generated-task list has only status filter because that is what the inspected backend list endpoint accepts; no name sort/search controls should be claimed.

### Frontend calls without corresponding backend API

No wired call was found with a path absent from the inspected controllers. No duplicate/missing `/api` prefix issue was detected. This conclusion is static-source based; live status codes are unavailable because services are stopped/unreachable.

## 8. Runtime and built artifact checks

| Check | Result | Notes |
|---|---|---|
| Frontend `localhost:3100` | NOT_VERIFIED | Connection refused; no service started. |
| Backend `localhost:8080/actuator/health` | NOT_VERIFIED | Connection refused; no service started. |
| 401/403/404/500 observations | NOT_VERIFIED | No HTTP response was obtained. |
| API payload/runtime field mapping | NOT_VERIFIED | Compared source/DTO; no requests sent. |
| `npm test` | VERIFIED | 103 pass, 0 fail. |
| `npx vue-tsc --noEmit` | VERIFIED | Exit 0. |
| `npm run build -- --outDir /tmp/rag-web-evaluation-audit-dist` | VERIFIED | Exit 0; root `dist` not targeted. Bundle-size warning remains. |
| `git diff --check` | VERIFIED | Exit 0. |

## 9. Prioritized follow-up list

### P0 — close correctness/coverage gaps

- Add current Phase 7 Evaluation Generation endpoint/DTO documentation to the frontend-facing `api-reference.md` in a separate authorized documentation change.
- Decide whether `batchSubmitEvaluationDrafts`, draft duplicate-check, granular analytics, case-results and duplicate analytics export wrappers are intended features; wire them or remove only in a separately authorized cleanup after confirming consumers.
- Expand experiment detail case view to select and compare each control against baseline; include sources, dimension/judge/review data only where the API returns them.
- Add component-mounted or E2E checks for real navigation, dialog, forms, polling lifecycle and permissions. Existing tests are mostly unit/source-level.

### P1 — complete product presentation

- Add chart visualizations to report only for real backend series/sample counts; retain table details and N/A semantics.
- Complete draft source invalidation/replacement experience and full provenance-vs-curated content comparison, subject to actual source endpoint fields.
- Clarify review scope and either add a backend all-task queue API or keep the current task-scoped queue label explicit.
- Add the previously specified tab persistence/identity-aware keys/close actions/cache cap/dirty-form coordination only if that navigation requirement is still active.

### P2 — live integration validation

- With user-provided running services and test-only records, verify permissions, pagination envelope, source visibility, generation status transitions, cancellation, retry, duplicate behavior, downloads and browser route refresh. Do not launch a real model or evaluation task unless separately authorized.

## 10. Summary counts

- Routed evaluation Vue components: **19**.
- Additional embedded evaluation components: **2** (`EvaluationDatasetCases`, `EvaluationDatasetTransfer`); shared form/dialog are also reusable components.
- Evaluation/model exported API wrappers audited: **104**.
- Wrappers with no page call site: **5** (`getCaseResults`, `batchSubmitEvaluationDrafts`, `checkEvaluationDraftDuplicates`, `taskAnalytics`, `exportAnalytics`).
- Test result: **103 passed / 0 failed**.
- Runtime/backend HTTP verification: **not performed** because local services were not running.
