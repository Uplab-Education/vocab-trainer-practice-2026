"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ApiError } from "@/features/api/request-json";
import { ClassroomApiClient } from "@/features/classroom/classroom-api-client";
import type { GroupStatistics, StudyGroupView } from "@/features/classroom/contract";

export type ShareableWordSet = { id: string; title: string };

const api = new ClassroomApiClient();

const inputClasses =
  "min-h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-400";

/*An ApiError carries the server's message; anything else (a network failure) gets a general one*/
function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  return "The server could not be reached. Check the connection and try again.";
}

export function GroupsClient({ isTeacher, shareableWordSets }: { isTeacher: boolean; shareableWordSets: ShareableWordSet[] }) {
  const [groups, setGroups] = useState<StudyGroupView[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setGroups(await api.getGroups());
  }, []);

  useEffect(() => {
    let active = true;
    api.getGroups().then(
      (loaded) => {
        if (active) {
          setGroups(loaded);
        }
      },
      (failed) => {
        if (active) {
          setError(errorText(failed));
        }
      }
    );
    return () => {
      active = false;
    };
  }, []);

  /*Runs one call to the ApiServer, shows its error and refreshes the list*/
  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      setError(null);
      try {
        await action();
        await reload();
        return true;
      } catch (caught) {
        setError(errorText(caught));
        return false;
      }
    },
    [reload]
  );

  async function submitName(event: FormEvent) {
    event.preventDefault();
    const ok = await run(() => (isTeacher ? api.createGroup(name) : api.joinGroup(name)));
    if (ok) {
      setName("");
    }
  }

  return (
    <div className="mt-8 space-y-6">
      <form onSubmit={submitName} className="flex flex-wrap items-center gap-3">
        <input
          className={inputClasses}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={isTeacher ? "Group name" : "Invite code"}
          required
        />
        <Button type="submit">{isTeacher ? "Create group" : "Join group"}</Button>
      </form>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      {groups === null ? (
        error ? null : <p className="text-sm text-slate-500">Loading groups...</p>
      ) : groups.length === 0 ? (
        <EmptyState
          title="No groups yet"
          description={isTeacher ? "Create the first group for your students." : "Ask your teacher for an invite code."}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {groups.map((group) =>
            isTeacher ? (
              <TeacherGroupCard
                key={group.id}
                group={group}
                shareableWordSets={shareableWordSets}
                run={run}
              />
            ) : (
              <StudentGroupCard key={group.id} group={group} />
            )
          )}
        </div>
      )}
    </div>
  );
}

function StudentGroupCard({ group }: { group: StudyGroupView }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h3 className="text-lg font-bold text-slate-900">{group.name}</h3>
      <p className="mt-1 text-sm text-slate-500">
        {group.sharedWordSetIds.length} shared word sets, find them on the Word sets page
      </p>
    </div>
  );
}

function TeacherGroupCard({
  group,
  shareableWordSets,
  run,
}: {
  group: StudyGroupView;
  shareableWordSets: ShareableWordSet[];
  run: (action: () => Promise<unknown>) => Promise<boolean>;
}) {
  const [wordSetId, setWordSetId] = useState("");
  const [statistics, setStatistics] = useState<GroupStatistics | null>(null);

  const notShared = shareableWordSets.filter((set) => !group.sharedWordSetIds.includes(set.id));
  /*Only sets the teacher may see are named: a set made private by another teacher after sharing is left out*/
  const sharedTitles = shareableWordSets.filter((set) => group.sharedWordSetIds.includes(set.id)).map((set) => set.title);

  async function loadStatistics() {
    await run(async () => setStatistics(await api.getGroupStatistics(group.id)));
  }

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900">{group.name}</h3>
          <p className="mt-1 text-sm text-slate-500">{group.studentCount} students</p>
        </div>
        <div className="text-right">
          <p className="font-mono text-lg font-semibold text-slate-900">{group.inviteCode}</p>
          <Button variant="ghost" onClick={() => run(() => api.renewInviteCode(group.id))}>
            Renew code
          </Button>
        </div>
      </div>

      <div>
        <p className="text-sm font-medium text-slate-700">Shared word sets</p>
        <p className="text-sm text-slate-500">
          {sharedTitles.length === 0 ? "None yet" : sharedTitles.join(", ")}
        </p>
        {notShared.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-2">
            <select className={inputClasses} value={wordSetId} onChange={(event) => setWordSetId(event.target.value)}>
              <option value="">Choose a word set</option>
              {notShared.map((set) => (
                <option key={set.id} value={set.id}>
                  {set.title}
                </option>
              ))}
            </select>
            <Button
              variant="secondary"
              disabled={wordSetId === ""}
              onClick={async () => {
                if (await run(() => api.shareWordSet(group.id, wordSetId))) {
                  setWordSetId("");
                }
              }}
            >
              Share
            </Button>
          </div>
        ) : null}
      </div>

      <div>
        <Button variant="secondary" onClick={loadStatistics}>
          {statistics ? "Refresh statistics" : "Show statistics"}
        </Button>
        {statistics ? (
          <div className="mt-3 space-y-2">
            <p className="text-sm text-slate-600">Group accuracy: {statistics.accuracy}%</p>
            {statistics.students.length === 0 ? (
              <p className="text-sm text-slate-500">No students yet</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="text-slate-500">
                  <tr>
                    <th className="py-1">Student</th>
                    <th className="py-1">Answers</th>
                    <th className="py-1">Accuracy</th>
                    <th className="py-1" />
                  </tr>
                </thead>
                <tbody>
                  {statistics.students.map((student) => (
                    <tr key={student.studentId} className="border-t border-slate-100">
                      <td className="py-1">{student.name}</td>
                      <td className="py-1">{student.answered}</td>
                      <td className="py-1">{student.accuracy}%</td>
                      <td className="py-1 text-right">
                        <Button
                          variant="ghost"
                          onClick={() =>
                            run(async () => {
                              await api.removeStudent(group.id, student.studentId);
                              setStatistics(await api.getGroupStatistics(group.id));
                            })
                          }
                        >
                          Remove
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
