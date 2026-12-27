import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import OrderDetailPage from "./page";

vi.mock("next/navigation", () => ({ useParams: () => ({ id: "42" }) }));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const base = {
  id: 42,
  status: "SHIPPED",
  ordererName: "홍길동",
  recipientName: "홍길동",
  recipientPhone: "010-1234-5678",
  zipCode: "04524",
  address1: "서울시 중구 세종대로 110",
  address2: "1층",
  shippingAddress: "서울시 중구 세종대로 110 1층",
  subtotalPrice: 33200,
  discountAmount: 664,
  shippingFee: 3000,
  totalPrice: 35536,
  gradeCode: "SILVER",
  items: [{ orderItemId: 7, claimedQuantity: 0, productId: 9030, productName: "퓨어原 단백질 트리트먼트", price: 16600, quantity: 2, sellerName: "포스셀렉트" }],
  createdAt: "2026-10-14T01:00:00",
  paidAt: "2026-10-14T01:01:00",
  shipment: {
    carrier: "CJ대한통운",
    trackingNumber: "123456789012",
    status: "SHIPPED",
    shippedAt: "2026-10-15T01:00:00",
    deliveredAt: null,
  },
  claims: [],
};

function mockOrder(response: Response) {
  vi.stubGlobal("fetch", vi.fn(async () => response));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("주문 상세 (gateway#321)", () => {
  it("상품·금액(할인·배송비 포함)·배송지·운송장을 보여 준다", async () => {
    mockOrder(json(base));
    render(<OrderDetailPage />);

    expect(await screen.findByText("퓨어原 단백질 트리트먼트 × 2")).toBeInTheDocument();
    expect(screen.getByText("상품 합계: 33,200원")).toBeInTheDocument();
    expect(screen.getByText("회원 등급 할인: -664원")).toBeInTheDocument();
    expect(screen.getByText("배송비: +3,000원")).toBeInTheDocument();
    expect(screen.getByText("결제 금액: 35,536원")).toBeInTheDocument();
    expect(screen.getByText(/배송 중 · CJ대한통운 123456789012/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "배송 조회" })).toHaveAttribute(
      "href",
      expect.stringContaining("search.naver.com"),
    );
  });

  it("운송장 등록 전이면 출고 전 안내를 보여 준다", async () => {
    mockOrder(json({ ...base, status: "PAID", shipment: null, shippingFee: 0, discountAmount: 0 }));
    render(<OrderDetailPage />);

    expect(await screen.findByText("아직 출고 전입니다. 운송장이 등록되면 여기에 표시됩니다.")).toBeInTheDocument();
    expect(screen.getByText("배송비: 무료")).toBeInTheDocument();
    expect(screen.queryByText(/회원 등급 할인/)).not.toBeInTheDocument();
  });

  it("남의 주문(404)이면 찾을 수 없다고 안내한다", async () => {
    mockOrder(new Response(null, { status: 404 }));
    render(<OrderDetailPage />);

    expect(await screen.findByText("주문을 찾을 수 없습니다.")).toBeInTheDocument();
  });

  it("출고 전(결제 완료·운송장 없음)이면 상품을 골라 취소하고, 같은 폼의 재시도는 같은 멱등 키로 보낸다 (gateway#320)", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    let created = false;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (init?.method === "POST") {
        created = true;
        return json({ id: 1 }, 201);
      }
      return json({
        ...base, status: "PAID", shipment: null,
        items: [{ ...base.items[0], claimedQuantity: created ? 1 : 0 }],
        claims: created ? [{ id: 1, type: "CANCEL", status: "COMPLETED", reasonType: "CHANGE_OF_MIND", reasonDetail: null,
          items: [{ orderItemId: 7, productName: "퓨어原 단백질 트리트먼트", quantity: 1 }], refundAmount: 16268,
          returnShippingFee: 0, rejectReason: null, createdAt: "2026-10-14T01:00:00" }] : [],
      });
    }));
    render(<OrderDetailPage />);

    (await screen.findByRole("button", { name: "주문 취소" })).click();
    const select = await screen.findByLabelText("퓨어原 단백질 트리트먼트");
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.change(select, { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "취소하기" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("선택한 상품을 취소할까요?");
    fireEvent.click(screen.getByRole("button", { name: "취소 확정" }));

    expect(await screen.findByText("환불 16,268원")).toBeInTheDocument();
    const post = calls.find((c) => c.init?.method === "POST");
    expect(post?.url).toBe("/api/orders/42/claims");
    expect(JSON.parse(String(post?.init?.body))).toEqual({
      type: "CANCEL", reasonType: null, reasonDetail: null, items: [{ orderItemId: 7, quantity: 1 }],
    });
    expect((post?.init?.headers as Record<string, string>)["Idempotency-Key"]).toBeTruthy();
  });

  it("배송 중이면 신청 버튼 없이 안내만 보인다", async () => {
    mockOrder(json(base));
    render(<OrderDetailPage />);

    expect(await screen.findByText(/출고 전에는 취소, 배송 완료 후 7일 안에는 반품·교환/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "주문 취소" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "반품 신청" })).not.toBeInTheDocument();
  });

  it("반려된 신청은 사유를 보여 준다", async () => {
    mockOrder(json({ ...base, status: "DELIVERED", shipment: { ...base.shipment, status: "DELIVERED", deliveredAt: "2020-01-01T00:00:00" },
      claims: [{ id: 3, type: "RETURN", status: "REJECTED", reasonType: "CHANGE_OF_MIND", reasonDetail: null,
        items: [{ orderItemId: 7, productName: "퓨어原 단백질 트리트먼트", quantity: 1 }], refundAmount: null,
        returnShippingFee: null, rejectReason: "사용 흔적이 있습니다", createdAt: "2026-10-14T01:00:00" }] }));
    render(<OrderDetailPage />);

    expect(await screen.findByText("반려 사유: 사용 흔적이 있습니다")).toBeInTheDocument();
  });

  it("배송 완료 7일 안이면 교환 옵션을 골라 교환을 신청한다 (gateway#320)", async () => {
    const posts: unknown[] = [];
    const delivered = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().replace("Z", "");
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/exchange-options")) {
        return json([{ orderItemId: 7, productName: "퓨어原 단백질 트리트먼트", options: [{ variantId: 202, label: "블랙 / L", stockQuantity: 3 }] }]);
      }
      if (init?.method === "POST") {
        posts.push(JSON.parse(String(init.body)));
        return json({ id: 9 }, 201);
      }
      return json({ ...base, status: "DELIVERED", shipment: { ...base.shipment, status: "DELIVERED", deliveredAt: delivered } });
    }));
    render(<OrderDetailPage />);

    (await screen.findByRole("button", { name: "교환 신청" })).click();
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.change(await screen.findByLabelText("퓨어原 단백질 트리트먼트"), { target: { value: "1" } });
    await screen.findByRole("option", { name: "블랙 / L" });
    fireEvent.change(screen.getByLabelText("퓨어原 단백질 트리트먼트 교환 옵션"), { target: { value: "202" } });
    expect(screen.queryByRole("option", { name: "단순 변심" })).not.toBeInTheDocument();
    screen.getByRole("button", { name: "교환 신청하기" }).click();

    await vi.waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({
      type: "EXCHANGE", reasonType: "DEFECTIVE", reasonDetail: null,
      items: [{ orderItemId: 7, quantity: 1, exchangeVariantId: 202 }],
    });
  });

  it("결제 유효기간 만료로 자동 취소된 주문은 사유를 표시하고 일반 취소 주문은 표시하지 않는다 (order.api#91)", async () => {
    mockOrder(json({ ...base, status: "CANCELLED", shipment: null, paidAt: null, cancelReason: "PAYMENT_EXPIRED" }));
    render(<OrderDetailPage />);

    expect(await screen.findByText("결제 유효기간 만료로 자동 취소")).toBeInTheDocument();
    cleanup();

    mockOrder(json({ ...base, status: "CANCELLED", shipment: null, paidAt: null, cancelReason: null }));
    render(<OrderDetailPage />);

    expect(await screen.findByText("주문 #42")).toBeInTheDocument();
    expect(screen.queryByText("결제 유효기간 만료로 자동 취소")).not.toBeInTheDocument();
  });
});

describe("주문 상세 확장 기능 (customer.front#122)", () => {
  it("주문 상품명 링크와 이 주문으로 1:1 문의하기 링크를 제공한다", async () => {
    mockOrder(json(base));
    render(<OrderDetailPage />);

    expect(await screen.findByRole("link", { name: /퓨어原 단백질 트리트먼트/ })).toHaveAttribute(
      "href",
      "https://product.posselect.com/products/9030",
    );
    expect(screen.getByRole("link", { name: "이 주문으로 1:1 문의하기" })).toHaveAttribute(
      "href",
      "/inquiries?orderId=42",
    );
  });

  it("미결제(CREATED) 미만료 주문은 결제 기한과 결제하기 버튼을 보여 주고 결제 후 다시 조회한다", async () => {
    const expiresAt = new Date(Date.now() + 20 * 60 * 1000).toISOString().replace("Z", "");
    let paid = false;
    const calls: { url: string; method?: string }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, method: init?.method });
        if (url === "/api/orders/42/pay" && init?.method === "POST") {
          paid = true;
          return json({ ...base, status: "PAID" });
        }
        return json({
          ...base,
          status: paid ? "PAID" : "CREATED",
          shipment: null,
          paidAt: paid ? "2026-12-25T10:00:00" : null,
          expiresAt: paid ? null : expiresAt,
        });
      }),
    );

    render(<OrderDetailPage />);
    expect(await screen.findByText(/결제 기한:/)).toBeInTheDocument();
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.click(screen.getByRole("button", { name: "결제하기" }));

    expect(await screen.findByText("지금 단계: 결제 완료")).toBeInTheDocument();
    expect(calls.some((c) => c.url === "/api/orders/42/pay" && c.method === "POST")).toBe(true);
  });

  it("미결제 주문 결제 실패 시 오류 메시지를 표시한다", async () => {
    const expiresAt = new Date(Date.now() + 20 * 60 * 1000).toISOString().replace("Z", "");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/api/orders/42/pay" && init?.method === "POST") {
          return new Response("재고가 부족하여 결제할 수 없습니다.", { status: 409 });
        }
        return json({ ...base, status: "CREATED", shipment: null, paidAt: null, expiresAt });
      }),
    );

    render(<OrderDetailPage />);
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.click(await screen.findByRole("button", { name: "결제하기" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("재고가 부족하여 결제할 수 없습니다.");
  });

  it("만료된 미결제(CREATED) 주문은 결제하기 버튼을 숨기고 만료 안내를 표시한다", async () => {
    const expiresAt = new Date(Date.now() - 5 * 60 * 1000).toISOString().replace("Z", "");
    mockOrder(json({ ...base, status: "CREATED", shipment: null, paidAt: null, expiresAt }));
    render(<OrderDetailPage />);

    expect(await screen.findByText("결제 유효기간이 만료되었습니다.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "결제하기" })).not.toBeInTheDocument();
  });

  it("배송 완료 주문의 잔여 수량이 있는 상품만 리뷰 작성 링크를 보여 준다", async () => {
    mockOrder(
      json({
        ...base,
        status: "DELIVERED",
        items: [
          { ...base.items[0], orderItemId: 7, productId: 9030, productName: "작성 가능 상품", quantity: 2, claimedQuantity: 1 },
          { ...base.items[0], orderItemId: 8, productId: 9031, productName: "전량 취소 상품", quantity: 1, claimedQuantity: 1 },
        ],
      }),
    );
    render(<OrderDetailPage />);

    const reviewLinks = await screen.findAllByRole("link", { name: "리뷰 작성" });
    expect(reviewLinks).toHaveLength(1);
    expect(reviewLinks[0]).toHaveAttribute(
      "href",
      "https://product.posselect.com/products/9030#product-reviews-heading",
    );
  });

  it("refund 정보가 있으면 환불 내역 카드를 표시한다", async () => {
    mockOrder(
      json({
        ...base,
        status: "REFUNDED",
        refund: {
          amount: 35536,
          reason: "단순 변심 전체 환불",
          status: "COMPLETED",
          refundedAt: "2026-10-16T03:00:00",
        },
      }),
    );
    render(<OrderDetailPage />);

    expect(await screen.findByText("환불 내역")).toBeInTheDocument();
    expect(screen.getByText("환불 금액: 35,536원")).toBeInTheDocument();
    expect(screen.getByText("사유: 단순 변심 전체 환불")).toBeInTheDocument();
  });

  it("교환 운송장 번호가 있으면 외부 배송 조회 링크 버튼을 표시한다", async () => {
    mockOrder(
      json({
        ...base,
        status: "DELIVERED",
        claims: [
          {
            id: 12,
            type: "EXCHANGE",
            status: "COMPLETED",
            reasonType: "DEFECTIVE",
            reasonDetail: null,
            items: [{ orderItemId: 7, productName: "퓨어原 단백질 트리트먼트", quantity: 1, exchangeOptionLabel: "블랙 / L" }],
            refundAmount: null,
            returnShippingFee: null,
            rejectReason: null,
            createdAt: "2026-10-16T01:00:00",
            exchangeCarrier: "CJ대한통운",
            exchangeTrackingNumber: "987654321098",
          },
        ],
      }),
    );
    render(<OrderDetailPage />);

    const link = await screen.findByRole("link", { name: "교환 배송 조회" });
    expect(link).toHaveAttribute(
      "href",
      "https://search.naver.com/search.naver?query=CJ%EB%8C%80%ED%95%9C%ED%86%B5%EC%9A%B4%20987654321098",
    );
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("다시 담기 성공과 부분 실패를 처리하고 장바구니 변경 이벤트를 발생시킨다 (gateway#463)", async () => {
    const dispatched: string[] = [];
    const listener = () => dispatched.push("posselect:cart-change");
    window.addEventListener("posselect:cart-change", listener);

    const calls: { url: string; body?: string }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/api/cart/items" && init?.method === "POST") {
          const body = String(init.body);
          calls.push({ url, body });
          if (body.includes('"variantId":501')) {
            return json({ items: [] }, 200);
          }
          return json({ error: "품절" }, 409);
        }
        return json({
          ...base,
          status: "DELIVERED",
          items: [
            { ...base.items[0], orderItemId: 7, productId: 9030, variantId: 501, productName: "정상 상품", quantity: 1 },
            { ...base.items[0], orderItemId: 8, productId: 9031, variantId: 502, productName: "품절 상품", quantity: 1 },
          ],
        });
      }),
    );

    render(<OrderDetailPage />);
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.click(await screen.findByRole("button", { name: "전체 다시 담기" }));

    expect(await screen.findByText(/1개 담기 완료, 1개는 담지 못했습니다/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "장바구니로 이동" })).toHaveAttribute(
      "href",
      "https://product.posselect.com/cart",
    );
    expect(calls).toHaveLength(2);
    expect(dispatched).toEqual(["posselect:cart-change"]);

    window.removeEventListener("posselect:cart-change", listener);
  });
});

describe("배송 진행 단계 (customer.front#118)", () => {
  it("지금 단계와 API 에 있는 날짜만 보여 주고, 주문 번호가 h1 이다", async () => {
    mockOrder(json(base));
    render(<OrderDetailPage />);

    expect(await screen.findByText("지금 단계: 배송 중")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("주문 #42");
    const step = (label: string) => screen.getByText(label, { selector: ".timeline-label" }).parentElement!;
    expect(step("결제 완료").querySelector(".timeline-time")).not.toBeNull();
    expect(step("상품 준비").querySelector(".timeline-time")).toBeNull();
    expect(step("배송 중").querySelector(".timeline-time")).not.toBeNull();
    expect(step("배송 완료").querySelector(".timeline-time")).toBeNull();
  });

  it.each([
    ["CANCELLED", "취소된 주문입니다."],
    ["REFUNDED", "환불된 주문입니다."],
  ])("%s 주문은 단계 대신 그 상태를 보여 준다", async (status, text) => {
    mockOrder(json({ ...base, status }));
    render(<OrderDetailPage />);

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByText(/지금 단계/)).not.toBeInTheDocument();
  });

  it("주문을 못 불러와도 h1 이 있다", async () => {
    mockOrder(new Response(null, { status: 404 }));
    render(<OrderDetailPage />);

    expect(await screen.findByText("주문을 찾을 수 없습니다.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("주문 #42");
  });

  it("주문 품목의 상품 썸네일을 배치 조회해 상품 링크 안에 함께 표시한다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/orders/42") return json(base);
        if (url === "/api/product-summaries?ids=9030") {
          return json([{ id: 9030, thumbnailUrl: "https://image.posselect.com/treatment.png" }]);
        }
        return new Response(null, { status: 404 });
      }),
    );
    render(<OrderDetailPage />);

    const { waitFor } = await import("@testing-library/react");
    const link = await screen.findByRole("link", { name: /퓨어原 단백질 트리트먼트/ });
    expect(link).toHaveAttribute("href", "https://product.posselect.com/products/9030");
    await waitFor(() =>
      expect(link.querySelector("img")).toHaveAttribute("src", "https://image.posselect.com/treatment.png"),
    );
  });
});
