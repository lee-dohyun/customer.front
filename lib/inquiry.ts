/**
 * 1:1 고객 문의(gateway#335)에서 사용하는 타입, 라벨 매핑, 입력/응답 파싱 유틸리티.
 *
 * 문의 데이터는 auth.api(`/api/inquiries`, `/api/inquiries/me`) 응답을 그대로 표시하며,
 * 프론트에서는 카테고리·상태 한글 라벨과 선택적 주문번호 파싱만 담당한다.
 *
 * @author leedohyun
 * @since 2026-12-17
 * @see {@link https://github.com/lee-dohyun/gateway/issues/335}
 */

export type InquiryCategory =
  | "ORDER"
  | "DELIVERY"
  | "PRODUCT"
  | "PAYMENT"
  | "ACCOUNT"
  | "OTHER";

export type InquiryStatus = "OPEN" | "ANSWERED" | (string & {});

export type InquiryItem = {
  id: number;
  orderId: number | null;
  category: InquiryCategory | (string & {});
  title: string;
  content: string;
  status: InquiryStatus;
  answerContent: string | null;
  answeredAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CreateInquiryRequest = {
  category: InquiryCategory;
  orderId: number | null;
  title: string;
  content: string;
};

/** 내 문의 목록의 기본 페이지 크기(`/api/inquiries/me?page=0&size=20`). */
export const INQUIRY_PAGE_SIZE = 20;

export const INQUIRY_TITLE_MAX_LENGTH = 200;
export const INQUIRY_CONTENT_MAX_LENGTH = 5000;

export const INQUIRY_CATEGORIES: readonly InquiryCategory[] = [
  "ORDER",
  "DELIVERY",
  "PRODUCT",
  "PAYMENT",
  "ACCOUNT",
  "OTHER",
];

export const inquiryCategoryLabel: Record<string, string> = {
  ORDER: "주문",
  DELIVERY: "배송",
  PRODUCT: "상품",
  PAYMENT: "결제/환불",
  ACCOUNT: "회원/계정",
  OTHER: "기타",
};

export const inquiryStatusLabel: Record<string, string> = {
  OPEN: "답변 대기",
  ANSWERED: "답변 완료",
};

export const inquiryStatusVariant: Record<string, "warning" | "success" | "neutral"> = {
  OPEN: "warning",
  ANSWERED: "success",
};

/**
 * `X-Total-Count` 헤더 문자열에서 전체 문의 건수를 파싱한다.
 * 헤더가 없거나 숫자가 아니면 fallback 값을 반환한다.
 *
 * @author leedohyun
 * @since 2026-12-17
 * @see {@link https://github.com/lee-dohyun/gateway/issues/335}
 */
export function parseTotalCount(headerValue: string | null, fallback: number): number {
  if (headerValue === null) return fallback;
  const parsed = Number.parseInt(headerValue, 10);
  return Number.isNaN(parsed) || parsed < 0 ? fallback : parsed;
}

/**
 * 선택적 주문번호 입력값을 양의 정수 또는 null로 파싱한다.
 * 공백이면 null을 반환하고, 숫자가 아니거나 1 미만이면 valid=false를 반환한다.
 *
 * @author leedohyun
 * @since 2026-12-17
 * @see {@link https://github.com/lee-dohyun/gateway/issues/335}
 */
export function parseOptionalOrderId(raw: string): { valid: boolean; value: number | null } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, value: null };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { valid: false, value: null };
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return { valid: false, value: null };
  }
  return { valid: true, value: parsed };
}
