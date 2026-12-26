/**
 * 마이페이지 주문 목록·상세(gateway#321)에서 쓰는 표시 규칙. 금액·상태는 order.api 응답을 그대로 보여 주고,
 * 여기서는 라벨과 조회 기간 계산만 한다.
 */

export const CANCEL_REASON_PAYMENT_EXPIRED = "PAYMENT_EXPIRED";

/** 주문 취소 사유 코드를 고객 표시 문구로 바꾼다. 알 수 없는 코드나 null 이면 null. */
export function cancelReasonLabel(reason?: string | null): string | null {
  if (reason === CANCEL_REASON_PAYMENT_EXPIRED) {
    return "결제 유효기간 만료로 자동 취소";
  }
  return null;
}

export const orderStatusLabel: Record<string, string> = {
  CREATED: "결제 대기",
  PAID: "결제 완료",
  PREPARING: "상품 준비 중",
  SHIPPED: "배송 중",
  DELIVERED: "배송 완료",
  CANCELLED: "주문 취소",
  REFUNDED: "환불 완료",
};

export const orderStatusVariant: Record<string, "warning" | "success" | "neutral"> = {
  CREATED: "warning",
  PAID: "success",
  PREPARING: "neutral",
  SHIPPED: "neutral",
  DELIVERED: "success",
  CANCELLED: "neutral",
  REFUNDED: "neutral",
};

export type OrderSummary = {
  id: number;
  status: string;
  totalPrice: number;
  itemCount: number;
  representativeProductName?: string | null;
  createdAt: string;
  expiresAt?: string | null;
  cancelReason?: string | null;
};

export const refundStatusLabel: Record<string, string> = {
  COMPLETED: "환불 완료",
  REQUESTED: "환불 요청",
  PENDING: "환불 처리 중",
  FAILED: "환불 실패",
};

/**
 * 주문 목록 한 줄에 표시할 상품 요약 문구를 만든다.
 * order.api 가 `representativeProductName` 을 내려주기 전이나 값이 비어 있을 때도
 * 기존 `상품 N종` 표기로 안전하게 폴백한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/122}
 */
export function orderSummaryTitle(order: {
  representativeProductName?: string | null;
  itemCount: number;
}): string {
  const name = order.representativeProductName?.trim();
  if (!name) {
    return `상품 ${order.itemCount}종`;
  }
  return order.itemCount > 1 ? `${name} 외 ${order.itemCount - 1}건` : name;
}

/**
 * 주문이 아직 결제 가능한 상태(`CREATED` 이고 만료되지 않음)인지 판정한다.
 * `expiresAt` 이 없으면 만료 전으로 보아 배포 순서와 무관하게 결제 버튼을 노출한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/122}
 */
export function isPayableOrder(
  order: { status: string; expiresAt?: string | null },
  now: Date = new Date(),
): boolean {
  if (order.status !== "CREATED") {
    return false;
  }
  if (!order.expiresAt) {
    return true;
  }
  return serverTime(order.expiresAt).getTime() > now.getTime();
}

/**
 * 미결제(`CREATED`) 주문의 `expiresAt` 이 현재 시각을 지났는지 판정한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/122}
 */
export function isOrderPaymentExpired(
  order: { status: string; expiresAt?: string | null },
  now: Date = new Date(),
): boolean {
  return (
    order.status === "CREATED" &&
    Boolean(order.expiresAt) &&
    serverTime(order.expiresAt!).getTime() <= now.getTime()
  );
}

/**
 * 결제 만료 시각까지 남은 시간을 한국어 안내 문구로 바꾼다. 이미 만료됐으면 null.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/122}
 */
export function formatRemainingTime(expiresAt: string, now: Date = new Date()): string | null {
  const diffMs = serverTime(expiresAt).getTime() - now.getTime();
  if (diffMs <= 0) {
    return null;
  }
  const totalMinutes = Math.ceil(diffMs / 60000);
  if (totalMinutes < 60) {
    return `약 ${totalMinutes}분 남음`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes > 0 ? `약 ${hours}시간 ${minutes}분 남음` : `약 ${hours}시간 남음`;
}

export const shipmentStatusLabel: Record<string, string> = {
  PREPARING: "출고 준비 중",
  SHIPPED: "배송 중",
  DELIVERED: "배송 완료",
};

export type DeliveryStep = {
  label: string;
  status: "done" | "active" | "pending";
  /** order.api 가 주는 시각. 없으면 null 이고 화면에도 비워 둔다. */
  at: string | null;
};

/**
 * 주문 상세의 배송 진행 단계.
 *
 * 문의하지 않고도 어디까지 왔는지 알 수 있게 한다. 상품 준비를 시작한 시각과 주문을 취소한 시각은
 * order.api 응답에 없어 표시하지 않는다(데이터 부재로 미구현). 결제 대기는 아직 배송 단계가 아니고,
 * 모르는 상태도 단계를 지어내지 않고 null 을 준다.
 *
 * @author leedohyun
 * @since 2026-12-26
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/118}
 */
export function deliveryProgress(order: {
  status: string;
  paidAt: string | null;
  shipment: { shippedAt: string | null; deliveredAt: string | null } | null;
}): { summary: string; steps: DeliveryStep[] } | null {
  if (order.status === "CANCELLED") return { summary: "취소된 주문입니다.", steps: [] };
  if (order.status === "REFUNDED") return { summary: "환불된 주문입니다.", steps: [] };

  const stages = [
    { status: "PAID", label: "결제 완료", at: order.paidAt },
    { status: "PREPARING", label: "상품 준비", at: null },
    { status: "SHIPPED", label: "배송 중", at: order.shipment?.shippedAt ?? null },
    { status: "DELIVERED", label: "배송 완료", at: order.shipment?.deliveredAt ?? null },
  ];
  const current = stages.findIndex((stage) => stage.status === order.status);
  if (current < 0) return null;
  return {
    summary: `지금 단계: ${stages[current].label}`,
    steps: stages.map(({ label, at }, i) => {
      if (i > current) return { label, status: "pending", at: null };
      return { label, status: i === current ? "active" : "done", at };
    }),
  };
}

/**
 * order.api 의 시각 문자열을 Date 로. order.api 는 파드 시간대(UTC)의 LocalDateTime 을 오프셋 없이
 * 내려 준다("2026-10-04T07:13:28.85"). 그대로 new Date() 에 넣으면 브라우저가 한국 시각으로 읽어
 * 9시간 이르게 보인다 — 오프셋이 없으면 UTC 로 해석한다.
 */
export function serverTime(s: string): Date {
  return new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(s) ? s : `${s}Z`);
}

/** 목록의 기간 선택지. months 가 null 이면 전체 기간. */
export const ORDER_PERIODS: { label: string; months: number | null }[] = [
  { label: "전체", months: null },
  { label: "1개월", months: 1 },
  { label: "3개월", months: 3 },
  { label: "6개월", months: 6 },
  { label: "1년", months: 12 },
];

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * 오늘(브라우저 날짜)을 끝으로 하는 조회 기간. order.api 는 한국 날짜로 받아 양 끝을 포함한다.
 * 월말 보정은 Date 에 맡긴다(3/31 의 1개월 전 = 3/3 이 되는 식의 넘침을 피하려고 일자를 먼저 1로 둔다).
 */
export function periodRange(months: number | null, today: Date): { from?: string; to?: string } {
  if (months === null) return {};
  const start = new Date(today.getFullYear(), today.getMonth() - months, 1);
  const lastDay = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  start.setDate(Math.min(today.getDate(), lastDay));
  return { from: ymd(start), to: ymd(today) };
}

/** `/api/orders/mine` 요청 주소. 페이지는 0부터. */
export function myOrdersUrl(months: number | null, page: number, size: number, today: Date): string {
  const { from, to } = periodRange(months, today);
  const q = new URLSearchParams();
  if (from) q.set("from", from);
  if (to) q.set("to", to);
  q.set("page", String(page));
  q.set("size", String(size));
  return `/api/orders/mine?${q.toString()}`;
}

/**
 * 배송 조회 링크. 택배사별 조회 주소는 관리자가 자유 입력하는 택배사 이름에 맞춰 추측해야 해서 쓰지 않고,
 * 택배사 이름과 운송장 번호로 검색 결과를 연다(검색 결과에 배송 조회 상자가 나온다).
 */
export function trackingSearchUrl(carrier: string, trackingNumber: string): string {
  return `https://search.naver.com/search.naver?query=${encodeURIComponent(`${carrier} ${trackingNumber}`)}`;
}
