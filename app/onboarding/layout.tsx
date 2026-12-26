import Script from "next/script";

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
