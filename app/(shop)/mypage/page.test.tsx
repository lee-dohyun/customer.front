import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import MyPage from "./page";
import { replaceLocation } from "@/lib/navigation";

vi.mock("@/lib/navigation", () => ({ replaceLocation: vi.fn() }));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** 마이페이지가 부르는 API 흉내. `onboarding` 만 테스트마다 바꾼다. */
function mockApis(onboarding: () => Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url === "/api/auth/onboarding") return onboarding();
      if (url === "/api/auth/me") return json({ email: "social@example.com", role: "USER" });
      if (url.startsWith("/api/orders/mine")) return json([]);
      if (url.startsWith("/api/wishlists")) return json({ content: [], last: true });
      return new Response(null, { status: 404 });
    }),
  );
}

beforeEach(() => {
  vi.mocked(replaceLocation).mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("마이페이지의 가입 마무리 확인 (auth.api#42)", () => {
  it("약관 동의·휴대폰 인증을 안 마친 회원은 가입 마무리로 보낸다", async () => {
    mockApis(() => json({ required: true }));
    render(<MyPage />);
    await waitFor(() => expect(replaceLocation).toHaveBeenCalledWith("/onboarding"));
  });

  it("마친 회원은 그대로 마이페이지를 보고 내 리뷰·1:1 문의 링크로 이동할 수 있다", async () => {
    mockApis(() => json({ required: false }));
    render(<MyPage />);
    expect(await screen.findByText("이메일: social@example.com")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "내 리뷰" })).toHaveAttribute("href", "/reviews");
    expect(screen.getByRole("link", { name: "1:1 문의" })).toHaveAttribute("href", "/inquiries");
    expect(screen.getByRole("link", { name: "알림함" })).toHaveAttribute("href", "/mypage/notifications");
    expect(replaceLocation).not.toHaveBeenCalled();
  });

  it("확인에 실패해도(auth.api 가 이 경로를 모르는 404 포함) 마이페이지를 막지 않는다", async () => {
    mockApis(() => new Response(null, { status: 404 }));
    render(<MyPage />);
    expect(await screen.findByText("이메일: social@example.com")).toBeInTheDocument();
    expect(replaceLocation).not.toHaveBeenCalled();
  });
});

describe("마이페이지 주문 목록의 자동 취소 안내 (order.api#91)", () => {
  it("PAYMENT_EXPIRED 취소 주문은 만료 안내를 표시하고 일반 취소 주문은 표시하지 않는다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/auth/onboarding") return json({ required: false });
        if (url === "/api/auth/me") return json({ email: "social@example.com", role: "USER" });
        if (url.startsWith("/api/orders/mine")) {
          return json([
            {
              id: 101,
              status: "CANCELLED",
              totalPrice: 10000,
              itemCount: 1,
              createdAt: "2026-10-14T01:00:00",
              cancelReason: "PAYMENT_EXPIRED",
            },
            {
              id: 102,
              status: "CANCELLED",
              totalPrice: 20000,
              itemCount: 1,
              createdAt: "2026-10-14T02:00:00",
              cancelReason: null,
            },
          ]);
        }
        if (url.startsWith("/api/wishlists")) return json({ content: [], last: true });
        return new Response(null, { status: 404 });
      }),
    );

    render(<MyPage />);
    expect(await screen.findByText(/주문 #101/)).toBeInTheDocument();
    expect(screen.getAllByText("결제 유효기간 만료로 자동 취소")).toHaveLength(1);
    expect(screen.getByText(/주문 #102/)).toBeInTheDocument();
  });
});

describe("마이페이지 UI/링크 정리 (customer.front#122)", () => {
  it("디버그 제목과 권한 문구 없이 이름·이메일·내 정보 수정 링크를 보여 준다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/auth/onboarding") return json({ required: false });
        if (url === "/api/auth/me") {
          return json({
            email: "kim@example.com",
            name: "김고객",
            marketingOptIn: true,
            phoneNumber: "010-1111-2222",
          });
        }
        if (url.startsWith("/api/orders/mine")) return json([]);
        if (url.startsWith("/api/wishlists")) return json({ content: [], last: true });
        return new Response(null, { status: 404 });
      }),
    );

    render(<MyPage />);
    expect(await screen.findByText("김고객")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^마이페이지$/);
    expect(screen.queryByText(/JWT 활성 상태/)).not.toBeInTheDocument();
    expect(screen.queryByText(/권한:/)).not.toBeInTheDocument();
    expect(screen.getByText("이메일: kim@example.com")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "내 정보 수정" })).toHaveAttribute("href", "/profile");
    expect(screen.getByRole("main")).toHaveStyle({ maxWidth: "680px" });
  });

  it("주문 대표상품명과 찜 운영 링크·가격·품절·썸네일을 선택 필드에 따라 표시한다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/auth/onboarding") return json({ required: false });
        if (url === "/api/auth/me") return json({ email: "kim@example.com" });
        if (url.startsWith("/api/orders/mine")) {
          return json([
            {
              id: 201,
              status: "PAID",
              totalPrice: 30000,
              itemCount: 3,
              representativeProductName: "코튼 셔츠",
              createdAt: "2026-10-14T01:00:00",
            },
            {
              id: 202,
              status: "PAID",
              totalPrice: 15000,
              itemCount: 1,
              representativeProductName: "데님 팬츠",
              createdAt: "2026-10-14T01:00:00",
            },
            {
              id: 203,
              status: "PAID",
              totalPrice: 10000,
              itemCount: 2,
              createdAt: "2026-10-14T01:00:00",
            },
          ]);
        }
        if (url.startsWith("/api/wishlists")) {
          return json({
            content: [
              {
                id: 1,
                productId: 9030,
                productName: "세럼",
                price: 18000,
                listPrice: 24000,
                thumbnailUrl: "https://cdn.example.com/serum.jpg",
                stockQuantity: 0,
                available: false,
              },
              {
                id: 2,
                productId: 9031,
                productName: "크림",
              },
            ],
            last: true,
          });
        }
        return new Response(null, { status: 404 });
      }),
    );

    render(<MyPage />);
    expect(await screen.findByText(/코튼 셔츠 외 2건/)).toBeInTheDocument();
    expect(screen.getByText(/주문 #202 .* 데님 팬츠$/)).toBeInTheDocument();
    expect(screen.getByText(/주문 #203 .* 상품 2종$/)).toBeInTheDocument();

    const serumLink = screen.getByRole("link", { name: /세럼/ });
    expect(serumLink).toHaveAttribute("href", "https://product.posselect.com/products/9030");
    expect(serumLink.getAttribute("href")).not.toContain("localhost:3002");
    expect(screen.getByText("품절")).toBeInTheDocument();
    expect(screen.getByText("24,000원")).toBeInTheDocument();
    expect(screen.getByText("18,000원")).toBeInTheDocument();
    expect(serumLink.querySelector("img")).toHaveAttribute("src", "https://cdn.example.com/serum.jpg");

    const creamLink = screen.getByRole("link", { name: "크림" });
    expect(creamLink).toHaveAttribute("href", "https://product.posselect.com/products/9031");
  });

  it("실제 구매확정액과 등급 혜택표가 내려오면 진행바와 혜택표를 표시한다 (gateway#463)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/auth/onboarding") return json({ required: false });
        if (url === "/api/auth/me") return json({ email: "kim@example.com" });
        if (url === "/api/auth/me/grade") {
          return json({
            code: "SILVER",
            name: "실버",
            discountRate: 2,
            windowMonths: 6,
            currentMinSpendAmount: 300000,
            confirmedSpendAmount: 650000,
            nextGrade: { code: "GOLD", name: "골드", discountRate: 5, minSpendAmount: 1000000 },
            amountToNextGrade: 350000,
            grades: [
              { code: "GENERAL", name: "일반", discountRate: 0, minSpendAmount: 0, sortOrder: 1 },
              { code: "SILVER", name: "실버", discountRate: 2, minSpendAmount: 300000, sortOrder: 2 },
              { code: "GOLD", name: "골드", discountRate: 5, minSpendAmount: 1000000, sortOrder: 3 },
            ],
          });
        }
        if (url.startsWith("/api/orders/mine")) return json([]);
        if (url.startsWith("/api/wishlists")) return json({ content: [], last: true });
        return new Response(null, { status: 404 });
      }),
    );

    render(<MyPage />);
    const progressbar = await screen.findByRole("progressbar", { name: "다음 등급 달성 진행률" });
    expect(progressbar).toHaveAttribute("aria-valuenow", "50");
    expect(screen.getByRole("table", { name: "회원 등급 혜택표" })).toBeInTheDocument();
    expect(screen.getByText("실버 (현재)")).toBeInTheDocument();
  });
});

describe("마이페이지를 불러오는 동안 (posselect-shell#174)", () => {
  it("응답이 오기 전에는 비어 있다고 말하지 않고, 등급 카드 자리를 잡아 둔다", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/auth/onboarding") return json({ required: false });
        if (url === "/api/auth/me") return json({ email: "user@example.com" });
        await gate;
        if (url.startsWith("/api/orders/mine")) return json([]);
        if (url.startsWith("/api/wishlists")) return json({ content: [], last: true });
        return new Response(null, { status: 404 });
      }),
    );

    render(<MyPage />);
    expect(await screen.findByText("회원 등급을 불러오는 중입니다.")).toBeInTheDocument();
    expect(screen.getByText("주문 내역을 불러오는 중입니다.")).toBeInTheDocument();
    expect(screen.getByText("찜 목록을 불러오는 중입니다.")).toBeInTheDocument();
    expect(screen.queryByText("주문 내역이 없습니다.")).not.toBeInTheDocument();
    expect(screen.queryByText("찜한 상품이 없습니다.")).not.toBeInTheDocument();

    release();
    expect(await screen.findByText("주문 내역이 없습니다.")).toBeInTheDocument();
    expect(await screen.findByText("찜한 상품이 없습니다.")).toBeInTheDocument();
    // 등급을 못 받아오면 자리도 치운다.
    await waitFor(() => expect(screen.queryByText("회원 등급을 불러오는 중입니다.")).not.toBeInTheDocument());
  });
});

describe("마이페이지 주문 썸네일·찜 바로 담기·즉시 삭제+되돌리기·탈퇴 분리 (customer.front#115, #116)", () => {
  it("주문 대표 상품 사진과 찜 목록 6개 섹션 링크를 표시하고 탈퇴 버튼은 보이지 않는다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/auth/onboarding") return json({ required: false });
        if (url === "/api/auth/me") return json({ email: "kim@example.com" });
        if (url.startsWith("/api/orders/mine")) {
          return json([
            {
              id: 301,
              status: "PAID",
              totalPrice: 25000,
              itemCount: 2,
              representativeProductName: "니트 스웨터",
              createdAt: "2026-10-14T01:00:00",
            },
          ]);
        }
        if (url === "/api/orders/301") {
          return json({ id: 301, items: [{ productId: 501 }] });
        }
        if (url === "/api/product-summaries?ids=501") {
          return json([{ id: 501, thumbnailUrl: "https://image.posselect.com/sweater.png" }]);
        }
        if (url.startsWith("/api/wishlists")) return json({ content: [], last: true });
        return new Response(null, { status: 404 });
      }),
    );

    const { container } = render(<MyPage />);
    expect(await screen.findByText(/니트 스웨터 외 1건/)).toBeInTheDocument();
    await waitFor(() =>
      expect(container.querySelector('img[src="https://image.posselect.com/sweater.png"]')).toBeInTheDocument(),
    );

    expect(screen.getByRole("link", { name: "주문내역" })).toHaveAttribute("href", "#orders");
    expect(screen.getByRole("link", { name: "찜 목록" })).toHaveAttribute("href", "#wishlist");
    expect(screen.getByRole("link", { name: "배송지 관리" })).toHaveAttribute("href", "/mypage/addresses");
    expect(screen.getByRole("link", { name: "1:1 문의" })).toHaveAttribute("href", "/inquiries");
    expect(screen.getByRole("link", { name: "내 리뷰" })).toHaveAttribute("href", "/reviews");
    expect(screen.getByRole("link", { name: "내 정보 수정" })).toHaveAttribute("href", "/profile");
    expect(screen.queryByRole("button", { name: "회원 탈퇴" })).not.toBeInTheDocument();
  });

  it("찜 목록에서 단일 옵션 상품은 장바구니에 바로 담고 품절 상품은 비활성화한다", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/auth/onboarding") return json({ required: false });
      if (url === "/api/auth/me") return json({ email: "kim@example.com" });
      if (url.startsWith("/api/orders/mine")) return json([]);
      if (url.startsWith("/api/wishlists")) {
        return json({
          content: [
            { id: 1, productId: 10, productName: "머그컵", price: 9000, stockQuantity: 5, available: true },
            { id: 2, productId: 11, productName: "품절 텀블러", price: 12000, stockQuantity: 0, available: false },
          ],
          last: true,
        });
      }
      if (url === "/api/product-info/10") {
        return json({ id: 10, stockQuantity: 5, variants: [{ id: 1001, active: true, stockQuantity: 5 }] });
      }
      if (url === "/api/cart/items" && init?.method === "POST") {
        return json({ items: [] });
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<MyPage />);
    expect(await screen.findByText("머그컵")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "품절 텀블러 품절" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "머그컵 장바구니 담기" }));
    expect(await screen.findByRole("status")).toHaveTextContent("장바구니에 담았습니다.");
    expect(screen.getByRole("link", { name: "장바구니로 이동" })).toHaveAttribute(
      "href",
      "https://product.posselect.com/cart",
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/cart/items",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ variantId: 1001, quantity: 1 }),
      }),
    );
  });

  it("찜 삭제는 확인 창 없이 바로 삭제되고 되돌리기로 복원할 수 있다", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/auth/onboarding") return json({ required: false });
      if (url === "/api/auth/me") return json({ email: "kim@example.com" });
      if (url.startsWith("/api/orders/mine")) return json([]);
      if (url.startsWith("/api/wishlists") && !init?.method) {
        return json({
          content: [{ id: 1, productId: 20, productName: "노트북 거치대", price: 32000, available: true }],
          last: true,
        });
      }
      if (url === "/api/wishlists/20" && init?.method === "DELETE") {
        return new Response(null, { status: 200 });
      }
      if (url === "/api/wishlists?productId=20" && init?.method === "POST") {
        return json(99);
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<MyPage />);
    expect(await screen.findByText("노트북 거치대")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "노트북 거치대 삭제" }));
    expect(await screen.findByRole("status")).toHaveTextContent("찜 목록에서 삭제했습니다.");
    expect(screen.queryByRole("link", { name: /노트북 거치대/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "되돌리기" }));
    expect(await screen.findByRole("link", { name: /노트북 거치대/ })).toBeInTheDocument();
  });
});
