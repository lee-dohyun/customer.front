/**
 * 상품 공개 요약/옵션 조회 보조 유틸리티.
 *
 * 주문 목록(#115)·주문 상세(#118)의 상품 썸네일 보강과 찜 목록(#115)의 장바구니 담기 시
 * 실제 product.api 공개 응답을 같은 오리진 프록시(`/api/product-summaries`, `/api/product-info/{id}`)로
 * 조회한다. 실패하거나 값이 없을 때 가짜 이미지·옵션을 만들어 내지 않고 안전하게 폴백한다.
 *
 * @author antigravity
 * @since 2026-12-27
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/115}
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/118}
 */

export type ProductSummaryLite = {
  id: number;
  thumbnailUrl?: string | null;
};

export type ProductVariantLite = {
  id: number;
  active: boolean;
  stockQuantity: number;
};

export type ProductInfoLite = {
  id: number;
  stockQuantity: number;
  thumbnailUrl?: string | null;
  variants: ProductVariantLite[];
};

const MAX_BATCH_IDS = 50;

/** 양의 정수 상품 ID만 중복 제거해 반환한다. */
export function deduplicateProductIds(ids: ReadonlyArray<number | null | undefined>): number[] {
  const seen = new Set<number>();
  const result: number[] = [];
  for (const id of ids) {
    if (typeof id === "number" && Number.isInteger(id) && id > 0 && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

/**
 * 여러 상품 ID 의 썸네일 URL 을 50개 단위로 배치 조회한다.
 * 네트워크 오류나 일부 상품 미존재 시에도 예외를 던지지 않고 조회된 결과만 돌려준다.
 *
 * @author antigravity
 * @since 2026-12-27
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/115}
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/118}
 */
export async function fetchProductThumbnails(
  ids: ReadonlyArray<number | null | undefined>,
): Promise<Record<number, string>> {
  const deduped = deduplicateProductIds(ids);
  if (deduped.length === 0) return {};

  const thumbnails: Record<number, string> = {};
  for (let i = 0; i < deduped.length; i += MAX_BATCH_IDS) {
    const chunk = deduped.slice(i, i + MAX_BATCH_IDS);
    try {
      const res = await fetch(`/api/product-summaries?ids=${chunk.join(",")}`, {
        credentials: "include",
      });
      if (!res.ok) continue;
      const items = (await res.json()) as ProductSummaryLite[];
      if (!Array.isArray(items)) continue;
      for (const item of items) {
        if (
          typeof item?.id === "number" &&
          typeof item?.thumbnailUrl === "string" &&
          item.thumbnailUrl.trim().length > 0
        ) {
          thumbnails[item.id] = item.thumbnailUrl.trim();
        }
      }
    } catch {
      // 썸네일을 못 받아와도 주문 목록·상세 본문은 그대로 보여 준다.
    }
  }
  return thumbnails;
}

export type VariantResolution =
  | { kind: "single"; variantId: number }
  | { kind: "multiple" }
  | { kind: "sold_out" };

/**
 * 찜한 상품의 바로 담기 가능 여부를 판정한다.
 *
 * 구매 가능한 활성 옵션이 정확히 하나일 때만 바로 장바구니에 담는다. 옵션이 여러 개이면
 * 임의로 색상/사이즈를 고르지 않고 상품 상세로 안내해 오주문을 막는다.
 *
 * @author antigravity
 * @since 2026-12-27
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/115}
 */
export function resolvePurchasableVariant(
  variants: ReadonlyArray<ProductVariantLite>,
): VariantResolution {
  const available = variants.filter((v) => v.active && v.stockQuantity > 0 && v.id > 0);
  if (available.length === 0) return { kind: "sold_out" };
  if (available.length === 1) return { kind: "single", variantId: available[0].id };
  return { kind: "multiple" };
}
