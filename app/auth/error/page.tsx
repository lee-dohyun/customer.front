import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@posselect/ui";
import { resolveAuthError } from "@/lib/auth-error";

export const metadata: Metadata = {
  title: "로그인 오류 | PosSelect",
};

const STORE_HOME_URL = "https://www.posselect.com";

interface AuthErrorPageProps {
  searchParams: Promise<{ reason?: string | string[] }>;
}

/**
 * OAuth 소셜 로그인 콜백 실패 시 `auth.api`가 리다이렉트하는 전용 오류 안내 화면.
 *
 * Server Component로 `searchParams`를 직접 읽어 SSR 시점에 즉시 안내 문구를 렌더링한다.
 */
export default async function AuthErrorPage({ searchParams }: AuthErrorPageProps) {
  const params = await searchParams;
  const errorInfo = resolveAuthError(params.reason);

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--color-bg)",
        padding: "24px 16px",
      }}
    >
      <div
        style={{
          maxWidth: 420,
          width: "100%",
          padding: "36px 32px",
          border: "1px solid var(--color-divider)",
          textAlign: "center",
        }}
      >
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 24 }}>
          <Logo size={24} />
        </div>

        <div
          role="img"
          aria-label="로그인 오류"
          style={{
            width: 48,
            height: 48,
            margin: "0 auto 16px",
            borderRadius: "50%",
            background: "var(--color-danger-bg)",
            color: "var(--color-danger)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </div>

        <h1
          style={{
            fontSize: 20,
            fontWeight: 600,
            color: "var(--color-text)",
            marginBottom: 10,
          }}
        >
          {errorInfo.title}
        </h1>

        <p
          style={{
            fontSize: 14,
            lineHeight: 1.6,
            color: "var(--color-neutral-700)",
            marginBottom: 28,
            wordBreak: "keep-all",
          }}
        >
          {errorInfo.description}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Link href="/login" className="btn btn-primary btn-block">
            다시 로그인하기
          </Link>
          <a href={STORE_HOME_URL} className="btn btn-secondary btn-block">
            홈으로 이동
          </a>
        </div>
      </div>
    </main>
  );
}
