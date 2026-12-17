import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import NotFound from "./not-found";

afterEach(() => {
  cleanup();
});

describe("404 안내 화면(app/not-found.tsx)", () => {
  it("404 안내 문구와 마이페이지·홈 이동 링크를 제공한다", () => {
    render(<NotFound />);

    expect(screen.getByText("페이지를 찾을 수 없습니다")).toBeInTheDocument();
    expect(screen.getByText("주소가 바뀌었거나 삭제된 페이지입니다.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "마이페이지" })).toHaveAttribute("href", "/mypage");
    expect(screen.getByRole("link", { name: "홈으로 이동" })).toHaveAttribute(
      "href",
      "https://www.posselect.com",
    );
  });
});
