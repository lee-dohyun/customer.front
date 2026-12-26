import type { Metadata } from "next";

// 페이지가 클라이언트 컴포넌트라 metadata 를 내보낼 수 없어 여기서 문서 제목을 정한다(customer.front#121).
export const metadata: Metadata = { title: "비밀번호 재설정 | PosSelect" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
