import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import WithdrawPage from "./page";
import { replaceLocation } from "@/lib/navigation";

vi.mock("@/lib/navigation", () => ({ replaceLocation: vi.fn() }));

beforeEach(() => {
  vi.mocked(replaceLocation).mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("회원 탈퇴 페이지 (/mypage/withdraw, customer.front#116)", () => {
  it("h1 이 1개이고 삭제·보관 항목 안내가 있으며 확인 체크 전에는 버튼이 비활성이다", () => {
    render(<WithdrawPage />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("회원 탈퇴");
    expect(screen.getByText(/바로 삭제되는 정보/)).toBeInTheDocument();
    expect(screen.getByText(/보관되거나 익명 처리되는 정보/)).toBeInTheDocument();
    expect(screen.getByText(/전자상거래법 시행령 제6조/)).toBeInTheDocument();
    expect(screen.getByText(/최근 3년 이내의 1:1 문의/)).toBeInTheDocument();
    expect(screen.getByText(/상품 리뷰/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "회원 탈퇴" })).toBeDisabled();
  });

  it("확인 체크 후 탈퇴 성공 시 /login 으로 이동한다", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    render(<WithdrawPage />);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "회원 탈퇴" }));

    await waitFor(() => expect(replaceLocation).toHaveBeenCalledWith("/login"));
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/me", {
      method: "DELETE",
      credentials: "include",
    });
  });

  it("탈퇴 실패 시 화면 내 오류 문구를 보여 주고 이동하지 않는다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "탈퇴를 처리할 수 없습니다." }), { status: 500 })),
    );

    render(<WithdrawPage />);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "회원 탈퇴" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("탈퇴를 처리할 수 없습니다.");
    expect(replaceLocation).not.toHaveBeenCalled();
  });
});
