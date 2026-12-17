import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import GlobalError from "./global-error";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("루트 글로벌 에러 바운더리(app/global-error.tsx)", () => {
  it("오류 안내와 다시 시도 버튼, 홈 이동 링크를 렌더링하고 reset을 호출한다", () => {
    const reset = vi.fn();
    const err = Object.assign(new Error("root crash"), { digest: "ROOT-999" });

    render(<GlobalError error={err} reset={reset} />);

    expect(
      screen.getByRole("heading", { name: "일시적인 오류가 발생했습니다" }),
    ).toBeInTheDocument();
    expect(screen.getByText("오류 코드: ROOT-999")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(reset).toHaveBeenCalledTimes(1);

    expect(screen.getByRole("link", { name: "홈으로 이동" })).toHaveAttribute(
      "href",
      "https://www.posselect.com",
    );
  });

  it("digest가 없으면 오류 코드 문구를 표시하지 않는다", () => {
    render(<GlobalError error={new Error("root crash")} reset={vi.fn()} />);

    expect(screen.queryByText(/오류 코드/)).not.toBeInTheDocument();
  });
});
