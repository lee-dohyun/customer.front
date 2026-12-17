import type { Metadata } from "next";
import Link from "next/link";
import { BlueprintCorners, EmptyState } from "@posselect/ui";

const STORE_HOME_URL = "https://www.posselect.com";

export const metadata: Metadata = {
  title: "페이지를 찾을 수 없습니다",
};

/**
 * 404 안내 화면.
 *
 * 존재하지 않는 경로로 접근했을 때 Next 기본 404 화면 대신 PosSelect 디자인 톤으로
 * 안내하고 마이페이지 및 스토어 홈 이동 동선을 제공한다.
 * 서버 컴포넌트로 유지한다(`"use client"` 불필요).
 *
 * @author leedohyun
 * @since 2026-12-17
 * @see {@link https://github.com/lee-dohyun/gateway/issues/400}
 */
export default function NotFound() {
  return (
    <main
      style={{
        minHeight: "60vh",
        background: "var(--color-bg)",
        color: "var(--color-text)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "48px 24px 96px",
      }}
    >
      <div style={{ width: "100%", maxWidth: 480 }}>
        <EmptyState
          icon={<CompassIcon />}
          title="페이지를 찾을 수 없습니다"
          description="주소가 바뀌었거나 삭제된 페이지입니다."
          action={
            <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
              <Link href="/mypage" className="btn btn-primary blueprint">
                <BlueprintCorners />
                마이페이지
              </Link>
              <a href={STORE_HOME_URL} className="btn btn-secondary">
                홈으로 이동
              </a>
            </div>
          }
        />
      </div>
    </main>
  );
}

/** 길을 잃었다는 은유. EmptyState 스토리들과 같은 40px 라인 아이콘 규격. */
function CompassIcon() {
  return (
    <svg
      width={40}
      height={40}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="square"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" />
      <path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" />
    </svg>
  );
}
