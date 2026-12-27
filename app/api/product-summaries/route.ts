import { NextResponse } from "next/server";

const PRODUCT_API_BASE =
  process.env.PRODUCT_API_INTERNAL_URL || "http://product-api.customer.svc.cluster.local:8080";
const MAX_BATCH_IDS = 50;

/**
 * 상품 요약 배치 조회 프록시 (`GET /api/product-summaries?ids=1,2,3`).
 *
 * `customer.posselect.com` 은 게이트웨이에서 `/api/products/**` 를 product-api 로 라우팅하지 않고,
 * `product.posselect.com` 은 CORS 허용 헤더를 내려주지 않아 브라우저 직접 호출이 막힌다.
 * 공개 LIVE 상품 요약만 돌려주는 product.api 엔드포인트를 인증 헤더 없이 서버 측에서 중계한다.
 *
 * @author antigravity
 * @since 2026-12-27
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/115}
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/118}
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawIds = searchParams.get("ids") ?? "";
  if (!rawIds.trim()) {
    return NextResponse.json([]);
  }

  const parsed: number[] = [];
  const seen = new Set<number>();
  for (const token of rawIds.split(",")) {
    const trimmed = token.trim();
    if (!/^\d+$/.test(trimmed)) {
      return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
    }
    const id = Number(trimmed);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
    }
    if (!seen.has(id)) {
      seen.add(id);
      parsed.push(id);
    }
  }

  if (parsed.length > MAX_BATCH_IDS) {
    return NextResponse.json(
      { error: `ids must contain at most ${MAX_BATCH_IDS} unique items` },
      { status: 400 },
    );
  }

  try {
    const res = await fetch(
      `${PRODUCT_API_BASE}/api/products/summaries?ids=${parsed.join(",")}`,
      { cache: "no-store" },
    );
    if (!res.ok) {
      return NextResponse.json({ error: "Failed to fetch product summaries" }, { status: 502 });
    }
    const data = await res.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Error fetching product summaries:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 502 });
  }
}
