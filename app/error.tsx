"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@posselect/ui";

const STORE_HOME_URL = "https://www.posselect.com";

/**
 * 앱 전역 에러 바운더리.
 *
 * 예상치 못한 런타임/렌더링 오류가 발생했을 때 Next 기본 500 화면 대신
 * 재시도 및 홈 이동 동선을 제공한다.
 *
 * @author leedohyun
 * @since 2026-12-17
 * @see {@link https://github.com/lee-dohyun/gateway/issues/400}
 */
export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const [isRetrying, startRetry] = useTransition();

  useEffect(() => {
    console.error("[Customer/ErrorBoundary] 페이지 렌더 실패:", {
      digest: error.digest,
      message: error.message,
    });
  }, [error]);

  /**
   * 서버 컴포넌트에서 던진 예외는 `reset()`만으로는 캐시된 RSC 페이로드를 다시 그려
   * 같은 오류가 재현되므로 `router.refresh()`를 함께 호출한다.
   */
  const retry = () => {
    startRetry(() => {
      router.refresh();
      reset();
    });
  };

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
          aria-label="오류 안내"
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
            <path d="M12 3 1.5 21h21L12 3Z" />
            <path d="M12 9.5v5" />
            <path d="M12 17.5h.01" />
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
          일시적인 오류가 발생했습니다
        </h1>

        <p
          style={{
            fontSize: 14,
            lineHeight: 1.6,
            color: "var(--color-neutral-700)",
            marginBottom: 24,
            wordBreak: "keep-all",
          }}
        >
          페이지를 불러오는 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.
        </p>

        {error.digest && (
          <p
            style={{
              fontSize: 12,
              color: "var(--color-neutral-600)",
              marginBottom: 20,
            }}
          >
            오류 코드: {error.digest}
          </p>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={retry}
            disabled={isRetrying}
          >
            {isRetrying ? "다시 불러오는 중…" : "다시 시도"}
          </button>
          <a href={STORE_HOME_URL} className="btn btn-secondary btn-block">
            홈으로 이동
          </a>
        </div>
      </div>
    </main>
  );
}
