/**
 * customer.front에서 외부 쇼핑몰(product.front)로 연결되는 공통 URL 상수와 조합 유틸리티.
 *
 * `NEXT_PUBLIC_PRODUCT_FRONT_URL` 환경변수가 비어 있을 때의 운영 폴백을
 * `https://product.posselect.com` 한곳으로 통일해, 개발용 localhost 링크가 운영에 섞이는 것을 막는다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/122}
 */

export const PRODUCT_FRONT_URL =
  process.env.NEXT_PUBLIC_PRODUCT_FRONT_URL || "https://product.posselect.com";

/** 비회원 주문조회 진입 주소. */
export const GUEST_ORDER_URL = `${PRODUCT_FRONT_URL}/guest-order`;

/** 장바구니 진입 주소. */
export const CART_URL = `${PRODUCT_FRONT_URL}/cart`;

/**
 * 상품 상세 페이지 URL을 반환한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/122}
 */
export function productDetailUrl(productId: number): string {
  return `${PRODUCT_FRONT_URL}/products/${productId}`;
}

/**
 * 상품 상세 페이지의 리뷰 섹션 앵커 URL을 반환한다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/122}
 */
export function productReviewUrl(productId: number): string {
  return `${productDetailUrl(productId)}#product-reviews-heading`;
}
