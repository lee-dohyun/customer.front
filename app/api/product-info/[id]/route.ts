import { NextResponse } from "next/server";

const PRODUCT_API_BASE =
  process.env.PRODUCT_API_INTERNAL_URL || "http://product-api.customer.svc.cluster.local:8080";

type UpstreamVariant = {
  id: number;
  active?: boolean;
  stockQuantity?: number | null;
};

type UpstreamImage = {
  url?: string | null;
};

type UpstreamProduct = {
  id: number;
  stockQuantity?: number | null;
  images?: UpstreamImage[] | null;
  variants?: UpstreamVariant[] | null;
};

/**
 * 단일 공개 상품의 옵션/재고 정보 프록시 (`GET /api/product-info/{id}`).
 *
 * 찜 목록(#115)에서 바로 장바구니에 담을 때 `POST /api/cart/items` 에 필요한 활성 `variantId` 와
 * 재고를 조회하기 위해 공개 LIVE 상품 정보만 인증 헤더 없이 중계한다.
 *
 * @author antigravity
 * @since 2026-12-27
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/115}
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
  }
  const numericId = Number(id);
  if (!Number.isSafeInteger(numericId) || numericId <= 0) {
    return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
  }

  try {
    const res = await fetch(`${PRODUCT_API_BASE}/api/products/${numericId}`, {
      cache: "no-store",
    });
    if (res.status === 404) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    if (!res.ok) {
      return NextResponse.json({ error: "Failed to fetch product" }, { status: 502 });
    }
    const data = (await res.json()) as UpstreamProduct;
    const thumbnailUrl = data.images?.[0]?.url ?? null;
    const variants = Array.isArray(data.variants)
      ? data.variants.map((v) => ({
          id: v.id,
          active: v.active === true,
          stockQuantity: typeof v.stockQuantity === "number" ? v.stockQuantity : 0,
        }))
      : [];
    return NextResponse.json({
      id: data.id,
      stockQuantity: typeof data.stockQuantity === "number" ? data.stockQuantity : 0,
      thumbnailUrl,
      variants,
    });
  } catch (error) {
    console.error("Error fetching product info:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 502 });
  }
}
