import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const query = vi.hoisted(() => ({ value: "" }));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(query.value),
}));

import LoginPage from "./page";

const LOGIN_URL = "https://customer.posselect.com/login";

describe("로그인 성공 뒤 이동 주소", () => {
  const originalLocation = window.location;

  /** 주어진 redirect_uri·해시로 로그인에 성공한 뒤 `location.href` 에 들어간 값을 돌려준다. */
  async function loginWith(redirectUri: string | null, hash = ""): Promise<string> {
    query.value = redirectUri === null ? "" : `redirect_uri=${encodeURIComponent(redirectUri)}`;
    window.location.hash = hash;
    render(<LoginPage />);
    fireEvent.change(screen.getByLabelText("아이디"), { target: { value: "user@example.com" } });
    fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: "password" } });
    fireEvent.click(screen.getByRole("button", { name: "로그인" }));
    await waitFor(() => expect(window.location.href).not.toBe(LOGIN_URL));
    return window.location.href;
  }

  beforeEach(() => {
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...originalLocation, origin: "https://customer.posselect.com", href: LOGIN_URL, hash: "" },
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200 }));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
  });

  it.each(["https://evil.com/", "//evil.com", "javascript:alert(1)"])(
    "허용하지 않는 주소 %s 는 /mypage 로 바꾼다",
    async (uri) => {
      expect(await loginWith(uri)).toBe("/mypage");
    },
  );

  it("redirect_uri 가 없으면 /mypage 로 간다", async () => {
    expect(await loginWith(null)).toBe("/mypage");
  });

  it("게이트웨이가 만든 주소로 돌아가고 해시를 유지한다", async () => {
    expect(await loginWith("https://customer.posselect.com/mypage?tab=a", "#wishlist")).toBe(
      "https://customer.posselect.com/mypage?tab=a#wishlist",
    );
  });

  it("다른 posselect 하위 도메인으로 돌아갈 수 있다", async () => {
    expect(await loginWith("https://bulk-review.posselect.com/my")).toBe("https://bulk-review.posselect.com/my");
  });
});
