import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { pageMetadata } from '@/navigation/config';
import { useTabsStore } from '@/stores/tabs';

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue'), meta: { title: 'Sign in', public: true } },
    {
      path: '/',
      component: () => import('@/layouts/AppLayout.vue'),
      children: [
        { path: '', name: 'home', component: () => import('@/views/HomeView.vue'), meta: { title: 'Dashboard' } },
        { path: 'documents', name: 'documents', component: () => import('@/views/documents/DocumentListView.vue'), meta: { title: 'Documents' } },
        { path: 'documents/upload', name: 'document-upload', component: () => import('@/views/documents/DocumentUploadView.vue'), meta: { title: 'Upload document' } },
        { path: 'web-pages/import', name: 'web-page-import', component: () => import('@/views/webPages/WebPageImportView.vue'), meta: { title: 'Import web pages' } },
        { path: 'documents/:documentId', name: 'document-detail', component: () => import('@/views/documents/DocumentDetailView.vue'), meta: { title: 'Document details' } },
        { path: 'search', name: 'search', component: () => import('@/views/SearchView.vue'), meta: { title: 'Search passages' } },
        { path: 'ask', name: 'ask', component: () => import('@/views/AskView.vue'), meta: { title: 'Ask a question' } },
        { path: 'evaluation', redirect: { name: 'evaluation-datasets' } },
        { path: 'evaluation/datasets', name: 'evaluation-datasets', component: () => import('@/views/evaluation/EvaluationDatasetsView.vue'), meta: { title: 'Datasets' } },
        { path: 'evaluation/generation', name: 'evaluation-generation', component: () => import('@/views/evaluation/EvaluationGenerationTasksView.vue'), meta: { title: 'AI Generation' } },
        { path: 'evaluation/generation/new', name: 'evaluation-generation-create', component: () => import('@/views/evaluation/EvaluationGenerationCreateView.vue'), meta: { title: 'New generation task' } },
        { path: 'evaluation/generation/:taskId', name: 'evaluation-generation-detail', component: () => import('@/views/evaluation/EvaluationGenerationDetailView.vue'), meta: { title: 'Generation task details' } },
        { path: 'evaluation/datasets/:datasetId', name: 'evaluation-dataset-detail', component: () => import('@/views/evaluation/EvaluationDatasetDetailView.vue'), meta: { title: 'Evaluation dataset' } },
        { path: 'evaluation/datasets/:datasetId/cases/new', name: 'evaluation-case-new', component: () => import('@/views/evaluation/EvaluationCaseEditorView.vue'), meta: { title: 'New evaluation case' } },
        { path: 'evaluation/datasets/:datasetId/cases/:caseId', name: 'evaluation-case-edit', component: () => import('@/views/evaluation/EvaluationCaseEditorView.vue'), meta: { title: 'Evaluation case' } },
        { path: 'evaluation/policies', name: 'evaluation-policies', component: () => import('@/views/evaluation/EvaluationPoliciesView.vue'), meta: { title: 'Policies' } },
        { path: 'evaluation/policies/new', name: 'evaluation-policy-new', component: () => import('@/views/evaluation/EvaluationPolicyEditorView.vue'), meta: { title: 'New policy' } },
        { path: 'evaluation/policies/:policyId/edit', name: 'evaluation-policy-edit', component: () => import('@/views/evaluation/EvaluationPolicyEditorView.vue'), meta: { title: 'Edit policy' } },
        { path: 'evaluation/policies/:policyId', name: 'evaluation-policy-detail', component: () => import('@/views/evaluation/EvaluationPolicyDetailView.vue'), meta: { title: 'Policy detail' } },
        { path: 'evaluation/tasks', name: 'evaluation-tasks', component: () => import('@/views/evaluation/EvaluationTasksView.vue'), meta: { title: 'Tasks' } },
        { path: 'evaluation/tasks/:taskId', name: 'evaluation-task-detail', component: () => import('@/views/evaluation/EvaluationTaskDetailView.vue'), meta: { title: 'Task detail' } },
        { path: 'evaluation/tasks/:taskId/results/:resultId', name: 'evaluation-result-detail', component: () => import('@/views/evaluation/EvaluationResultDetailView.vue'), meta: { title: 'Turn result' } },
        { path: 'evaluation/reports', name: 'evaluation-reports', component: () => import('@/views/evaluation/EvaluationReportsView.vue'), meta: { title: 'Reports' } },
        { path: 'evaluation/reports/:taskId', name: 'evaluation-report-detail', component: () => import('@/views/evaluation/EvaluationReportDetailView.vue'), meta: { title: 'Report detail' } },
        { path: 'evaluation/reviews', name: 'evaluation-reviews', component: () => import('@/views/evaluation/EvaluationReviewsView.vue'), meta: { title: 'Reviews' } },
        { path: 'evaluation/drafts', name: 'evaluation-drafts', component: () => import('@/views/evaluation/EvaluationDraftsView.vue'), meta: { title: 'Drafts' } },
        { path: 'evaluation/experiments', name: 'evaluation-experiments', component: () => import('@/views/evaluation/EvaluationExperimentsView.vue'), meta: { title: 'Experiments' } },
        { path: 'evaluation/experiments/new', name: 'evaluation-experiment-new', component: () => import('@/views/evaluation/EvaluationExperimentCreateView.vue'), meta: { title: 'New comparison experiment' } },
        { path: 'evaluation/experiments/:comparisonId', name: 'evaluation-experiment-detail', component: () => import('@/views/evaluation/EvaluationExperimentDetailView.vue'), meta: { title: 'Experiment detail' } },
        { path: 'evaluation-datasets', redirect: { name: 'evaluation-datasets' } },
        { path: 'evaluation-datasets/:datasetId', redirect: to => ({ name: 'evaluation-dataset-detail', params: { datasetId: to.params.datasetId } }) },
        { path: 'evaluation-datasets/:datasetId/cases/new', redirect: to => ({ name: 'evaluation-case-new', params: { datasetId: to.params.datasetId } }) },
        { path: 'evaluation-datasets/:datasetId/cases/:caseId', redirect: to => ({ name: 'evaluation-case-edit', params: { datasetId: to.params.datasetId, caseId: to.params.caseId } }) },
        { path: 'account/password', name: 'change-password', component: () => import('@/views/ChangePasswordView.vue'), meta: { title: 'Change password' } },
        { path: 'model-settings', name: 'model-settings', component: () => import('@/views/ModelSettingsView.vue'), meta: { title: 'Model settings', requiresAdmin: true } },
        { path: 'institutions', name: 'institutions', component: () => import('@/views/AdminResourceView.vue'), props: { section: 'institutions' }, meta: { title: 'Institutions', requiresAdmin: true } },
        { path: 'users', name: 'users', component: () => import('@/views/AdminResourceView.vue'), props: { section: 'users' }, meta: { title: 'Users', requiresAdmin: true } },
        { path: 'knowledge-bases', name: 'knowledge-bases', component: () => import('@/views/AdminResourceView.vue'), props: { section: 'bases' }, meta: { title: 'Knowledge bases', requiresAdmin: true } },
        { path: 'organization', redirect: { name: 'institutions' } },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  if (!auth.initialized) await auth.restoreSession();
  if (!to.meta.public && !auth.isAuthenticated) return { name: 'login', query: { redirect: to.fullPath } };
  if (to.meta.requiresAdmin && auth.user?.role !== 'ADMIN') return { name: 'home' };
  const tabState = useTabsStore();
  if (auth.isAuthenticated && tabState.scope && to.name && !tabState.canVisit(String(to.name), to.params)) {
    window.alert('Close a page without unsaved changes before opening another page. The open-page limit is 20.');
    return false;
  }
  if (to.name === 'login' && auth.isAuthenticated) return { name: 'home' };
  return true;
});

router.afterEach((to) => {
  const metadata = pageMetadata[String(to.name || '')];
  document.title = `${metadata?.documentTitle || String(to.meta.title || 'Home')} · RAG Lab`;
});

window.addEventListener('auth:unauthorized', () => {
  const auth = useAuthStore();
  auth.clearSession();
  if (router.currentRoute.value.name !== 'login') {
    void router.replace({ name: 'login', query: { redirect: router.currentRoute.value.fullPath } });
  }
});

export default router;
