import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import FindIdPage from "./page";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("아이디 찾기 (/find-id, gateway#463)", () => {
  it("기본 탭에서 휴대폰 번호를 E.164 로 정규화해 조회한다", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ maskedEmail: "k***@example.com" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<FindIdPage />);
    fireEvent.change(screen.getByLabelText("이름"), { target: { value: "김고객" } });
    fireEvent.change(screen.getByLabelText("휴대폰 번호"), { target: { value: "010-1234-5678" } });
    fireEvent.click(screen.getByRole("button", { name: "아이디 찾기" }));

    expect(await screen.findByText("k***@example.com")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/find-id", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "김고객", phoneNumber: "+821012345678" }),
    });
  });

  it("가입일로 찾기 탭으로 전환하면 기존 방식으로 조회한다", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ maskedEmail: "j***@example.com" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<FindIdPage />);
    fireEvent.click(screen.getByRole("tab", { name: "가입일로 찾기" }));
    fireEvent.change(screen.getByLabelText("이름"), { target: { value: "김고객" } });
    fireEvent.change(screen.getByLabelText("가입일"), { target: { value: "2026-01-10" } });
    fireEvent.click(screen.getByRole("button", { name: "아이디 찾기" }));

    expect(await screen.findByText("j***@example.com")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/find-id", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "김고객", joinDate: "2026-01-10" }),
    });
  });

  it("휴대폰 번호 형식이 잘못되면 요청을 보내지 않고 오류를 보여 준다", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    render(<FindIdPage />);
    fireEvent.change(screen.getByLabelText("이름"), { target: { value: "김고객" } });
    fireEvent.change(screen.getByLabelText("휴대폰 번호"), { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "아이디 찾기" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("휴대폰 번호를 다시 확인해주세요.");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
