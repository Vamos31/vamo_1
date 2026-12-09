"use client";

// 招待リンクを開いた人が、チーム名を確認して参加する画面。

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";

import { LoadError, Loading } from "@/components/LoadState";
import { Notice } from "@/components/ui/parts";
import { button, CARD, TEXT_LINK } from "@/components/ui/styles";
import { ApiError, apiFetch, errorMessage } from "@/lib/api/client";
import { acceptInvitation, previewInvitation, type InvitationPreview } from "@/lib/api/invitations";
import type { User } from "@/lib/contexts";
import { useLoad } from "@/lib/use-load";

type State = { user: User; preview: InvitationPreview | null }; // preview が null は使えないリンク

function Card({ children }: { children: ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <div className={`${CARD} w-full max-w-sm p-6 text-center`}>
        <p className="mb-4 text-sm text-muted">チーム運営管理</p>
        {children}
      </div>
    </main>
  );
}

export default function InvitePage() {
  const router = useRouter();
  const { token } = useParams<{ token: string }>();
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState("");

  const { data, error, reload } = useLoad(
    useCallback(async (): Promise<State> => {
      const user = await apiFetch<User>("/me"); // 未ログインならログイン画面へ移動する
      try {
        return { user, preview: await previewInvitation(token) };
      } catch (e) {
        if (e instanceof ApiError && e.status === 410) return { user, preview: null };
        throw e;
      }
    }, [token]),
  );

  async function join() {
    setJoining(true);
    setJoinError("");
    try {
      const { team_id } = await acceptInvitation(token);
      router.push(`/teams/${team_id}`);
    } catch (e) {
      setJoinError(errorMessage(e));
      setJoining(false);
      reload(); // 参加済みや期限切れになっていた場合は、表示を更新する
    }
  }

  // 招待された本人とは違うアカウントでログインしている場合のために、切り替えられるようにする
  async function switchAccount() {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
      router.push(`/login?next=${encodeURIComponent(`/invite/${token}`)}`);
    } catch (e) {
      setJoinError(errorMessage(e));
    }
  }

  if (error) {
    return (
      <Card>
        <LoadError message={error} onRetry={reload} />
      </Card>
    );
  }
  if (!data) {
    return (
      <Card>
        <Loading />
      </Card>
    );
  }

  const { user, preview } = data;

  return (
    <Card>
      {joinError && <Notice tone="error">{joinError}</Notice>}

      {!preview ? (
        <>
          <h1 className="mb-2 text-lg font-bold">この招待リンクは使えません</h1>
          <p className="mb-5 text-sm text-muted">幹事に新しいリンクを依頼してください。</p>
          <Link href="/teams" className={button("secondary")}>
            チーム一覧へ
          </Link>
        </>
      ) : preview.already_member ? (
        <>
          <h1 className="mb-2 break-words text-lg font-bold">{preview.team_name}</h1>
          <p className="mb-5 text-sm">このチームにはすでに参加しています。</p>
          <Link href={`/teams/${preview.team_id}`} className={button()}>
            チームホームへ
          </Link>
        </>
      ) : (
        <>
          <h1 className="mb-5 break-words text-lg font-bold">「{preview.team_name}」に参加しますか?</h1>
          <button type="button" onClick={join} disabled={joining} className={`w-full ${button()}`}>
            {joining ? "参加中..." : "参加する"}
          </button>
        </>
      )}

      <p className="mt-6 text-xs text-muted">
        {user.name} さん ({user.email}) としてログイン中です。
      </p>
      <button type="button" onClick={switchAccount} className={TEXT_LINK}>
        別のアカウントを使う
      </button>
    </Card>
  );
}
