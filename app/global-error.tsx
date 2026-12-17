"use client";

import { useEffect } from "react";

const STORE_HOME_URL = "https://www.posselect.com";

/**
 * 루트 레이아웃 자체가 죽었을 때의 최후 방어선.
 *
 * `app/error.tsx`는 루트 레이아웃 안쪽에서만 동작한다. `app/layout.tsx`가 렌더 중 터지면
 * 그 바운더리는 잡지 못하고 Next 기본 오류 화면이 노출된다.
 *
 * 이 파일이 CSS 변수(`var(--...)`)나 `@posselect/ui` 컴포넌트를 쓰지 않는 이유:
 * `global-error.tsx`는 루트 레이아웃을 대체하므로 `globals.css`가 로드된다는 보장이 없다.
 * 정의되지 않은 CSS 변수는 에러 없이 무시되어 배경이 투명해지므로, `tokens.css`와 동일한
 * PosSelect 색상을 리터럴로 직접 지정한다.
 *
 * @author leedohyun
 * @since 2026-12-17
 * @see {@link https://github.com/lee-dohyun/gateway/issues/400}
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Customer/GlobalErrorBoundary] 루트 레이아웃 렌더 실패:", {
      digest: error.digest,
      message: error.message,
    });
  }, [error]);

  return (
    <html lang="ko">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          background: "#f2f2f3",
          color: "#1d1f20",
          fontFamily:
            '"Barlow", "Pretendard", -apple-system, "Malgun Gothic", system-ui, sans-serif',
        }}
      >
        <div style={{ maxWidth: 420, textAlign: "center" }}>
          <h1 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>
            일시적인 오류가 발생했습니다
          </h1>
          <p style={{ fontSize: 14, lineHeight: 1.6, margin: "12px 0 24px", opacity: 0.7 }}>
            페이지를 표시할 수 없습니다. 잠시 후 다시 시도해 주세요.
          </p>

          <button
            type="button"
            onClick={() => reset()}
            style={{
              border: "1px solid #234e95",
              background: "#234e95",
              color: "#f2f2f3",
              font: "inherit",
              fontSize: 14,
              padding: "9px 18px",
              borderRadius: 2,
              cursor: "pointer",
            }}
          >
            다시 시도
          </button>

          <p style={{ fontSize: 13, marginTop: 20 }}>
            {/* 루트 레이아웃이 깨진 상태에서는 클라이언트 라우터에 의존하지 않고
                외부 스토어 홈으로 직접 이동한다. */}
            <a href={STORE_HOME_URL} style={{ color: "#234e95" }}>
              홈으로 이동
            </a>
          </p>
          {error.digest && (
            <p style={{ fontSize: 12, marginTop: 8, opacity: 0.55 }}>
              오류 코드: {error.digest}
            </p>
          )}
        </div>
      </body>
    </html>
  );
}
