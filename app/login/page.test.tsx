import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParams,
}));
vi.mock("@/lib/navigation", async (original) => ({
  ...(await original<typeof import("@/lib/navigation")>()),
  replaceLocation: vi.fn(),
}));

import LoginPage from "./page";
import { replaceLocation } from "@/lib/navigation";

const searchParams = new URLSearchParams("redirect_uri=https://customer.posselect.com/mypage");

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
    expect(scopes).not.toContain("offline_access");
    expect(targetUrl.searchParams.get("kc_idp_hint")).toBe("google");
    expect(targetUrl.searchParams.get("redirect_uri")).toBe(
      "https://customer.posselect.com/api/auth/callback",
    );
    expect(targetUrl.searchParams.get("state")).toBe("11111111-2222-4333-8444-555555555555");
  });

  it("「로그인 상태 유지」를 켜고 구글로 로그인하면 offline_access 를 함께 요청한다 (gateway#445)", () => {
    render(<LoginPage />);

    fireEvent.click(screen.getByRole("checkbox", { name: "로그인 상태 유지" }));
    fireEvent.click(screen.getByRole("button", { name: "구글 로그인" }));

    expect(new URL(window.location.href).searchParams.get("scope")).toBe("openid email profile offline_access");
  });

  it("비회원 주문조회 링크를 product.posselect.com/guest-order 로 제공한다 (customer.front#122)", () => {
    render(<LoginPage />);

    expect(screen.getByRole("link", { name: "비회원 주문조회" })).toHaveAttribute(
      "href",
      "https://product.posselect.com/guest-order",
    );
  });
});

describe("액세스 토큰만 만료돼 로그인 화면으로 온 회원 (gateway#445)", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    sessionStorage.clear();
    fetchMock.mockReset();
    vi.mocked(replaceLocation).mockReset();
    vi.stubGlobal("fetch", fetchMock);
    document.cookie = "LOGIN_SESSION=1; path=/";
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    document.cookie = "LOGIN_SESSION=; path=/; max-age=0";
  });

  it("유지 기간 안이면 묻지 않고 보던 화면으로 돌려보낸다", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));

    render(<LoginPage />);

    await waitFor(() => expect(replaceLocation).toHaveBeenCalledWith("https://customer.posselect.com/mypage"));
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/refresh", { method: "POST", credentials: "include" });
  });

  it("유지 기간이 지났으면 로그인 폼에 머문다", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }));

    render(<LoginPage />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(replaceLocation).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "로그인" })).toBeInTheDocument();
  });

  it("로그인한 적이 없으면 갱신을 요청하지 않는다", () => {
    document.cookie = "LOGIN_SESSION=; path=/; max-age=0";

    render(<LoginPage />);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("방금 이어 줬는데 다시 돌아왔으면 되풀이하지 않는다", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
    render(<LoginPage />);
    await waitFor(() => expect(replaceLocation).toHaveBeenCalledOnce());
    cleanup();

    render(<LoginPage />);

    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

describe("로그인 화면 UX 개선 (customer.front#113)", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    document.cookie = "LOGIN_SESSION=; path=/; max-age=0";
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("이메일/비밀번호 입력칸의 라벨·autocomplete·비밀번호 보기 버튼과 준비 중 간편 로그인을 표시한다", () => {
    render(<LoginPage />);
    const emailInput = screen.getByLabelText("이메일");
    const passwordInput = screen.getByLabelText("비밀번호");

    expect(emailInput).toHaveAttribute("type", "email");
    expect(emailInput).toHaveAttribute("autocomplete", "username");
    expect(passwordInput).toHaveAttribute("type", "password");
    expect(passwordInput).toHaveAttribute("autocomplete", "current-password");
    expect(passwordInput).not.toHaveAttribute("placeholder");

    fireEvent.click(screen.getByRole("button", { name: "비밀번호 보기" }));
    expect(passwordInput).toHaveAttribute("type", "text");

    expect(screen.getByRole("button", { name: "카카오 로그인 (준비 중)" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "네이버 로그인 (준비 중)" })).toBeDisabled();
    expect(screen.getAllByText("준비 중")).toHaveLength(2);
  });

  it("429·503·네트워크 오류에 각각 구분된 안내 문구를 보여 준다", async () => {
    const cases: Array<{ mock: () => Promise<Response>; expected: string }> = [
      { mock: async () => new Response(null, { status: 429 }), expected: "너무 많습니다" },
      { mock: async () => new Response(null, { status: 503 }), expected: "로그인 서버에 연결할 수 없습니다" },
      { mock: async () => { throw new TypeError("Failed to fetch"); }, expected: "네트워크 연결이 불안정" },
    ];

    for (const c of cases) {
      cleanup();
      fetchMock.mockImplementationOnce(c.mock);
      render(<LoginPage />);
      fireEvent.change(screen.getByLabelText("이메일"), { target: { value: "user@example.com" } });
      fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: "secret1234" } });
      fireEvent.click(screen.getByRole("button", { name: "로그인" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(c.expected);
    }
  });

  it("전송 중에는 버튼을 비활성화하고 진행 상태를 표시해 중복 제출을 막는다", async () => {
    let resolveLogin: (res: Response) => void = () => {};
    fetchMock.mockImplementation(
      () => new Promise<Response>((resolve) => { resolveLogin = resolve; }),
    );
    render(<LoginPage />);
    fireEvent.change(screen.getByLabelText("이메일"), { target: { value: "user@example.com" } });
    fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: "secret1234" } });

    const submit = screen.getByRole("button", { name: "로그인" });
    fireEvent.click(submit);
    fireEvent.click(submit);

    expect(await screen.findByRole("button", { name: "로그인 중..." })).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveLogin(new Response(null, { status: 401 }));
    expect(await screen.findByRole("alert")).toHaveTextContent("이메일 또는 비밀번호가 올바르지 않습니다");
  });
});
