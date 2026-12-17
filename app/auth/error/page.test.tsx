import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import AuthErrorPage from "./page";

afterEach(() => {
  cleanup();
});

async function renderAuthErrorPage(reason?: string | string[]) {
  const ui = await AuthErrorPage({
    searchParams: Promise.resolve(reason === undefined ? {} : { reason }),
  });
  return render(ui);
}

describe("소셜 로그인 오류 화면(/auth/error)", () => {
  const reasonCases: Array<[string, string, string]> = [
    [
      "access_denied",
      "로그인이 취소되었습니다",
      "소셜 로그인을 취소했거나 접근 권한이 거부되었습니다. 다시 로그인해 주세요.",
    ],
    [
      "invalid_state",
      "로그인 요청이 만료되었습니다",
      "보안 검증에 실패했거나 로그인 요청 시간이 지났습니다. 로그인 화면에서 다시 시도해 주세요.",
    ],
    [
      "token_exchange_failed",
      "인증 처리에 실패했습니다",
      "인증 서버와 통신하는 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.",
    ],
    [
      "sync_failed",
      "계정 정보를 불러오지 못했습니다",
      "계정 정보 동기화 중 일시적인 오류가 발생했습니다. 잠시 후 다시 로그인해 주세요.",
    ],
    [
      "oauth_error",
      "소셜 로그인 중 오류가 발생했습니다",
      "일시적인 문제로 로그인을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    ],
  ];

  it.each(reasonCases)(
    "reason=%s 일 때 해당하는 한글 제목과 설명을 표시한다",
    async (reason, expectedTitle, expectedDescription) => {
      await renderAuthErrorPage(reason);

      expect(screen.getByRole("heading", { name: expectedTitle })).toBeInTheDocument();
      expect(screen.getByText(expectedDescription)).toBeInTheDocument();
    },
  );

  it("reason이 없거나 알 수 없는 값이면 기본 오류 문구를 보여주고 원문 쿼리를 렌더링하지 않는다", async () => {
    const rawReason = "unexpected_internal_stack_trace_12345";
    await renderAuthErrorPage(rawReason);

    expect(
      screen.getByRole("heading", { name: "소셜 로그인 중 오류가 발생했습니다" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(rawReason))).not.toBeInTheDocument();
  });

  it("reason 쿼리가 아예 없을 때도 기본 오류 문구를 표시한다", async () => {
    await renderAuthErrorPage();

    expect(
      screen.getByRole("heading", { name: "소셜 로그인 중 오류가 발생했습니다" }),
    ).toBeInTheDocument();
  });

  it("다시 로그인하기(/login)와 홈으로 이동(https://www.posselect.com) CTA 링크를 제공한다", async () => {
    await renderAuthErrorPage("access_denied");

    const retryLoginLink = screen.getByRole("link", { name: "다시 로그인하기" });
    expect(retryLoginLink).toHaveAttribute("href", "/login");

    const homeLink = screen.getByRole("link", { name: "홈으로 이동" });
    expect(homeLink).toHaveAttribute("href", "https://www.posselect.com");
  });
});
