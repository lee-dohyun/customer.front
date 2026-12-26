import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";

let mockSearchParams = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useSearchParams: () => mockSearchParams,
}));

import MyInquiriesPage from "./page";
import type { InquiryItem } from "@/lib/inquiry";

const makeInquiry = (overrides: Partial<InquiryItem> = {}): InquiryItem => ({
  id: 10,
  orderId: 500,
  category: "DELIVERY",
  title: "배송 일정 문의드립니다",
  content: "언제쯤 출고될까요?",
  status: "OPEN",
  answerContent: null,
  answeredAt: null,
  createdAt: "2026-12-10T05:30:00",
  updatedAt: "2026-12-10T05:30:00",
  ...overrides,
});

const jsonResponse = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });

beforeEach(() => {
  mockSearchParams = new URLSearchParams();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("1:1 문의 페이지 (/inquiries, gateway#335)", () => {
  it("내 문의 목록을 불러와 상태·카테고리·제목·본문·주문 링크를 표시한다", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse([makeInquiry()], 200, { "X-Total-Count": "1" }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<MyInquiriesPage />);

    expect(await screen.findByText("배송 일정 문의드립니다")).toBeInTheDocument();
    expect(screen.getByText("언제쯤 출고될까요?")).toBeInTheDocument();
    expect(screen.getByText("답변 대기")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "주문 #500" })).toHaveAttribute(
      "href",
      "/mypage/orders/500",
    );
    expect(screen.queryByText("운영자 답변")).not.toBeInTheDocument();

    expect(fetchMock).toHaveBeenCalledWith("/api/inquiries/me?page=0&size=20", {
      credentials: "include",
    });
  });

  it("답변 완료(ANSWERED) 문의는 운영자 답변 본문과 답변일을 함께 표시한다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse(
          [
            makeInquiry({
              id: 11,
              orderId: null,
              category: "PAYMENT",
              title: "환불 처리 확인 요청",
              content: "환불이 언제 완료되나요?",
              status: "ANSWERED",
              answerContent: "오늘 오후 중 카드 취소 처리 완료 예정입니다.",
              answeredAt: "2026-12-11T08:00:00",
            }),
          ],
          200,
          { "X-Total-Count": "1" },
        ),
      ),
    );

    render(<MyInquiriesPage />);

    expect(await screen.findByText("환불 처리 확인 요청")).toBeInTheDocument();
    expect(screen.getByText("답변 완료")).toBeInTheDocument();
    expect(screen.getByText("운영자 답변")).toBeInTheDocument();
    expect(screen.getByText("오늘 오후 중 카드 취소 처리 완료 예정입니다.")).toBeInTheDocument();
  });

  it("등록한 문의가 없으면 빈 상태 안내를 표시한다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse([], 200, { "X-Total-Count": "0" })),
    );

    render(<MyInquiriesPage />);

    expect(await screen.findByText("등록한 1:1 문의가 없습니다.")).toBeInTheDocument();
  });

  it("새 문의를 제출하면 POST /api/inquiries 호출 후 목록을 새로고침한다", async () => {
    let created = false;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/inquiries/me?page=0&size=20") {
        if (!created) {
          return jsonResponse([], 200, { "X-Total-Count": "0" });
        }
        return jsonResponse(
          [
            makeInquiry({
              id: 99,
              category: "PRODUCT",
              orderId: 777,
              title: "재고 입고 문의",
              content: "M 사이즈 재입고 일정이 궁금합니다.",
            }),
          ],
          200,
          { "X-Total-Count": "1" },
        );
      }
      if (url === "/api/inquiries" && init?.method === "POST") {
        created = true;
        return jsonResponse(
          makeInquiry({
            id: 99,
            category: "PRODUCT",
            orderId: 777,
            title: "재고 입고 문의",
            content: "M 사이즈 재입고 일정이 궁금합니다.",
          }),
          201,
        );
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<MyInquiriesPage />);

    expect(await screen.findByText("등록한 1:1 문의가 없습니다.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("문의 유형"), { target: { value: "PRODUCT" } });
    fireEvent.change(screen.getByLabelText("주문번호 (선택)"), { target: { value: "777" } });
    fireEvent.change(screen.getByLabelText("제목"), { target: { value: "재고 입고 문의" } });
    fireEvent.change(screen.getByLabelText("문의 내용"), {
      target: { value: "M 사이즈 재입고 일정이 궁금합니다." },
    });
    fireEvent.click(screen.getByRole("button", { name: "문의 등록" }));

    expect(await screen.findByText("재고 입고 문의")).toBeInTheDocument();
    expect(screen.getByText("문의가 등록되었습니다.")).toBeInTheDocument();
    expect(screen.getByLabelText("제목")).toHaveValue("");
    expect(screen.getByLabelText("문의 내용")).toHaveValue("");

    expect(fetchMock).toHaveBeenCalledWith("/api/inquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        category: "PRODUCT",
        orderId: 777,
        title: "재고 입고 문의",
        content: "M 사이즈 재입고 일정이 궁금합니다.",
      }),
    });
  });

  it("주문번호가 숫자가 아니면 POST 요청을 보내지 않고 검증 오류를 표시한다", async () => {
    const fetchMock = vi.fn(async () => jsonResponse([], 200, { "X-Total-Count": "0" }));
    vi.stubGlobal("fetch", fetchMock);

    render(<MyInquiriesPage />);

    expect(await screen.findByText("등록한 1:1 문의가 없습니다.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("주문번호 (선택)"), { target: { value: "abc" } });
    fireEvent.change(screen.getByLabelText("제목"), { target: { value: "주문 문의" } });
    fireEvent.change(screen.getByLabelText("문의 내용"), { target: { value: "확인 부탁드립니다." } });
    fireEvent.click(screen.getByRole("button", { name: "문의 등록" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "주문번호는 양의 정수로 입력해 주세요.",
    );
    expect(
      (fetchMock.mock.calls as unknown as [string, ...unknown[]][]).some(
        (call) => call[0] === "/api/inquiries",
      ),
    ).toBe(false);
  });

  it("문의 등록 실패 시 서버 에러 메시지를 표시한다", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/inquiries/me?page=0&size=20") {
        return jsonResponse([], 200, { "X-Total-Count": "0" });
      }
      if (url === "/api/inquiries" && init?.method === "POST") {
        return jsonResponse({ error: "문의 등록 권한이 없습니다." }, 403);
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<MyInquiriesPage />);

    expect(await screen.findByText("등록한 1:1 문의가 없습니다.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("제목"), { target: { value: "계정 문의" } });
    fireEvent.change(screen.getByLabelText("문의 내용"), { target: { value: "확인 요청합니다." } });
    fireEvent.click(screen.getByRole("button", { name: "문의 등록" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("문의 등록 권한이 없습니다.");
  });

  it("X-Total-Count가 20을 초과하면 페이지네이션으로 다음 페이지를 조회한다", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/inquiries/me?page=0&size=20") {
        return jsonResponse([makeInquiry({ id: 1, title: "1페이지 문의" })], 200, {
          "X-Total-Count": "25",
        });
      }
      if (url === "/api/inquiries/me?page=1&size=20") {
        return jsonResponse([makeInquiry({ id: 21, title: "2페이지 문의" })], 200, {
          "X-Total-Count": "25",
        });
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<MyInquiriesPage />);

    expect(await screen.findByText("1페이지 문의")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "2" }));

    await waitFor(() => {
      expect(screen.getByText("2페이지 문의")).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/inquiries/me?page=1&size=20", {
      credentials: "include",
    });
  });

  it("목록 조회 실패 시 에러 메시지를 표시하고 다시 시도로 재조회한다", async () => {
    let attempt = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/orders/mine?page=0&size=20") {
        return jsonResponse([]);
      }
      attempt += 1;
      if (attempt === 1) {
        return jsonResponse({ error: "일시적인 오류입니다." }, 500);
      }
      return jsonResponse([makeInquiry({ title: "재시도 후 문의" })], 200, {
        "X-Total-Count": "1",
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<MyInquiriesPage />);

    expect(await screen.findByText("일시적인 오류입니다.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));

    expect(await screen.findByText("재시도 후 문의")).toBeInTheDocument();
  });

  it("?orderId= 쿼리가 양의 정수이면 주문번호 입력칸을 미리 채운다 (customer.front#122)", async () => {
    mockSearchParams = new URLSearchParams("orderId=1234");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse([], 200, { "X-Total-Count": "0" })),
    );

    render(<MyInquiriesPage />);
    expect(await screen.findByLabelText("주문번호 (선택)")).toHaveValue("1234");
  });

  it("?orderId= 쿼리가 유효하지 않으면 주문번호 입력칸을 비워 둔다 (customer.front#122)", async () => {
    mockSearchParams = new URLSearchParams("orderId=abc");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse([], 200, { "X-Total-Count": "0" })),
    );

    render(<MyInquiriesPage />);
    expect(await screen.findByLabelText("주문번호 (선택)")).toHaveValue("");
  });

  it("최근 주문 드롭다운에서 주문을 선택하면 주문번호 입력칸이 채워진다 (gateway#463)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/orders/mine?page=0&size=20") {
          return jsonResponse([
            {
              id: 888,
              status: "PAID",
              totalPrice: 25000,
              itemCount: 1,
              representativeProductName: "코튼 셔츠",
              createdAt: "2026-12-20T01:00:00",
            },
          ]);
        }
        return jsonResponse([], 200, { "X-Total-Count": "0" });
      }),
    );

    render(<MyInquiriesPage />);
    const dropdown = await screen.findByLabelText("최근 주문 선택");
    fireEvent.change(dropdown, { target: { value: "888" } });
    expect(screen.getByLabelText("주문번호 (선택)")).toHaveValue("888");
  });

  it("답변 대기(OPEN) 문의를 인라인 수정하고 삭제할 수 있다 (gateway#463)", async () => {
    const calls: { url: string; method: string; body?: string }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const method = init?.method ?? "GET";
        calls.push({ url, method, body: init?.body ? String(init.body) : undefined });
        if (url === "/api/orders/mine?page=0&size=20") return jsonResponse([]);
        if (url === "/api/inquiries/me?page=0&size=20") {
          return jsonResponse([makeInquiry({ id: 10, status: "OPEN" })], 200, {
            "X-Total-Count": "1",
          });
        }
        if (url === "/api/inquiries/10" && method === "PUT") {
          return jsonResponse(makeInquiry({ id: 10, title: "수정된 제목" }));
        }
        if (url === "/api/inquiries/10" && method === "DELETE") {
          return new Response(null, { status: 204 });
        }
        return new Response(null, { status: 404 });
      }),
    );

    render(<MyInquiriesPage />);
    expect(await screen.findByText("배송 일정 문의드립니다")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "수정" }));
    fireEvent.change(screen.getByLabelText("수정 제목"), { target: { value: "수정된 제목" } });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(calls.some((c) => c.url === "/api/inquiries/10" && c.method === "PUT")).toBe(true);
    });

    fireEvent.click(await screen.findByRole("button", { name: "삭제" }));
    fireEvent.click(await screen.findByRole("button", { name: "삭제하기" }));

    await waitFor(() => {
      expect(calls.some((c) => c.url === "/api/inquiries/10" && c.method === "DELETE")).toBe(true);
    });
  });
});
