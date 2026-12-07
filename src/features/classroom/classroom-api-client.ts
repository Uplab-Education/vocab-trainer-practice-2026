import { requestJson } from "@/features/api/request-json";
import type { GroupStatistics, StudyGroupView } from "./contract";

/*Course project: the browser side of the ClassroomService. Every call is an HTTP request to the ApiServer*/
export class ClassroomApiClient {
  private readonly baseUrl: string;

  constructor(baseUrl: string = "/api/services/classroom") {
    this.baseUrl = baseUrl;
  }

  getGroups(): Promise<StudyGroupView[]> {
    return this.request<StudyGroupView[]>("GET", "/groups");
  }

  createGroup(name: string): Promise<StudyGroupView> {
    return this.request<StudyGroupView>("POST", "/groups", { name });
  }

  joinGroup(inviteCode: string): Promise<StudyGroupView> {
    return this.request<StudyGroupView>("POST", "/groups/join", { inviteCode });
  }

  async renewInviteCode(groupId: string): Promise<string> {
    const data = await this.request<{ inviteCode: string }>("POST", `${this.groupPath(groupId)}/invite-code`);
    return data.inviteCode;
  }

  async removeStudent(groupId: string, studentId: string): Promise<void> {
    await this.request<null>("DELETE", `${this.groupPath(groupId)}/students/${encodeURIComponent(studentId)}`);
  }

  async shareWordSet(groupId: string, wordSetId: string): Promise<void> {
    await this.request<null>("POST", `${this.groupPath(groupId)}/word-sets`, { wordSetId });
  }

  getGroupStatistics(groupId: string): Promise<GroupStatistics> {
    return this.request<GroupStatistics>("GET", `${this.groupPath(groupId)}/statistics`);
  }

  private groupPath(groupId: string): string {
    return `/groups/${encodeURIComponent(groupId)}`;
  }

  private request<T>(method: string, path: string, body?: unknown): Promise<T> {
    return requestJson<T>(`${this.baseUrl}${path}`, method, body);
  }
}
