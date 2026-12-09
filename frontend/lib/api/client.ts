// バックエンド API を呼び出すための共通処理。画面はここの apiFetch を使う。

// バックエンドの URL。docker-compose.yml の environment で指定している
const BASE_URL = process.env.NEXT_PUBLIC_BACKEND_HOST ?? "http://localhost:8000";

// 入力エラー (422) のときの、項目ごとのエラー
export type FieldError = {
  field: string;
  message: string;
};

// バックエンドが返すエラーの形 (backend/app/errors.py と対応)
type ErrorBody = {
  error: {
    code: string;
    message: string;
    details: FieldError[] | null;
  };
};

// API 呼び出しに失敗したときに投げるエラー
export class ApiError extends Error {
  status: number;
  code: string;
  details: FieldError[] | null;

  constructor(status: number, code: string, message: string, details: FieldError[] | null = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// 画面に出すエラー文
export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : "エラーが発生しました";
}

type Options = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
};

export async function apiFetch<T>(path: string, options: Options = {}): Promise<T> {
  const { method = "GET", body } = options;

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      // Cookie (session_id) を送受信する。これがないとログイン状態が保てない
      credentials: "include",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    // サーバーに届かなかった (停止中、ネットワーク切断など)
    throw new ApiError(0, "NETWORK_ERROR", "サーバーに接続できません");
  }

  if (!response.ok) {
    // 本文が JSON でない場合に備えて、失敗したら null にする
    const data: ErrorBody | null = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      data?.error?.code ?? "UNKNOWN_ERROR",
      data?.error?.message ?? "エラーが発生しました",
      data?.error?.details ?? null,
    );
  }

  // 204 (ログアウトなど) は本文がないので、JSON として読まない
  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
