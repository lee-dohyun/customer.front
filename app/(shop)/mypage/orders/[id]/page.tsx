"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { BlueprintCorners, Tag, Timeline } from "@posselect/ui";
import { ClaimSection, type Claim } from "./ClaimSection";
import {
  cancelReasonLabel,
  deliveryProgress,
  formatRemainingTime,
  isOrderPaymentExpired,
  isPayableOrder,
  orderStatusLabel,
  orderStatusVariant,
  refundStatusLabel,
  serverTime,
  shipmentStatusLabel,
  trackingSearchUrl,
} from "@/lib/order";
import { fetchProductThumbnails } from "@/lib/products";
import { CART_URL, productDetailUrl, productReviewUrl } from "@/lib/urls";

type OrderItem = {
  orderItemId: number;
  claimedQuantity: number;
  productId: number;
  variantId?: number | null;
  productName: string;
  price: number;
  quantity: number;
  sellerName: string | null;
};

type Shipment = {
  carrier: string;
  trackingNumber: string;
  status: string;
  shippedAt: string | null;
  deliveredAt: string | null;
};

type OrderRefund = {
  amount: number;
  reason?: string | null;
  status: string;
  refundedAt?: string | null;
};

/** order.api `OrderResponse` 중 이 화면이 쓰는 필드. */
type OrderDetail = {
  id: number;
  status: string;
  ordererName: string;
  recipientName: string | null;
  recipientPhone: string | null;
  zipCode: string | null;
  address1: string | null;
  address2: string | null;
  shippingAddress: string;
  subtotalPrice: number;
  discountAmount: number;
  shippingFee: number;
  totalPrice: number;
  gradeCode: string | null;
  items: OrderItem[];
  createdAt: string;
  paidAt: string | null;
  expiresAt?: string | null;
  cancelReason?: string | null;
  shipment: Shipment | null;
  claims: Claim[];
  refund?: OrderRefund | null;
};

const won = (n: number) => `${n.toLocaleString()}원`;

/** 구조화된 배송지가 있으면 그것을, 없으면(예전 주문) 한 줄 주소를 보여 준다. */
function addressText(order: OrderDetail): string {
  if (!order.address1) return order.shippingAddress;
  const zip = order.zipCode ? `(${order.zipCode}) ` : "";
  return [zip + order.address1, order.address2].filter(Boolean).join(" ");
}
const dateTime = (s: string | null) => (s ? serverTime(s).toLocaleString() : "-");

async function readOrderErrorMessage(res: Response, fallback: string): Promise<string> {
  const text = (await res.text()).trim();
  if (!text) return fallback;
  if (!text.startsWith("{")) return text;
  try {
    const parsed = JSON.parse(text) as { status?: unknown; error?: unknown };
    if (typeof parsed.status === "number") return fallback;
    if (typeof parsed.error === "string" && parsed.error) return parsed.error;
  } catch {
    return fallback;
  }
  return fallback;
}

/**
 * 주문 상세 페이지(`/mypage/orders/[id]`).
 *
 * 주문 상품 링크·결제·배송 조회·환불 내역·취소/반품/교환·리뷰 작성·1:1 문의 연결을 제공한다.
 * 게이트웨이가 로그인한 고객의 신원을 실어 보내고, 남의 주문이면 order.api 가 404 를 준다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/122}
 */
export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [itemThumbnails, setItemThumbnails] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");
  const [reordering, setReordering] = useState(false);
  const [reorderResult, setReorderResult] = useState<{
    message: string;
    isError: boolean;
    addedCount: number;
  } | null>(null);

  const load = () =>
    fetch(`/api/orders/${encodeURIComponent(id)}`, { credentials: "include" })
      .then((res) => {
        if (res.status === 404) throw new Error("주문을 찾을 수 없습니다.");
        if (!res.ok) throw new Error("주문 정보를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.");
        return res.json();
      })
      .then((data: OrderDetail) => {
        setError("");
        setOrder(data);
        if (Array.isArray(data.items) && data.items.length > 0) {
          void fetchProductThumbnails(data.items.map((item) => item.productId)).then((thumbs) => {
            if (Object.keys(thumbs).length > 0) {
              setItemThumbnails((prev) => ({ ...prev, ...thumbs }));
            }
          });
        }
      })
      .catch((e: Error) => setError(e.message));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 주문 번호가 바뀔 때만 다시 부른다
  }, [id]);

  const handlePay = async () => {
    if (!order || paying) return;
    setPaying(true);
    setPayError("");
    try {
      const res = await fetch(`/api/orders/${order.id}/pay`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        const message = await readOrderErrorMessage(
          res,
          "결제 처리에 실패했습니다. 잠시 후 다시 시도해주세요.",
        );
        setPayError(message);
        return;
      }
      await load();
    } catch {
      setPayError("결제 요청을 보내지 못했습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      setPaying(false);
    }
  };

  const handleReorder = async (targets: OrderItem[]) => {
    const valid = targets.filter(
      (item): item is OrderItem & { variantId: number } =>
        typeof item.variantId === "number" && item.variantId > 0,
    );
    if (valid.length === 0) {
      setReorderResult({
        message: "장바구니에 다시 담을 수 있는 상품 옵션 정보가 없습니다.",
        isError: true,
        addedCount: 0,
      });
      return;
    }

    setReordering(true);
    setReorderResult(null);
    let added = 0;
    const failedNames: string[] = [];

    for (const item of valid) {
      try {
        const res = await fetch("/api/cart/items", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ variantId: item.variantId, quantity: item.quantity }),
        });
        if (res.ok) {
          added += 1;
        } else {
          failedNames.push(item.productName);
        }
      } catch {
        failedNames.push(item.productName);
      }
    }

    if (added > 0) {
      window.dispatchEvent(new CustomEvent("posselect:cart-change"));
    }

    const skippedCount = targets.length - valid.length;
    if (failedNames.length === 0 && skippedCount === 0) {
      setReorderResult({
        message: `${added}개 상품을 장바구니에 담았습니다.`,
        isError: false,
        addedCount: added,
      });
    } else if (added > 0) {
      const detail = failedNames.length > 0 ? ` (${failedNames.join(", ")} 제외)` : "";
      setReorderResult({
        message: `${added}개 담기 완료, ${failedNames.length + skippedCount}개는 담지 못했습니다.${detail}`,
        isError: false,
        addedCount: added,
      });
    } else {
      setReorderResult({
        message: "품절 또는 판매 종료로 장바구니에 담지 못했습니다.",
        isError: true,
        addedCount: 0,
      });
    }
    setReordering(false);
  };

  const now = new Date();
  const payable = order ? isPayableOrder(order, now) : false;
  const expiredUnpaid = order ? isOrderPaymentExpired(order, now) : false;
  const remainingText =
    payable && order?.expiresAt ? formatRemainingTime(order.expiresAt, now) : null;
  const progress = order ? deliveryProgress(order) : null;

  return (
    // 불러오는 동안 높이를 잡아 둬 주문이 그려질 때 푸터가 화면 안에서 밀리지 않게 한다.
    <div style={{ maxWidth: 640, margin: "80px auto", padding: 32, minHeight: order || error ? undefined : "100vh" }}>
      <a href="/mypage" className="text-muted" style={{ display: "inline-block", padding: "4px 0" }}>
        ← 마이페이지
      </a>
      <h1 className="heading-lg" style={{ display: "flex", alignItems: "center", gap: 8 }}>
        주문 #{id}
        {order && (
          <Tag variant={orderStatusVariant[order.status] ?? "neutral"}>
            {orderStatusLabel[order.status] ?? order.status}
          </Tag>
        )}
      </h1>
      {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
      {order && (
        <>
          <p className="text-muted" style={{ marginTop: 0 }}>
            주문일시 {dateTime(order.createdAt)}
          </p>
          {order.status === "CANCELLED" && cancelReasonLabel(order.cancelReason) && (
            <p className="text-muted" role="note" style={{ marginTop: 0 }}>
              {cancelReasonLabel(order.cancelReason)}
            </p>
          )}
          {expiredUnpaid && (
            <p className="text-muted" role="note" style={{ marginTop: 0 }}>
              결제 유효기간이 만료되었습니다.
            </p>
          )}
          {payable && (
            <section className="card blueprint elev-sm" style={{ marginBottom: 16 }}>
              <BlueprintCorners />
              <h4 style={{ marginTop: 0, marginBottom: 8 }}>결제 대기</h4>
              {order.expiresAt && (
                <p className="text-muted" style={{ margin: "0 0 8px" }}>
                  결제 기한: {dateTime(order.expiresAt)}
                  {remainingText && ` (${remainingText})`}
                </p>
              )}
              {payError && (
                <p role="alert" style={{ color: "var(--color-danger)", margin: "0 0 8px" }}>
                  {payError}
                </p>
              )}
              <button
                type="button"
                onClick={handlePay}
                disabled={paying}
                className="btn btn-primary blueprint"
              >
                <BlueprintCorners />
                {paying ? "결제 처리 중..." : "결제하기"}
              </button>
            </section>
          )}

          {progress && (
            <section className="card blueprint elev-sm" style={{ marginBottom: 16 }}>
              <BlueprintCorners />
              <h4 style={{ marginTop: 0 }}>진행 상태</h4>
              <p style={{ margin: 0 }}>{progress.summary}</p>
              {progress.steps.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <Timeline
                    steps={progress.steps.map((step) => ({
                      label: step.label,
                      status: step.status,
                      time: step.at ? dateTime(step.at) : undefined,
                    }))}
                  />
                </div>
              )}
            </section>
          )}

          <section className="card blueprint elev-sm" style={{ marginBottom: 16 }}>
            <BlueprintCorners />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <h4 style={{ margin: 0 }}>주문 상품</h4>
              {order.items.some((item) => typeof item.variantId === "number" && item.variantId > 0) && (
                <button
                  type="button"
                  className="btn btn-secondary blueprint"
                  style={{ padding: "4px 10px", fontSize: 13 }}
                  disabled={reordering}
                  onClick={() => handleReorder(order.items)}
                >
                  <BlueprintCorners />
                  {reordering ? "담는 중..." : "전체 다시 담기"}
                </button>
              )}
            </div>
            {reorderResult && (
              <p
                role={reorderResult.isError ? "alert" : "status"}
                style={{
                  color: reorderResult.isError ? "var(--color-danger)" : "var(--color-success)",
                  margin: "0 0 8px",
                  fontSize: 13.5,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <span>{reorderResult.message}</span>
                {reorderResult.addedCount > 0 && (
                  <a href={CART_URL} style={{ color: "var(--color-accent)", textDecoration: "underline" }}>
                    장바구니로 이동
                  </a>
                )}
              </p>
            )}
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {order.items.map((item, i) => {
                const canReview =
                  order.status === "DELIVERED" && item.quantity - (item.claimedQuantity ?? 0) > 0;
                const canReorderItem = typeof item.variantId === "number" && item.variantId > 0;
                return (
                  <li
                    key={`${item.productId}-${i}`}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                      padding: "6px 0",
                    }}
                  >
                    <a
                      href={productDetailUrl(item.productId)}
                      style={{
                        color: "inherit",
                        textDecoration: "none",
                        flex: 1,
                        minWidth: 0,
                        padding: "4px 0",
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                      }}
                    >
                      {itemThumbnails[item.productId] ? (
                        /* eslint-disable-next-line @next/next/no-img-element -- 외부 상품 CDN 썸네일 URL을 그대로 렌더링한다 */
                        <img
                          src={itemThumbnails[item.productId]}
                          alt=""
                          style={{
                            width: 48,
                            height: 48,
                            objectFit: "cover",
                            borderRadius: 4,
                            flexShrink: 0,
                          }}
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          style={{
                            width: 48,
                            height: 48,
                            borderRadius: 4,
                            background: "var(--color-neutral-100, #f3f4f6)",
                            border: "1px solid var(--color-divider)",
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <span style={{ textDecoration: "underline" }}>
                        {item.productName} × {item.quantity}
                      </span>
                    </a>
                    <span style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                      {canReorderItem && (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "2px 8px", fontSize: "0.875em" }}
                          disabled={reordering}
                          onClick={() => handleReorder([item])}
                        >
                          다시 담기
                        </button>
                      )}
                      {canReview && (
                        <a
                          href={productReviewUrl(item.productId)}
                          className="btn btn-ghost"
                          style={{ padding: "2px 8px", fontSize: "0.875em" }}
                        >
                          리뷰 작성
                        </a>
                      )}
                      <span>{won(item.price * item.quantity)}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="card blueprint elev-sm" style={{ marginBottom: 16 }}>
            <BlueprintCorners />
            <h4 style={{ marginTop: 0 }}>결제 금액</h4>
            <p style={{ margin: 0 }}>상품 합계: {won(order.subtotalPrice)}</p>
            {order.discountAmount > 0 && (
              <p style={{ margin: 0 }}>회원 등급 할인: -{won(order.discountAmount)}</p>
            )}
            <p style={{ margin: 0 }}>배송비: {order.shippingFee > 0 ? `+${won(order.shippingFee)}` : "무료"}</p>
            <p style={{ margin: "8px 0 0", fontWeight: 700 }}>결제 금액: {won(order.totalPrice)}</p>
            <p className="text-muted" style={{ margin: 0 }}>
              결제일시 {dateTime(order.paidAt)}
            </p>
          </section>

          {order.refund && (
            <section className="card blueprint elev-sm" style={{ marginBottom: 16 }}>
              <BlueprintCorners />
              <h4 style={{ marginTop: 0 }}>환불 내역</h4>
              <p style={{ margin: 0, fontWeight: 700 }}>환불 금액: {won(order.refund.amount)}</p>
              <p style={{ margin: "4px 0 0", display: "flex", alignItems: "center", gap: 8 }}>
                상태: <Tag variant="neutral">{refundStatusLabel[order.refund.status] ?? order.refund.status}</Tag>
              </p>
              {order.refund.reason && (
                <p style={{ margin: "4px 0 0" }}>사유: {order.refund.reason}</p>
              )}
              {order.refund.refundedAt && (
                <p className="text-muted" style={{ margin: "4px 0 0" }}>
                  환불일시 {dateTime(order.refund.refundedAt)}
                </p>
              )}
            </section>
          )}

          <section className="card blueprint elev-sm" style={{ marginBottom: 16 }}>
            <BlueprintCorners />
            <h4 style={{ marginTop: 0 }}>배송지</h4>
            <p style={{ margin: 0 }}>
              {order.recipientName ?? order.ordererName}
              {order.recipientPhone && ` · ${order.recipientPhone}`}
            </p>
            <p style={{ margin: 0 }}>{addressText(order)}</p>
          </section>

          <section className="card blueprint elev-sm">
            <BlueprintCorners />
            <h4 style={{ marginTop: 0 }}>배송 정보</h4>
            {order.shipment ? (
              <>
                <p style={{ margin: 0 }}>
                  {shipmentStatusLabel[order.shipment.status] ?? order.shipment.status} · {order.shipment.carrier}{" "}
                  {order.shipment.trackingNumber}
                </p>
                <p className="text-muted" style={{ margin: 0 }}>
                  출고 {dateTime(order.shipment.shippedAt)}
                  {order.shipment.deliveredAt && ` · 배송 완료 ${dateTime(order.shipment.deliveredAt)}`}
                </p>
                <a
                  href={trackingSearchUrl(order.shipment.carrier, order.shipment.trackingNumber)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary blueprint"
                  style={{ marginTop: 8 }}
                >
                  <BlueprintCorners />
                  배송 조회
                </a>
              </>
            ) : (
              <p className="text-muted" style={{ margin: 0 }}>
                아직 출고 전입니다. 운송장이 등록되면 여기에 표시됩니다.
              </p>
            )}
          </section>

          <ClaimSection
            orderId={order.id}
            status={order.status}
            shipment={order.shipment}
            items={order.items}
            claims={order.claims ?? []}
            onChanged={load}
          />

          <div style={{ marginTop: 16, display: "flex", justifyContent: "flex-end" }}>
            <a href={`/inquiries?orderId=${order.id}`} className="btn btn-secondary blueprint">
              <BlueprintCorners />
              이 주문으로 1:1 문의하기
            </a>
          </div>
        </>
      )}
    </div>
  );
}
