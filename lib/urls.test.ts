import { describe, expect, it } from "vitest";
import { GUEST_ORDER_URL, PRODUCT_FRONT_URL, productDetailUrl, productReviewUrl } from "./urls";

describe("urls (customer.front#122)", () => {
  it("기본 상품 프론트 URL 폴백은 운영 주소이며 localhost:3002 가 아니다", () => {
    expect(PRODUCT_FRONT_URL).toBe("https://product.posselect.com");
    expect(PRODUCT_FRONT_URL).not.toContain("localhost:3002");
  });

  it("상품 상세·리뷰 앵커·비회원 주문조회 URL을 조합한다", () => {
    expect(productDetailUrl(9030)).toBe("https://product.posselect.com/products/9030");
    expect(productReviewUrl(9030)).toBe(
      "https://product.posselect.com/products/9030#product-reviews-heading",
    );
    expect(GUEST_ORDER_URL).toBe("https://product.posselect.com/guest-order");
  });
});
