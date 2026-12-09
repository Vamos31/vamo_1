"use client";

// 招待リンクの発行・コピー・無効化 (幹事のみ)。

import { useCallback, useState } from "react";

import { LoadError, Loading } from "@/components/LoadState";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { EmptyState, Forbidden, Notice, PageHeader } from "@/components/ui/parts";
import { button, CARD } from "@/components/ui/styles";
import { errorMessage } from "@/lib/api/client";
import {
  createInvitation,
  listInvitations,
  revokeInvitation,
  type Invitation,
} from "@/lib/api/invitations";
import { useTeam } from "@/lib/contexts";
import { formatDateTime } from "@/lib/date";
import { useLoad } from "@/lib/use-load";

const STATUS = {
  active: { label: "有効", style: "border-accent/40 bg-accent-soft text-accent" },
  expired: { label: "期限切れ", style: "border-line text-muted" },
  revoked: { label: "無効化済み", style: "border-line text-muted" },
};

function InviteUrl({ token }: { token: string }) {
  const [message, setMessage] = useState("");
  const url = `${window.location.origin}/invite/${token}`; // 読み込み後にだけ表示するので window が使える

  async function copy(input: HTMLInputElement) {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("コピーしました");
    } catch {
      // http で開いている場合などは自動コピーできないので、選択して手でコピーしてもらう
      input.select();
      setMessage("選択しました。コピーしてください");
    }
  }

  return (
    <form
      className="mt-2"
      onSubmit={(e) => {
        e.preventDefault();
        void copy(e.currentTarget.elements.namedItem("url") as HTMLInputElement);
      }}
    >
      <div className="flex gap-2">
        <input
          name="url"
          readOnly
          value={url}
          aria-label="招待リンクの URL"
          onFocus={(e) => e.target.select()}
          className="min-w-0 flex-1 rounded-md border border-line bg-background px-3 py-1 text-xs"
        />
        <button type="submit" className={button("secondary", "sm")}>
          コピー
        </button>
      </div>
      <p role="status" className="mt-1 text-xs text-accent">
        {message}
      </p>
    </form>
  );
}

function InvitationList() {
  const team = useTeam();
  const { data: invitations, error, reload } = useLoad(
    useCallback(() => listInvitations(team.id), [team.id]),
  );
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [revoking, setRevoking] = useState<Invitation | null>(null);

  async function create() {
    setCreating(true);
    setCreateError("");
    try {
      await createInvitation(team.id);
      reload();
    } catch (e) {
      setCreateError(errorMessage(e));
    } finally {
      setCreating(false);
    }
  }

  return (
    <>
      <PageHeader
        title="招待リンク"
        description="リンクを LINE などで送ると、受け取った人がチームに参加できます。1 つのリンクを複数人が使えます。有効期限は発行から 7 日です。"
        actions={
          <button type="button" onClick={create} disabled={creating} className={button()}>
            {creating ? "発行中..." : "招待リンクを発行"}
          </button>
        }
      />

      {createError && <Notice tone="error">{createError}</Notice>}

      {error ? (
        <LoadError message={error} onRetry={reload} />
      ) : !invitations ? (
        <Loading />
      ) : invitations.length === 0 ? (
        <EmptyState
          title="招待リンクはまだありません"
          description="「招待リンクを発行」を押して、できた URL をメンバーに送ってください。"
        />
      ) : (
        <ul className={`${CARD} divide-y divide-line`}>
          {invitations.map((invitation) => (
            <li key={invitation.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded border px-1.5 py-0.5 text-xs font-medium ${STATUS[invitation.status].style}`}
                >
                  {STATUS[invitation.status].label}
                </span>
                <span className="text-sm">期限 {formatDateTime(invitation.expires_at)}</span>
                {invitation.status === "active" && (
                  <button
                    type="button"
                    onClick={() => setRevoking(invitation)}
                    className={`ml-auto ${button("dangerOutline", "sm")}`}
                  >
                    無効にする
                  </button>
                )}
              </div>
              <p className="mt-1 text-xs text-muted">
                {formatDateTime(invitation.created_at)} に {invitation.created_by.name} さんが発行
              </p>
              {invitation.status === "active" && <InviteUrl token={invitation.token} />}
            </li>
          ))}
        </ul>
      )}

      {revoking && (
        <ConfirmDialog
          title="招待リンクを無効にしますか?"
          message="このリンクからは参加できなくなります。すでに参加した人には影響しません。"
          confirmLabel="無効にする"
          onClose={() => setRevoking(null)}
          onConfirm={async () => {
            await revokeInvitation(team.id, revoking.id);
            setRevoking(null);
            reload();
          }}
        />
      )}
    </>
  );
}

export default function InvitationsPage() {
  return useTeam().role === "admin" ? <InvitationList /> : <Forbidden />;
}
