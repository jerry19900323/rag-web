import { http } from '@/utils/http';
import type { PageResult } from '@/api/documents';

const root = '/api/evaluation-policies';
const path = (id: string) => `${root}/${encodeURIComponent(id)}`;
export interface PolicyDimension { dimensionCode: string; evaluatorCode: string; enabled: boolean; required: boolean; weight: number | null; passThreshold: number | null; hardGate: boolean; sortOrder: number | null; configuration: Record<string, unknown> }
export interface PolicyInput { code: string | null; name: string; description: string; overallPassThreshold: number | null; aggregationMode: string; missingMetricPolicy: string; reviewPolicy: string; dimensions: PolicyDimension[]; expectedRevision?: number }
export interface EvaluationPolicy extends PolicyInput { id: string; institutionId: string; ownerId: number; status: string; revision: number; createdAt: string; updatedAt: string }
export interface PolicyTemplate { code: string; name: string; description: string; aggregationMode: string; dimensions: PolicyDimension[] }
export interface DimensionAvailability { dimensionCode: string; status: string; reason: string | null }
export interface PolicyValidation { valid: boolean; dimensions: DimensionAvailability[]; errors: string[] }
export interface EvaluatorCapability { code: string; type: string; version: string; dimensions: string[]; requiredInputs: string[]; configurationSchema: Record<string, string>; requiresModel: boolean; requiredPurpose: string | null; implemented: boolean; unavailableReason: string | null }
export interface DimensionCapability { code: string; name: string; description: string; evaluatorType: string; dataType: string; minimum: number | null; maximum: number | null; normalizedMinimum: number | null; normalizedMaximum: number | null; direction: string; supportsWeight: boolean; supportsThreshold: boolean; supportsHardGate: boolean; requiredInputs: string[]; implemented: boolean; availability: string; unavailableReason: string | null }
export interface PolicyTaskLink { task_id: string; task_name: string; status: string; evaluation_policy_revision: number; created_at: string }
export interface PolicySnapshot { policyId: string; revision: number; snapshot: Record<string, unknown> }
export interface EvaluationModelCapability { purpose: string; status: string; provider?: string; modelId?: string; reason?: string }

export const listPolicies = async (params: { page: number; size: number; query?: string; status?: string }) => (await http.get<PageResult<EvaluationPolicy>>(root, { params })).data;
export const createPolicy = async (body: PolicyInput) => (await http.post<EvaluationPolicy>(root, body)).data;
export const getPolicy = async (id: string) => (await http.get<EvaluationPolicy>(path(id))).data;
export const updatePolicy = async (id: string, body: PolicyInput) => (await http.put<EvaluationPolicy>(path(id), body)).data;
export const deletePolicy = async (id: string) => { await http.delete(path(id)); };
export const copyPolicy = async (id: string, name: string) => (await http.post<EvaluationPolicy>(`${path(id)}/copy`, { name })).data;
export const setPolicyStatus = async (id: string, status: string, expectedRevision: number) => (await http.post<EvaluationPolicy>(`${path(id)}/status`, { status, expectedRevision })).data;
export const validatePolicy = async (id: string) => (await http.post<PolicyValidation>(`${path(id)}/validate`)).data;
export const listPolicyTasks = async (id: string) => (await http.get<PolicyTaskLink[]>(`${path(id)}/tasks`)).data;
export const listPolicyTemplates = async () => (await http.get<PolicyTemplate[]>(`${root}/templates`)).data;
export const createPolicyFromTemplate = async (templateCode: string, name: string) => (await http.post<EvaluationPolicy>(`${root}/from-template`, { templateCode, name })).data;
export const listEvaluatorCapabilities = async () => (await http.get<EvaluatorCapability[]>(`${root}/capabilities/evaluators`)).data;
export const listDimensionCapabilities = async () => (await http.get<DimensionCapability[]>(`${root}/capabilities/dimensions`)).data;
export const getEvaluationModelCapabilities = async () => (await http.get<Record<string, EvaluationModelCapability>>(`${root}/capabilities/models`)).data;
export const getPolicyCompatibility = async (policyId: string, datasetId: string) => (await http.get<PolicyValidation>(`${root}/compatibility`, { params: { policyId, datasetId } })).data;
export const getPolicyTaskSnapshot = async (taskId: string) => (await http.get<PolicySnapshot>(`${root}/task-snapshot/${encodeURIComponent(taskId)}`)).data;
