import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import NotificationsPage from "./page";
import { safeNotificationLink } from "@/lib/notifications";

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("safeNotificationLink", () => {
  it("https posselect.com 도메인만 허용한다", () => {
    expect(safeNotificationLink("https://product.posselect.com/products/1")).toBe(
      "https://product.posselect.com/products/1",
    );
    expect(safeNotificationLink("javascript:alert(1)")).toBeNull();
    expect(safeNotificationLink("https://evil.example.com/phish")).toBeNull();
  });
});

describe("전체 알림함 (/mypage/notifications, gateway#463)", () => {
  it("알림 목록과 읽음/유형 필터를 표시하고 읽음 처리·삭제를 호출한다", async () => {
    const calls: { url: string; method: string }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const method = init?.method ?? "GET";
        calls.push({ url, method });
        if (url.startsWith("/api/auth/notifications?")) {
          return json({
            unreadCount: 1,
            totalElements: 2,
            page: 0,
            size: 20,
            totalPages: 1,
            items: [
              {
                id: "n-1",
                type: "RESTOCK_ALERT",
                title: "상품이 재입고되었습니다",
                body: "블랙 / M",
                linkUrl: "https://product.posselect.com/products/10",
                read: false,
                createdAt: "2026-12-26T01:00:00Z",
              },
              {
                id: "n-2",
                type: "PRODUCT_QUESTION_ANSWERED",
                title: "상품 Q&A 답변이 등록되었습니다",
                body: null,
                linkUrl: "https://evil.example.com/bad",
                read: true,
                createdAt: "2026-12-25T10:00:00Z",
              },
            ],
          });
        }
        if (url === "/api/auth/notifications/n-1/read" && method === "POST") {
          return new Response(null, { status: 204 });
        }
        if (url === "/api/auth/notifications/n-2" && method === "DELETE") {
          return new Response(null, { status: 204 });
        }
        return new Response(null, { status: 404 });
      }),
    );

    render(<NotificationsPage />);
    expect(await screen.findByText("상품이 재입고되었습니다")).toBeInTheDocument();
    expect(screen.getAllByText("재입고 알림").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("상품 Q&A 답변").length).toBeGreaterThanOrEqual(2);
    // 신뢰할 수 없는 링크는 렌더링하지 않는다.
    expect(screen.queryByRole("link", { name: "상품 Q&A 답변이 등록되었습니다" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "읽음" }));
    await waitFor(() =>
      expect(calls.some((c) => c.url === "/api/auth/notifications/n-1/read" && c.method === "POST")).toBe(true),
    );

    fireEvent.change(screen.getByLabelText("알림 유형 필터"), { target: { value: "RESTOCK_ALERT" } });
    await waitFor(() =>
      expect(calls.some((c) => c.url.includes("type=RESTOCK_ALERT"))).toBe(true),
    );

    fireEvent.click(screen.getAllByRole("button", { name: "삭제" })[1]);
    await waitFor(() =>
      expect(calls.some((c) => c.url === "/api/auth/notifications/n-2" && c.method === "DELETE")).toBe(true),
    );
  });

  it("안 읽음 탭을 누르면 unreadOnly=true 로 조회한다", async () => {
    const fetchMock = vi.fn(async () =>
      json({ unreadCount: 0, totalElements: 0, page: 0, size: 20, totalPages: 0, items: [] }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<NotificationsPage />);
    expect(await screen.findByText("받은 알림이 없습니다.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "안 읽음" }));
    expect(await screen.findByText("안 읽은 알림이 없습니다.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("unreadOnly=true"),
      { credentials: "include" },
    );
  });
});
