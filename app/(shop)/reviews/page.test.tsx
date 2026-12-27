import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import MyReviewsPage from "./page";
import type { ReviewItem } from "@/lib/review";

const makeReview = (overrides: Partial<ReviewItem> = {}): ReviewItem => ({
  id: 101,
  productId: 42,
  orderId: 500,
  orderItemId: 600,
  authorDisplayName: "홍*동",
  rating: 4,
  content: "배송이 빠르고 마감이 깔끔합니다.",
  status: "VISIBLE",
  reportCount: 0,
  createdAt: "2026-12-10T05:30:00",
  updatedAt: "2026-12-10T05:30:00",
  ...overrides,
});

const jsonResponse = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("내 리뷰 페이지 (/reviews, gateway#333)", () => {
  it("내 리뷰 목록을 불러와 별점·본문·작성일·상품 링크를 표시한다", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse([makeReview()], 200, { "X-Total-Count": "1" }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<MyReviewsPage />);

    expect(await screen.findByText("배송이 빠르고 마감이 깔끔합니다.")).toBeInTheDocument();
    expect(screen.getByLabelText("별점 4점")).toHaveTextContent("★★★★☆");
    expect(screen.queryByText("숨김 처리됨")).not.toBeInTheDocument();

    const productLink = screen.getByRole("link", { name: /상품 상세 보기/ });
    expect(productLink).toHaveAttribute("href", "https://product.posselect.com/products/42");

    expect(fetchMock).toHaveBeenCalledWith("/api/reviews/me?page=0&size=20", {
      credentials: "include",
    });
  });

  it("작성한 리뷰가 없으면 빈 상태 안내를 표시한다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse([], 200, { "X-Total-Count": "0" })),
    );

    render(<MyReviewsPage />);

    expect(await screen.findByText("작성한 리뷰가 없습니다.")).toBeInTheDocument();
  });

  it("status가 HIDDEN인 리뷰에는 '숨김 처리됨' 배지를 표시한다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse(
          [
            makeReview({ id: 1, content: "일반 리뷰", status: "VISIBLE" }),
            makeReview({ id: 2, content: "신고 누적 리뷰", status: "HIDDEN", reportCount: 5 }),
          ],
          200,
          { "X-Total-Count": "2" },
        ),
      ),
    );

    render(<MyReviewsPage />);

    expect(await screen.findByText("신고 누적 리뷰")).toBeInTheDocument();
    expect(screen.getByText("숨김 처리됨")).toBeInTheDocument();
    expect(screen.getAllByText("숨김 처리됨")).toHaveLength(1);
  });

  it("삭제 확인 창에서 확인 후 DELETE /api/reviews/{id}를 호출해 목록에서 제거한다", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/reviews/me?page=0&size=20") {
        return jsonResponse(
          [
            makeReview({ id: 101, content: "첫 번째 리뷰" }),
            makeReview({ id: 102, content: "두 번째 리뷰" }),
          ],
          200,
          { "X-Total-Count": "2" },
        );
      }
      if (url === "/api/reviews/101" && init?.method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<MyReviewsPage />);

    expect(await screen.findByText("첫 번째 리뷰")).toBeInTheDocument();

    const deleteButtons = screen.getAllByRole("button", { name: "삭제" });
    fireEvent.click(deleteButtons[0]);

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("작성한 리뷰를 삭제하시겠습니까?");
    const confirmButtons = screen.getAllByRole("button", { name: "삭제" });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(screen.queryByText("첫 번째 리뷰")).not.toBeInTheDocument();
    });
    expect(screen.getByText("두 번째 리뷰")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/reviews/101", {
      method: "DELETE",
      credentials: "include",
    });
  });

  it("삭제 확인 창에서 취소를 누르면 DELETE 요청을 보내지 않는다", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse([makeReview({ id: 101, content: "유지될 리뷰" })], 200, { "X-Total-Count": "1" }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<MyReviewsPage />);

    expect(await screen.findByText("유지될 리뷰")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "삭제" }));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "취소" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText("유지될 리뷰")).toBeInTheDocument();
  });

  it("X-Total-Count가 20을 초과하면 페이지네이션을 표시하고 페이지 이동 시 다음 페이지를 요청한다", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/reviews/me?page=0&size=20") {
        return jsonResponse([makeReview({ id: 1, content: "1페이지 리뷰" })], 200, {
          "X-Total-Count": "25",
        });
      }
      if (url === "/api/reviews/me?page=1&size=20") {
        return jsonResponse([makeReview({ id: 21, content: "2페이지 리뷰" })], 200, {
          "X-Total-Count": "25",
        });
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<MyReviewsPage />);

    expect(await screen.findByText("1페이지 리뷰")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "2" }));

    expect(await screen.findByText("2페이지 리뷰")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/reviews/me?page=1&size=20", {
      credentials: "include",
    });
  });

  it("목록 조회 실패 시 에러 메시지를 보여 주고 다시 시도로 재조회할 수 있다", async () => {
    let attempt = 0;
    const fetchMock = vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) {
        return jsonResponse({ error: "일시적인 오류입니다." }, 500);
      }
      return jsonResponse([makeReview({ content: "재시도 후 리뷰" })], 200, {
        "X-Total-Count": "1",
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<MyReviewsPage />);

    expect(await screen.findByText("일시적인 오류입니다.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));

    expect(await screen.findByText("재시도 후 리뷰")).toBeInTheDocument();
  });
});
