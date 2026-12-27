import { afterEach, describe, expect, it, vi } from "vitest";
import {
  deduplicateProductIds,
  fetchProductThumbnails,
  resolvePurchasableVariant,
} from "./products";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("deduplicateProductIds", () => {
  it("양의 정수 ID 만 순서를 유지해 중복 제거한다", () => {
    expect(deduplicateProductIds([3, 1, 3, 0, -2, null, undefined, 2, 1.5])).toEqual([3, 1, 2]);
  });
});

describe("fetchProductThumbnails", () => {
  it("중복 제거된 ID 로 요약 API 를 배치 호출해 썸네일 맵을 만든다", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify([
          { id: 10, thumbnailUrl: "https://image.posselect.com/10.png" },
          { id: 20, thumbnailUrl: null },
          { id: 30, thumbnailUrl: "  " },
        ]),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const map = await fetchProductThumbnails([10, 20, 10, 30]);
    expect(fetchMock).toHaveBeenCalledWith("/api/product-summaries?ids=10,20,30", {
      credentials: "include",
    });
    expect(map).toEqual({ 10: "https://image.posselect.com/10.png" });
  });

  it("응답 실패나 네트워크 오류에도 빈 맵으로 안전하게 폴백한다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 502 })));
    expect(await fetchProductThumbnails([1, 2])).toEqual({});

    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    expect(await fetchProductThumbnails([1, 2])).toEqual({});
  });
});

describe("resolvePurchasableVariant", () => {
  it("활성·재고 있음 옵션이 하나면 그 ID 를 반환한다", () => {
    expect(
      resolvePurchasableVariant([
        { id: 1, active: false, stockQuantity: 10 },
        { id: 2, active: true, stockQuantity: 0 },
        { id: 3, active: true, stockQuantity: 5 },
      ]),
    ).toEqual({ kind: "single", variantId: 3 });
  });

  it("활성·재고 있음 옵션이 둘 이상이면 multiple 을 반환한다", () => {
    expect(
      resolvePurchasableVariant([
        { id: 1, active: true, stockQuantity: 3 },
        { id: 2, active: true, stockQuantity: 2 },
      ]),
    ).toEqual({ kind: "multiple" });
  });

  it("구매 가능한 옵션이 없으면 sold_out 을 반환한다", () => {
    expect(resolvePurchasableVariant([{ id: 1, active: true, stockQuantity: 0 }])).toEqual({
      kind: "sold_out",
    });
    expect(resolvePurchasableVariant([])).toEqual({ kind: "sold_out" });
  });
});
