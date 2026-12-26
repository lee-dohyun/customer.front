/**
 * 전체 알림함(`/mypage/notifications`, gateway#463) 타입·라벨·필터·안전 링크 유틸리티.
 *
 * auth.api `GET /api/auth/notifications` 응답을 받아 표시하며, 외부·스크립트 URL 주입을 막기 위해
 * `https://*.posselect.com` 도메인 링크만 허용한다.
 *
 * @author leedohyun
 * @since 2026-12-26
 * @see {@link https://github.com/lee-dohyun/gateway/issues/463}
 */

export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  linkUrl: string | null;
  read: boolean;
  createdAt: string;
};

export type NotificationInboxResponse = {
  unreadCount: number;
  items: NotificationItem[];
  totalElements?: number;
  page?: number;
  size?: number;
  totalPages?: number;
};

export const NOTIFICATION_PAGE_SIZE = 20;

export const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  ORDER_PAID: "결제 완료",
  ORDER_SHIPPED: "배송 시작",
  ORDER_DELIVERED: "배송 완료",
  ORDER_REFUNDED: "환불 완료",
  CLAIM_REJECTED: "취소·반품 반려",
  EXCHANGE_SHIPPED: "교환 출고",
  ORDER_EXPIRED: "미결제 주문 만료",
  INQUIRY_ANSWERED: "1:1 문의 답변",
  RESTOCK_ALERT: "재입고 알림",
  PRODUCT_QUESTION_ANSWERED: "상품 Q&A 답변",
};

export const NOTIFICATION_TYPE_FILTER_OPTIONS: readonly { value: string; label: string }[] = [
  { value: "", label: "전체 유형" },
  { value: "ORDER_PAID", label: "결제 완료" },
  { value: "ORDER_SHIPPED", label: "배송 시작" },
  { value: "ORDER_DELIVERED", label: "배송 완료" },
  { value: "ORDER_REFUNDED", label: "환불 완료" },
  { value: "INQUIRY_ANSWERED", label: "1:1 문의 답변" },
  { value: "RESTOCK_ALERT", label: "재입고 알림" },
  { value: "PRODUCT_QUESTION_ANSWERED", label: "상품 Q&A 답변" },
];

export function notificationTypeLabel(type: string): string {
  return NOTIFICATION_TYPE_LABELS[type] ?? "알림";
}

/** 알림 이동 링크가 신뢰할 수 있는 PosSelect HTTPS 주소인지 검증한다. */
export function safeNotificationLink(linkUrl: string | null | undefined): string | null {
  if (!linkUrl) return null;
  try {
    const parsed = new URL(linkUrl);
    if (parsed.protocol !== "https:") return null;
    if (parsed.hostname === "posselect.com" || parsed.hostname.endsWith(".posselect.com")) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function buildNotificationsUrl(params: {
  page: number;
  size?: number;
  unreadOnly?: boolean;
  type?: string;
}): string {
  const qs = new URLSearchParams();
  qs.set("page", String(Math.max(0, params.page)));
  qs.set("size", String(params.size ?? NOTIFICATION_PAGE_SIZE));
  if (params.unreadOnly) {
    qs.set("unreadOnly", "true");
  }
  if (params.type) {
    qs.set("type", params.type);
  }
  return `/api/auth/notifications?${qs.toString()}`;
}
