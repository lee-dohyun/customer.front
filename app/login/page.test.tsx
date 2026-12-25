import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

import LoginPage from "./page";

describe("로그인 화면 소셜 로그인 인가 URL", () => {
  const originalLocation = window.location;

  beforeEach(() => {
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        ...originalLocation,
        origin: "https://customer.posselect.com",
        href: "https://customer.posselect.com/login",
        hash: "",
      },
    });
    vi.spyOn(crypto, "randomUUID").mockReturnValue("11111111-2222-4333-8444-555555555555");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: originalLocation,
    });
  });

  it("구글 로그인 클릭 시 scope=openid 를 포함한 Keycloak OIDC 인가 URL 로 이동한다", () => {
    render(<LoginPage />);

    fireEvent.click(screen.getByRole("button", { name: "구글 로그인" }));

    const targetUrl = new URL(window.location.href);
    expect(targetUrl.pathname).toBe("/realms/customer/protocol/openid-connect/auth");
    expect(targetUrl.searchParams.get("client_id")).toBe("auth-api-backend");
    expect(targetUrl.searchParams.get("response_type")).toBe("code");
    const scopes = (targetUrl.searchParams.get("scope") ?? "").split(/\s+/);
    expect(scopes).toContain("openid");
    expect(scopes).toContain("email");
    expect(scopes).toContain("profile");
    expect(targetUrl.searchParams.get("kc_idp_hint")).toBe("google");
    expect(targetUrl.searchParams.get("redirect_uri")).toBe(
      "https://customer.posselect.com/api/auth/callback",
    );
    expect(targetUrl.searchParams.get("state")).toBe("11111111-2222-4333-8444-555555555555");
  });

  it("비회원 주문조회 링크를 product.posselect.com/guest-order 로 제공한다 (customer.front#122)", () => {
    render(<LoginPage />);

    expect(screen.getByRole("link", { name: "비회원 주문조회" })).toHaveAttribute(
      "href",
      "https://product.posselect.com/guest-order",
    );
  });
});
