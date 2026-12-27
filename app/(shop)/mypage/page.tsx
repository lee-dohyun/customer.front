"use client";

import { useEffect, useState } from "react";
import { BlueprintCorners, Tag } from "@posselect/ui";
import { benefitText, gradeProgressPercent, nextGradeText, type MyGrade } from "@/lib/grade";
import { replaceLocation } from "@/lib/navigation";
import {
  cancelReasonLabel,
  myOrdersUrl,
  ORDER_PERIODS,
  orderStatusLabel,
  orderStatusVariant,
  orderSummaryTitle,
  serverTime,
  type OrderSummary,
} from "@/lib/order";
import {
  fetchProductThumbnails,
  resolvePurchasableVariant,
  type ProductInfoLite,
} from "@/lib/products";
import { CART_URL, productDetailUrl } from "@/lib/urls";

type Me = {
  email: string;
  name?: string | null;
  marketingOptIn?: boolean;
  phoneNumber?: string | null;
};

// 주문 목록은 10건씩 더 불러온다(gateway#321).
const ORDER_PAGE_SIZE = 10;

type WishlistItem = {
  id: number;
  productId: number;
  productName: string;
  price?: number;
  listPrice?: number | null;
  thumbnailUrl?: string | null;
  stockQuantity?: number | null;
  available?: boolean;
};

/**
 * 마이페이지(`/mypage`).
 *
 * 로그인한 회원의 기본 정보, 회원 등급, 주문내역, 찜 목록을 한 화면에서 조회하고
 * 내 정보 수정·배송지 관리·내 리뷰·1:1 문의로 이동할 수 있다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/122}
 */
export default function MyPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState("");
  const [grade, setGrade] = useState<MyGrade | null>(null);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [orderThumbnails, setOrderThumbnails] = useState<Record<number, string>>({});
  const [orderMonths, setOrderMonths] = useState<number | null>(null);
  const [orderPage, setOrderPage] = useState(0);
  const [hasMoreOrders, setHasMoreOrders] = useState(false);

  const loadOrderThumbnails = async (list: OrderSummary[]) => {
    if (list.length === 0) return;
    // order.api 목록 응답에는 대표 상품 ID·사진이 없으므로(OrderSummaryResponse), 상세에서 첫 품목 ID 를
    // 모은 뒤 공개 상품 요약을 배치 조회한다. 실패한 주문은 조용히 건너뛰고 자리표시자를 쓴다.
    const orderToProduct = await Promise.all(
      list.map(async (order) => {
        try {
          const res = await fetch(`/api/orders/${order.id}`, { credentials: "include" });
          if (!res.ok) return null;
          const detail = (await res.json()) as { items?: { productId?: number }[] };
          const firstProductId = detail.items?.[0]?.productId;
          return typeof firstProductId === "number" && firstProductId > 0
            ? { orderId: order.id, productId: firstProductId }
            : null;
        } catch {
          return null;
        }
      }),
    );
    const resolved = orderToProduct.filter(
      (entry): entry is { orderId: number; productId: number } => entry !== null,
    );
    if (resolved.length === 0) return;
    const productThumbs = await fetchProductThumbnails(resolved.map((entry) => entry.productId));
    const additions: Record<number, string> = {};
    for (const entry of resolved) {
      const thumb = productThumbs[entry.productId];
      if (thumb) additions[entry.orderId] = thumb;
    }
    if (Object.keys(additions).length > 0) {
      setOrderThumbnails((prev) => ({ ...prev, ...additions }));
    }
  };

  // 기간을 바꾸면 첫 페이지부터, 더보기는 다음 페이지를 이어 붙인다.
  const loadOrders = (months: number | null, page: number) =>
    fetch(myOrdersUrl(months, page, ORDER_PAGE_SIZE, new Date()), { credentials: "include" })
      .then((res) => (res.ok ? res.json() : []))
      .then((data: OrderSummary[]) => {
        setOrders((prev) => (page === 0 ? data : [...prev, ...data]));
        setHasMoreOrders(data.length === ORDER_PAGE_SIZE);
        setOrderPage(page);
        void loadOrderThumbnails(data);
      })
      .catch(() => {
        if (page === 0) setOrders([]);
        setHasMoreOrders(false);
      });
  const [wishlists, setWishlists] = useState<WishlistItem[]>([]);
  const [wishlistPage, setWishlistPage] = useState(0);
  const [hasMoreWishlists, setHasMoreWishlists] = useState(false);
  const [addingWishlistId, setAddingWishlistId] = useState<number | null>(null);
  const [wishlistToast, setWishlistToast] = useState<{
    message: string;
    isError?: boolean;
    undoItem?: WishlistItem;
    actionHref?: string;
    actionLabel?: string;
  } | null>(null);
  const [initialLoadDone, setInitialLoadDone] = useState(false);
  // 아직 안 온 것과 와 보니 비어 있는 것을 구분한다. 불러오는 동안 「없습니다」가 보이거나, 늦게 온 카드가
  // 아래 목록을 밀지 않게 한다(posselect-shell#174).
  const [gradeLoading, setGradeLoading] = useState(true);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [wishlistsLoading, setWishlistsLoading] = useState(true);

  const fetchWishlists = (page: number, append = false) => {
    return fetch(`/api/wishlists?page=${page}&size=10`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : { content: [], last: true }))
      .then((data) => {
        setWishlists((prev) => append ? [...prev, ...(data.content || [])] : (data.content || []));
        setHasMoreWishlists(!data.last);
      })
      .catch(() => {
        if (!append) setWishlists([]);
        setHasMoreWishlists(false);
      });
  };

  useEffect(() => {
    const meLoaded = fetch("/api/auth/me", { credentials: "include" })
      .then((res) => {
        if (!res.ok) {
          throw new Error("unauthorized");
        }
        return res.json();
      })
      .then((data: Me) => setMe(data))
      .catch(() => setError("사용자 정보를 불러오지 못했습니다."));

    // 등급을 못 받아와도(로컬 회원 행 없음, auth.api 미배포 등) 마이페이지의 나머지는 그대로 보여 준다.
    const gradeLoaded = fetch("/api/auth/me/grade", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then(setGrade)
      .catch(() => setGrade(null))
      .finally(() => setGradeLoading(false));

    const ordersLoaded = loadOrders(null, 0).finally(() => setOrdersLoading(false));

    const wishlistsLoaded = fetchWishlists(0).finally(() => setWishlistsLoading(false));

    // 네 요청은 전부 실패를 스스로 삼키므로(catch) 이 묶음은 거부되지 않는다.
    Promise.all([meLoaded, gradeLoaded, ordersLoaded, wishlistsLoaded]).then(() => setInitialLoadDone(true));

    // 소셜 로그인으로 들어와 약관 동의·휴대폰 인증을 안 마친 회원은 가입 마무리로 보낸다(auth.api#42).
    // 로그인 콜백이 먼저 그쪽으로 보내지만, 마치지 않고 창을 닫았다가 세션이 살아 있는 채로 돌아오면
    // 콜백을 안 거친다. 확인에 실패하면 막지 않는다 — 이 확인 때문에 마이페이지가 죽어선 안 된다.
    fetch("/api/auth/onboarding", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { required?: boolean } | null) => {
        if (data?.required === true) {
          replaceLocation("/onboarding");
        }
      })
      .catch(() => {});
  }, []);

  // 공통 헤더의 찜 아이콘은 /mypage#wishlist 로 들어온다(product.api#10). 찜 목록은 /api/auth/me
  // 응답 뒤에야 그려지므로 브라우저의 기본 해시 스크롤 시점에는 대상이 없다 — 그려진 뒤 직접 옮긴다.
  // 내 정보만 온 시점에 옮기면, 뒤늦게 오는 등급 카드·주문내역이 찜 목록 위에 그려지면서 목록이
  // 다시 아래로 밀린다(운영 실측: 화면 맨 위가 아니라 458px 아래에 멈춤). 처음 불러오기가 다 끝난 뒤
  // 한 번만 옮긴다 — 「더보기」·삭제로 목록이 바뀔 때 다시 끌어올리지 않기 위해서다.
  useEffect(() => {
    if (initialLoadDone && window.location.hash === "#wishlist") {
      document.getElementById("wishlist")?.scrollIntoView();
    }
  }, [initialLoadDone]);

  const loadMoreWishlists = () => {
    const nextPage = wishlistPage + 1;
    setWishlistPage(nextPage);
    fetchWishlists(nextPage, true);
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    window.location.href = "/login";
  };

  const removeWishlist = async (item: WishlistItem) => {
    setWishlistToast(null);
    try {
      const res = await fetch(`/api/wishlists/${item.productId}`, { method: "DELETE", credentials: "include" });
      if (res.ok) {
        setWishlists((prev) => prev.filter((w) => w.productId !== item.productId));
        setWishlistToast({
          message: `「${item.productName}」을(를) 찜 목록에서 삭제했습니다.`,
          undoItem: item,
        });
      } else {
        setWishlistToast({ message: "찜 목록에서 삭제하지 못했습니다. 잠시 후 다시 시도해주세요.", isError: true });
      }
    } catch {
      setWishlistToast({ message: "네트워크 오류로 삭제하지 못했습니다. 잠시 후 다시 시도해주세요.", isError: true });
    }
  };

  const undoRemoveWishlist = async (item: WishlistItem) => {
    setWishlistToast(null);
    try {
      const res = await fetch(`/api/wishlists?productId=${item.productId}`, {
        method: "POST",
        credentials: "include",
      });
      if (res.ok) {
        setWishlists((prev) =>
          prev.some((w) => w.productId === item.productId) ? prev : [item, ...prev],
        );
        setWishlistToast({ message: `「${item.productName}」을(를) 찜 목록에 다시 추가했습니다.` });
      } else {
        setWishlistToast({ message: "되돌리기에 실패했습니다. 잠시 후 다시 시도해주세요.", isError: true });
      }
    } catch {
      setWishlistToast({ message: "되돌리기에 실패했습니다. 잠시 후 다시 시도해주세요.", isError: true });
    }
  };

  const addWishlistToCart = async (item: WishlistItem) => {
    if (addingWishlistId !== null) return;
    setWishlistToast(null);
    setAddingWishlistId(item.productId);
    try {
      const infoRes = await fetch(`/api/product-info/${item.productId}`, { credentials: "include" });
      if (!infoRes.ok) {
        setWishlistToast({
          message: "상품 정보를 불러오지 못했습니다. 상품 상세에서 담아주세요.",
          isError: true,
          actionHref: productDetailUrl(item.productId),
          actionLabel: "상품 상세 보기",
        });
        return;
      }
      const info = (await infoRes.json()) as ProductInfoLite;
      const resolution = resolvePurchasableVariant(info.variants ?? []);
      if (resolution.kind === "sold_out") {
        setWishlistToast({ message: `「${item.productName}」은(는) 현재 품절입니다.`, isError: true });
        return;
      }
      if (resolution.kind === "multiple") {
        setWishlistToast({
          message: `「${item.productName}」은(는) 옵션 선택이 필요한 상품입니다.`,
          actionHref: productDetailUrl(item.productId),
          actionLabel: "옵션 선택하러 가기",
        });
        return;
      }
      const cartRes = await fetch("/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ variantId: resolution.variantId, quantity: 1 }),
      });
      if (cartRes.ok) {
        window.dispatchEvent(new CustomEvent("posselect:cart-change"));
        setWishlistToast({
          message: `「${item.productName}」을(를) 장바구니에 담았습니다.`,
          actionHref: CART_URL,
          actionLabel: "장바구니로 이동",
        });
      } else {
        setWishlistToast({
          message: "장바구니에 담지 못했습니다. 잠시 후 다시 시도해주세요.",
          isError: true,
        });
      }
    } catch {
      setWishlistToast({
        message: "네트워크 오류로 장바구니에 담지 못했습니다.",
        isError: true,
      });
    } finally {
      setAddingWishlistId(null);
    }
  };

  return (
    <main style={{ maxWidth: 680, margin: "80px auto", padding: 32 }}>
      <h1 className="heading-lg">마이페이지</h1>
      {error && <p role="alert" style={{ color: "var(--color-danger)" }}>{error}</p>}
      {me && (
        <>
          <div className="card blueprint elev-sm" style={{ marginBottom: 24 }}>
            <BlueprintCorners />
            {me.name && <p style={{ margin: 0, fontWeight: 600 }}>{me.name}</p>}
            <p style={{ margin: 0 }}>이메일: {me.email}</p>
            <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              <a href="#orders" className="btn btn-secondary blueprint">
                <BlueprintCorners />
                주문내역
              </a>
              <a href="#wishlist" className="btn btn-secondary blueprint">
                <BlueprintCorners />
                찜 목록
              </a>
              <a href="/profile" className="btn btn-secondary blueprint">
                <BlueprintCorners />
                내 정보 수정
              </a>
              <a href="/mypage/addresses" className="btn btn-secondary blueprint">
                <BlueprintCorners />
                배송지 관리
              </a>
              <a href="/reviews" className="btn btn-secondary blueprint">
                <BlueprintCorners />
                내 리뷰
              </a>
              <a href="/inquiries" className="btn btn-secondary blueprint">
                <BlueprintCorners />
                1:1 문의
              </a>
              <a href="/mypage/notifications" className="btn btn-secondary blueprint">
                <BlueprintCorners />
                알림함
              </a>
            </div>
            {/* 계정 버튼은 줄을 나눈다. 회원 탈퇴는 실수 방지를 위해 /profile → /mypage/withdraw 로 분리했다. */}
            <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              <button onClick={handleLogout} className="btn btn-secondary blueprint">
                <BlueprintCorners />
                로그아웃
              </button>
            </div>
          </div>

          {gradeLoading && !grade && (
            <div className="card blueprint elev-sm grade-card-loading" aria-busy="true" style={{ marginBottom: 24 }}>
              <BlueprintCorners />
              <p className="text-muted" style={{ margin: 0 }}>회원 등급을 불러오는 중입니다.</p>
            </div>
          )}
          {grade && (() => {
            const progress = gradeProgressPercent(grade);
            return (
              <div className="card blueprint elev-sm" style={{ marginBottom: 24 }}>
                <BlueprintCorners />
                <p style={{ margin: 0 }}>
                  회원 등급: <Tag variant="neutral">{grade.name}</Tag>
                </p>
                <p style={{ margin: 0 }}>혜택: {benefitText(grade)}</p>
                <p className="text-muted" style={{ margin: 0 }}>
                  {nextGradeText(grade)}
                </p>
                {progress !== null && (
                  <div style={{ marginTop: 12 }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 12.5,
                        marginBottom: 4,
                      }}
                    >
                      <span>최근 {grade.windowMonths}개월 구매확정액</span>
                      <strong>
                        {(grade.confirmedSpendAmount ?? 0).toLocaleString("ko-KR")}원
                        {grade.nextGrade
                          ? ` / ${grade.nextGrade.minSpendAmount.toLocaleString("ko-KR")}원`
                          : ""}
                      </strong>
                    </div>
                    <div
                      role="progressbar"
                      aria-label="다음 등급 달성 진행률"
                      aria-valuenow={progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      style={{
                        width: "100%",
                        height: 8,
                        background: "var(--color-divider)",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${progress}%`,
                          height: "100%",
                          background: "var(--color-accent)",
                        }}
                      />
                    </div>
                  </div>
                )}
                {grade.grades && grade.grades.length > 0 && (
                  <table
                    aria-label="회원 등급 혜택표"
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      marginTop: 16,
                      fontSize: 13,
                    }}
                  >
                    <thead>
                      <tr style={{ borderBottom: "1px solid var(--color-divider)", textAlign: "left" }}>
                        <th style={{ padding: "6px 4px" }}>등급</th>
                        <th style={{ padding: "6px 4px" }}>할인율</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>기준 구매확정액</th>
                      </tr>
                    </thead>
                    <tbody>
                      {grade.grades.map((g) => {
                        const isCurrent = g.code === grade.code;
                        return (
                          <tr
                            key={g.code}
                            style={{
                              borderBottom: "1px solid var(--color-divider)",
                              fontWeight: isCurrent ? 700 : 400,
                            }}
                          >
                            <td style={{ padding: "6px 4px" }}>
                              {g.name}
                              {isCurrent ? " (현재)" : ""}
                            </td>
                            <td style={{ padding: "6px 4px" }}>
                              {g.discountRate > 0 ? `${g.discountRate}%` : "-"}
                            </td>
                            <td style={{ padding: "6px 4px", textAlign: "right" }}>
                              {g.minSpendAmount !== null
                                ? `${g.minSpendAmount.toLocaleString("ko-KR")}원`
                                : "-"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            );
          })()}

          <h2 id="orders" className="heading-md" style={{ marginTop: 32 }}>주문내역</h2>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 8 }}>
            {ORDER_PERIODS.map((p) => (
              <button
                key={p.label}
                onClick={() => {
                  setOrderMonths(p.months);
                  loadOrders(p.months, 0);
                }}
                className={p.months === orderMonths ? "btn btn-primary" : "btn btn-ghost"}
                aria-pressed={p.months === orderMonths}
              >
                {p.label}
              </button>
            ))}
          </div>
          {orders.length === 0 ? (
            <p className="text-muted">{ordersLoading ? "주문 내역을 불러오는 중입니다." : "주문 내역이 없습니다."}</p>
          ) : (
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {orders.map((order) => (
                <li
                  key={order.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    padding: "10px 0",
                    borderBottom: "1px solid var(--color-divider)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 }}>
                    <a
                      href={`/mypage/orders/${order.id}`}
                      tabIndex={-1}
                      aria-hidden="true"
                      style={{ flexShrink: 0, display: "block" }}
                    >
                      {orderThumbnails[order.id] ? (
                        /* eslint-disable-next-line @next/next/no-img-element -- 외부 상품 CDN 썸네일 URL을 그대로 렌더링한다 */
                        <img
                          src={orderThumbnails[order.id]}
                          alt=""
                          style={{
                            width: 48,
                            height: 48,
                            objectFit: "cover",
                            borderRadius: 4,
                            display: "block",
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            width: 48,
                            height: 48,
                            borderRadius: 4,
                            background: "var(--color-neutral-100, #f3f4f6)",
                            border: "1px solid var(--color-divider)",
                          }}
                        />
                      )}
                    </a>
                    <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                      <a href={`/mypage/orders/${order.id}`}>
                        주문 #{order.id} · {serverTime(order.createdAt).toLocaleDateString()} ·{" "}
                        {orderSummaryTitle(order)}
                      </a>
                      {order.status === "CANCELLED" && cancelReasonLabel(order.cancelReason) && (
                        <span className="text-muted" style={{ fontSize: "0.85em" }}>
                          {cancelReasonLabel(order.cancelReason)}
                        </span>
                      )}
                    </div>
                  </div>
                  <span style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0, whiteSpace: "nowrap" }}>
                    {order.totalPrice.toLocaleString()}원
                    <Tag variant={orderStatusVariant[order.status] ?? "neutral"}>
                      {orderStatusLabel[order.status] ?? order.status}
                    </Tag>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {hasMoreOrders && (
            <button onClick={() => loadOrders(orderMonths, orderPage + 1)} className="btn btn-ghost" style={{ marginTop: 8 }}>
              주문 더보기
            </button>
          )}

          <h2 id="wishlist" className="heading-md" style={{ marginTop: 32 }}>내 찜 목록</h2>
          {wishlistToast && (
            <div
              role={wishlistToast.isError ? "alert" : "status"}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 8,
                padding: "10px 12px",
                marginBottom: 12,
                border: "1px solid var(--color-divider)",
                borderRadius: 4,
                fontSize: 13.5,
                color: wishlistToast.isError ? "var(--color-danger)" : "var(--color-text)",
                background: "var(--color-bg)",
              }}
            >
              <span>{wishlistToast.message}</span>
              <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                {wishlistToast.undoItem && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ minHeight: 32, padding: "4px 10px", fontSize: 13 }}
                    onClick={() => void undoRemoveWishlist(wishlistToast.undoItem!)}
                  >
                    되돌리기
                  </button>
                )}
                {wishlistToast.actionHref && wishlistToast.actionLabel && (
                  <a
                    href={wishlistToast.actionHref}
                    className="btn btn-secondary"
                    style={{ minHeight: 32, padding: "4px 10px", fontSize: 13 }}
                  >
                    {wishlistToast.actionLabel}
                  </a>
                )}
                <button
                  type="button"
                  className="btn btn-ghost"
                  aria-label="알림 닫기"
                  style={{ minHeight: 32, padding: "4px 8px", fontSize: 13 }}
                  onClick={() => setWishlistToast(null)}
                >
                  닫기
                </button>
              </span>
            </div>
          )}
          {wishlists.length === 0 ? (
            <p className="text-muted">{wishlistsLoading ? "찜 목록을 불러오는 중입니다." : "찜한 상품이 없습니다."}</p>
          ) : (
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {wishlists.map((item) => {
                const isSoldOut =
                  item.available === false ||
                  (typeof item.stockQuantity === "number" && item.stockQuantity <= 0);
                const hasPrice = typeof item.price === "number";
                const hasDiscount =
                  hasPrice &&
                  typeof item.listPrice === "number" &&
                  item.listPrice > item.price!;
                const cartButtonLabel = addingWishlistId === item.productId
                  ? "담는 중..."
                  : "장바구니 담기";
                return (
                  <li
                    key={item.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                      padding: "12px 0",
                      borderBottom: "1px solid var(--color-divider)",
                    }}
                  >
                    <a
                      href={productDetailUrl(item.productId)}
                      style={{
                        textDecoration: "none",
                        color: "inherit",
                        flex: 1,
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        minWidth: 0,
                      }}
                    >
                      {item.thumbnailUrl && (
                        /* eslint-disable-next-line @next/next/no-img-element -- 외부 상품 CDN 썸네일 URL을 그대로 렌더링한다 */
                        <img
                          src={item.thumbnailUrl}
                          alt=""
                          style={{
                            width: 56,
                            height: 56,
                            objectFit: "cover",
                            borderRadius: 4,
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <span style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                        <span style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <span style={{ fontWeight: 500 }}>{item.productName}</span>
                          {isSoldOut && <Tag variant="neutral">품절</Tag>}
                        </span>
                        {hasPrice && (
                          <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.9em" }}>
                            {hasDiscount && (
                              <span className="text-muted" style={{ textDecoration: "line-through" }}>
                                {item.listPrice!.toLocaleString()}원
                              </span>
                            )}
                            <span>{item.price!.toLocaleString()}원</span>
                          </span>
                        )}
                      </span>
                    </a>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0, flexWrap: "wrap", justifyContent: "flex-end" }}>
                      <button
                        type="button"
                        disabled={isSoldOut || addingWishlistId === item.productId}
                        onClick={() => void addWishlistToCart(item)}
                        aria-label={isSoldOut ? `${item.productName} 품절` : `${item.productName} 장바구니 담기`}
                        className="btn btn-secondary"
                        style={{ minHeight: 36, padding: "4px 10px", fontSize: 13 }}
                      >
                        {cartButtonLabel}
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeWishlist(item)}
                        aria-label={`${item.productName} 삭제`}
                        className="btn btn-ghost"
                        style={{ color: "var(--color-danger)", minHeight: 36, padding: "4px 8px" }}
                      >
                        삭제
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {hasMoreWishlists && (
            <div style={{ textAlign: "center", marginTop: 16 }}>
              <button className="btn btn-secondary blueprint" onClick={loadMoreWishlists}>
                <BlueprintCorners />
                더보기
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}

