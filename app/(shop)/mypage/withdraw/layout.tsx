import type { Metadata } from "next";

/**
 * 회원 탈퇴 페이지 메타데이터.
 * 클라이언트 컴포넌트는 metadata 를 직접 내보낼 수 없어 layout 에서 문서 제목을 지정한다.
 *
 * @author antigravity
 * @since 2026-12-27
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/116}
 */
export const metadata: Metadata = { title: "회원 탈퇴 | PosSelect" };

export default function WithdrawLayout({ children }: { children: React.ReactNode }) {
  return children;
}
