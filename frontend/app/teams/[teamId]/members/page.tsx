"use client";

// メンバー一覧。幹事は役割変更と退会処理ができる。全員、自分の脱退ができる。

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

import { LoadError, Loading } from "@/components/LoadState";
import { RoleBadge } from "@/components/RoleBadge";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Notice, PageHeader } from "@/components/ui/parts";
import { button, CARD } from "@/components/ui/styles";
import { changeRole, listMembers, removeMember, type Member } from "@/lib/api/members";
import type { Role } from "@/lib/api/teams";
import { useReloadTeam, useSession, useTeam } from "@/lib/contexts";
import { formatDate } from "@/lib/date";
import { useLoad } from "@/lib/use-load";

type Action =
  | { type: "role"; member: Member; role: Role }
  | { type: "remove"; member: Member }
  | { type: "leave"; member: Member };

export default function MembersPage() {
  const router = useRouter();
  const team = useTeam();
  const reloadTeam = useReloadTeam();
  const { user } = useSession();
  const isAdmin = team.role === "admin";

  const [showLeft, setShowLeft] = useState(false);
  const [action, setAction] = useState<Action | null>(null); // 確認中の操作
  const [done, setDone] = useState("");

  const includeLeft = isAdmin && showLeft;
  const { data: members, error, reload } = useLoad(
    useCallback(() => listMembers(team.id, includeLeft), [team.id, includeLeft]),
  );

  const adminCount = members?.filter((m) => m.role === "admin" && !m.left_at).length ?? 0;

  async function runAction() {
    if (!action) return;
    const { member } = action;

    if (action.type === "role") {
      await changeRole(team.id, member.user_id, action.role);
      setDone(`${member.name} さんを${action.role === "admin" ? "幹事" : "選手"}にしました。`);
    } else {
      await removeMember(team.id, member.user_id);
      if (action.type === "leave") {
        router.replace("/teams");
        return;
      }
      setDone(`${member.name} さんを退会させました。`);
    }

    setAction(null);
    reload();
    reloadTeam(); // 自分の役割や人数が変わった場合に反映する
  }

  return (
    <>
      <PageHeader
        title="メンバー"
        description={members && `在籍 ${members.filter((m) => !m.left_at).length} 人`}
        actions={
          isAdmin && (
            <Link href={`/teams/${team.id}/invitations`} className={button()}>
              メンバーを招待
            </Link>
          )
        }
      />

      {done && <Notice>{done}</Notice>}

      {isAdmin && (
        <label className="mb-3 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showLeft}
            onChange={(e) => setShowLeft(e.target.checked)}
            className="size-4 accent-accent"
          />
          退会した人も表示する
        </label>
      )}

      {error ? (
        <LoadError message={error} onRetry={reload} />
      ) : !members ? (
        <Loading />
      ) : (
        <ul className={`${CARD} divide-y divide-line`}>
          {members.map((member) => {
            const isSelf = member.user_id === user.id;
            const isLastAdmin = member.role === "admin" && !member.left_at && adminCount === 1;

            return (
              <li key={member.user_id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className={`min-w-0 flex-1 basis-52 ${member.left_at ? "text-muted" : ""}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="break-all font-medium">{member.name}</span>
                    {isSelf && <span className="text-xs text-muted">(あなた)</span>}
                    {member.left_at ? (
                      <span className="text-xs">{formatDate(member.left_at)} 退会</span>
                    ) : (
                      <RoleBadge role={member.role} />
                    )}
                  </div>
                  <p className="mt-0.5 break-all text-xs text-muted">
                    {formatDate(member.joined_at)} 参加
                    {member.email && ` ・ ${member.email}`}
                  </p>
                  {isLastAdmin && (isSelf || isAdmin) && (
                    <p className="mt-1 text-xs text-muted">
                      幹事が 1 人のため、変更や脱退はできません。先に他の人を幹事にしてください。
                    </p>
                  )}
                </div>

                {!member.left_at && (isAdmin || isSelf) && (
                  <div className="flex flex-wrap gap-2">
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={isLastAdmin}
                        onClick={() =>
                          setAction({
                            type: "role",
                            member,
                            role: member.role === "admin" ? "member" : "admin",
                          })
                        }
                        className={button("secondary", "sm")}
                      >
                        {member.role === "admin" ? "選手にする" : "幹事にする"}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isLastAdmin}
                      onClick={() => setAction({ type: isSelf ? "leave" : "remove", member })}
                      className={button("dangerOutline", "sm")}
                    >
                      {isSelf ? "このチームを脱退する" : "退会させる"}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {action && (
        <ConfirmDialog
          title={
            action.type === "role"
              ? "役割を変更しますか?"
              : action.type === "leave"
                ? "チームを脱退しますか?"
                : "退会させますか?"
          }
          message={
            action.type === "role" ? (
              action.role === "admin" ? (
                `${action.member.name} さんを幹事にします。日程やメンバーの管理ができるようになります。`
              ) : (
                `${action.member.name} さんを選手にします。日程やメンバーの管理ができなくなります。`
              )
            ) : action.type === "leave" ? (
              `「${team.name}」を脱退します。これからの日程の出欠は削除されます。もう一度参加するには招待リンクが必要です。`
            ) : (
              `${action.member.name} さんを退会させます。これからの日程の出欠は削除されます。過去の出欠の記録は残ります。`
            )
          }
          confirmLabel={
            action.type === "role" ? "変更する" : action.type === "leave" ? "脱退する" : "退会させる"
          }
          onConfirm={runAction}
          onClose={() => setAction(null)}
        />
      )}
    </>
  );
}
