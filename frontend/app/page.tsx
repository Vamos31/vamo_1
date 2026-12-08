"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { apiFetch } from "@/lib/api/client";

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    apiFetch("/me")
      .then(() => router.replace("/teams"))
      .catch(() => router.replace("/login")); // 未ログイン (401) なら、ログイン画面へ移動する
  }, [router]);

  return <main className="p-6">読み込み中...</main>;
}
