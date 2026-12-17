import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import ErrorBoundary from "./error";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

beforeEach(() => {
  refresh.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("앱 전역 에러 바운더리(app/error.tsx)", () => {
  it("다시 시도 버튼을 누르면 router.refresh()와 reset()을 함께 호출하고 홈으로 이동 링크를 제공한다", () => {
    const reset = vi.fn();
    const err = Object.assign(new Error("boom"), { digest: "DIGEST-123" });

    render(<ErrorBoundary error={err} reset={reset} />);

    expect(
      screen.getByRole("heading", { name: "일시적인 오류가 발생했습니다" }),
    ).toBeInTheDocument();
    expect(screen.getByText("오류 코드: DIGEST-123")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(reset).toHaveBeenCalledTimes(1);

    expect(screen.getByRole("link", { name: "홈으로 이동" })).toHaveAttribute(
      "href",
      "https://www.posselect.com",
    );
  });

  it("digest가 없으면 오류 코드 문구를 표시하지 않는다", () => {
    render(<ErrorBoundary error={new Error("boom")} reset={vi.fn()} />);

    expect(screen.queryByText(/오류 코드/)).not.toBeInTheDocument();
  });
});
