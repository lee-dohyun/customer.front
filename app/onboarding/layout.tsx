import type { Metadata } from "next";
import Script from "next/script";

// 페이지가 클라이언트 컴포넌트라 metadata 를 내보낼 수 없어 여기서 문서 제목을 정한다(customer.front#121).
export const metadata: Metadata = { title: "가입 마무리 | PosSelect" };

// 공통 헤더는 그리지 않고 스크립트만 읽는다. 이 스크립트가 API 요청 전에 로그인을 갱신해 준다(gateway#445) —
// 약관을 읽고 번호를 적는 사이 5분이 지나도 제출할 수 있다.
export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Script src="https://shell.posselect.com/v1/header.js" strategy="beforeInteractive" />
      {children}
    </>
  );
}
