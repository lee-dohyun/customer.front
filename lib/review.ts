/**
 * 내 리뷰 목록(gateway#333)에서 사용하는 타입과 표시 유틸리티.
 *
 * 리뷰 데이터는 product.api 응답을 그대로 표시하며, 프론트에서는 별점 문자열 포맷과
 * 상품 상세 링크 조합만 담당한다.
 *
 * @author leedohyun
 * @since 2026-12-17
 * @see {@link https://github.com/lee-dohyun/gateway/issues/333}
 */

export type ReviewStatus = "VISIBLE" | "HIDDEN" | (string & {});

export type ReviewItem = {
  id: number;
  productId: number;
  orderId: number;
  orderItemId: number;
  authorDisplayName: string;
  rating: number;
  content: string;
  status: ReviewStatus;
  reportCount: number;
  createdAt: string;
  updatedAt: string;
};

/** 내 리뷰 목록의 기본 페이지 크기(`/api/reviews/me?page=0&size=20`). */
export const REVIEW_PAGE_SIZE = 20;

const MAX_RATING = 5;

/**
 * 정수 별점(1~5)을 채워진 별과 빈 별 문자열로 변환한다.
 *
 * @author leedohyun
 * @since 2026-12-17
 * @see {@link https://github.com/lee-dohyun/gateway/issues/333}
 */
export function formatStarRating(rating: number): string {
  const clamped = Math.max(0, Math.min(MAX_RATING, Math.round(rating)));
  return "★".repeat(clamped) + "☆".repeat(MAX_RATING - clamped);
}

/**
 * 상품 상세 페이지 링크를 반환한다.
 *
 * @author leedohyun
 * @since 2026-12-17
 * @see {@link https://github.com/lee-dohyun/gateway/issues/333}
 */
export function reviewProductUrl(productId: number): string {
  const base = process.env.NEXT_PUBLIC_PRODUCT_FRONT_URL || "https://product.posselect.com";
  return `${base}/products/${productId}`;
}

/**
 * `X-Total-Count` 헤더 문자열에서 전체 리뷰 건수를 파싱한다.
 * 헤더가 없거나 숫자가 아니면 fallback 값을 반환한다.
 *
 * @author leedohyun
 * @since 2026-12-17
 * @see {@link https://github.com/lee-dohyun/gateway/issues/333}
 */
export function parseTotalCount(headerValue: string | null, fallback: number): number {
  if (headerValue === null) return fallback;
  const parsed = Number.parseInt(headerValue, 10);
  return Number.isNaN(parsed) || parsed < 0 ? fallback : parsed;
}
