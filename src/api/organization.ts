import { http } from '@/utils/http';

export type Status = 'ACTIVE' | 'DISABLED';
export type Role = 'USER' | 'ADMIN';
export interface Department { departmentId: string; name: string; status: Status; createdAt: string; updatedAt: string }
export interface ManagedUser { userId: number; username: string; displayName: string; status: Status; role: Role; departmentId: string | null; accountSource: string; createdAt: string; updatedAt: string }
export interface KnowledgeBase { knowledgeBaseId: string; name: string; description: string; companyReadable: boolean; legacyReviewRequired: boolean; readDepartmentIds: string[]; maintainDepartmentIds: string[]; canRead: boolean; canMaintain: boolean; canManageAuthorization: boolean; createdAt: string; updatedAt: string }

export const listDepartments = async () => (await http.get<Department[]>('/api/departments')).data;
export const createDepartment = async (name: string) => (await http.post<Department>('/api/departments', { name })).data;
export const updateDepartment = async (id: string, name: string, status: Status) => (await http.put<Department>(`/api/departments/${id}`, { name, status })).data;
export const deleteDepartment = async (id: string) => { await http.delete(`/api/departments/${id}`); };
export const listUsers = async () => (await http.get<ManagedUser[]>('/api/admin/users')).data;
export const createUser = async (body: { username: string; displayName: string; password: string; role: Role; departmentId: string | null }) => (await http.post<ManagedUser>('/api/admin/users', body)).data;
export const updateUser = async (id: number, displayName: string, role: Role) => (await http.put<ManagedUser>(`/api/admin/users/${id}`, { displayName, role })).data;
export const updateUserStatus = async (id: number, status: Status) => (await http.put<ManagedUser>(`/api/admin/users/${id}/status`, { status })).data;
export const assignDepartment = async (id: number, departmentId: string | null) => (await http.put<ManagedUser>(`/api/admin/users/${id}/department`, { departmentId })).data;
export const resetUserPassword = async (id: number, password: string) => { await http.post(`/api/admin/users/${id}/password/reset`, { password }); };
export const listKnowledgeBases = async () => (await http.get<KnowledgeBase[]>('/api/knowledge-bases')).data;
export const getKnowledgeBase = async (id: string) => (await http.get<KnowledgeBase>(`/api/knowledge-bases/${id}`)).data;
export interface KnowledgeBaseInput { name: string; description: string; companyReadable: boolean; legacyReviewRequired: boolean; readDepartmentIds: string[]; maintainDepartmentIds: string[] }
export const createKnowledgeBase = async (body: KnowledgeBaseInput) => (await http.post<KnowledgeBase>('/api/knowledge-bases', body)).data;
export const updateKnowledgeBase = async (id: string, body: KnowledgeBaseInput) => (await http.put<KnowledgeBase>(`/api/knowledge-bases/${id}`, body)).data;
export const deleteKnowledgeBase = async (id: string) => { await http.delete(`/api/knowledge-bases/${id}`); };
export const updateKnowledgeBaseAuthorization = async (id: string, body: { companyReadable: boolean; readDepartmentIds: string[]; maintainDepartmentIds: string[] }) => (await http.put<KnowledgeBase>(`/api/knowledge-bases/${id}/authorization`, body)).data;
