"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BlueprintCorners, Pagination, Tag } from "@posselect/ui";
import { readErrorMessage } from "@/lib/http";
import { serverTime } from "@/lib/order";
import {
  INQUIRY_CATEGORIES,
  INQUIRY_CONTENT_MAX_LENGTH,
  INQUIRY_PAGE_SIZE,
  INQUIRY_TITLE_MAX_LENGTH,
  inquiryCategoryLabel,
  inquiryStatusLabel,
  inquiryStatusVariant,
  parseOptionalOrderId,
  parseTotalCount,
  type InquiryCategory,
  type InquiryItem,
} from "@/lib/inquiry";

/**
 * 1:1 고객 문의 페이지(`/inquiries`).
 *
 * 게이트웨이 쿠키 인증으로 `POST /api/inquiries` 문의 등록과 `GET /api/inquiries/me` 내 문의 목록
 * 조회를 제공한다. 운영자 답변이 등록된 문의(`ANSWERED`)는 답변 본문과 답변 시각을 함께 표시한다.
 *
 * @author leedohyun
 * @since 2026-12-17
 * @see {@link https://github.com/lee-dohyun/gateway/issues/335}
 */
function MyInquiriesContent() {
  const searchParams = useSearchParams();
  const [inquiries, setInquiries] = useState<InquiryItem[]>([]);
  const [page, setPage] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [category, setCategory] = useState<InquiryCategory>("ORDER");
  const [orderIdInput, setOrderIdInput] = useState(() => {
    const raw = searchParams.get("orderId");
    if (!raw) return "";
    const parsed = parseOptionalOrderId(raw);
    return parsed.valid && parsed.value !== null ? String(parsed.value) : "";
  });
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/inquiries/me?page=${page}&size=${INQUIRY_PAGE_SIZE}`, {
      credentials: "include",
    })
      .then(async (res) => {
        if (!res.ok) {
          const message = await readErrorMessage(res);
          throw new Error(message ?? "문의 목록을 불러오지 못했습니다.");
        }
        const data: InquiryItem[] = await res.json();
        const total = parseTotalCount(res.headers.get("X-Total-Count"), data.length);
        if (!cancelled) {
          setInquiries(data);
          setTotalCount(total);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "문의 목록을 불러오지 못했습니다.");
          setInquiries([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [page, reloadKey]);

  const handlePageChange = (nextPage: number) => {
    setLoading(true);
    setError("");
    setPage(nextPage - 1);
  };

  const handleRetry = () => {
    setLoading(true);
    setError("");
    setReloadKey((prev) => prev + 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setFormSuccess("");

    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    if (!trimmedTitle) {
      setFormError("문의 제목을 입력해 주세요.");
      return;
    }
    if (trimmedTitle.length > INQUIRY_TITLE_MAX_LENGTH) {
      setFormError(`제목은 최대 ${INQUIRY_TITLE_MAX_LENGTH}자까지 입력할 수 있습니다.`);
      return;
    }
    if (!trimmedContent) {
      setFormError("문의 내용을 입력해 주세요.");
      return;
    }
    if (trimmedContent.length > INQUIRY_CONTENT_MAX_LENGTH) {
      setFormError(`내용은 최대 ${INQUIRY_CONTENT_MAX_LENGTH}자까지 입력할 수 있습니다.`);
      return;
    }

    const parsedOrderId = parseOptionalOrderId(orderIdInput);
    if (!parsedOrderId.valid) {
      setFormError("주문번호는 양의 정수로 입력해 주세요.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          category,
          orderId: parsedOrderId.value,
          title: trimmedTitle,
          content: trimmedContent,
        }),
      });
      if (!res.ok) {
        const message = await readErrorMessage(res);
        setFormError(message ?? "문의 등록에 실패했습니다.");
        return;
      }

      setCategory("ORDER");
      setOrderIdInput("");
      setTitle("");
      setContent("");
      setFormSuccess("문의가 등록되었습니다.");
      setLoading(true);
      setError("");
      setPage(0);
      setReloadKey((prev) => prev + 1);
    } catch {
      setFormError("문의 등록에 실패했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  const totalPages = Math.ceil(totalCount / INQUIRY_PAGE_SIZE);

  return (
    <div style={{ maxWidth: 640, margin: "80px auto", padding: 32 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 24,
        }}
      >
        <h1 className="heading-lg" style={{ margin: 0 }}>1:1 문의</h1>
        <a href="/mypage" className="btn btn-ghost">
          마이페이지로 돌아가기
        </a>
      </div>

      <section className="card blueprint elev-sm" style={{ padding: 20, marginBottom: 32 }}>
        <BlueprintCorners />
        <h3 style={{ marginTop: 0, marginBottom: 16 }}>새 문의 작성</h3>
        <form onSubmit={handleSubmit}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
            <div className="field" style={{ flex: "1 1 180px" }}>
              <label htmlFor="inquiry-category">문의 유형</label>
              <select
                id="inquiry-category"
                className="input"
                value={category}
                onChange={(e) => setCategory(e.target.value as InquiryCategory)}
              >
                {INQUIRY_CATEGORIES.map((code) => (
                  <option key={code} value={code}>
                    {inquiryCategoryLabel[code]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ flex: "1 1 180px" }}>
              <label htmlFor="inquiry-order-id">주문번호 (선택)</label>
              <input
                id="inquiry-order-id"
                type="text"
                inputMode="numeric"
                className="input"
                placeholder="예: 1024"
                value={orderIdInput}
                onChange={(e) => setOrderIdInput(e.target.value)}
              />
            </div>
          </div>

          <div className="field" style={{ marginBottom: 12 }}>
            <label htmlFor="inquiry-title">제목</label>
            <input
              id="inquiry-title"
              type="text"
              className="input"
              maxLength={INQUIRY_TITLE_MAX_LENGTH}
              placeholder="문의 제목을 입력해 주세요 (최대 200자)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="field" style={{ marginBottom: 12 }}>
            <label htmlFor="inquiry-content">문의 내용</label>
            <textarea
              id="inquiry-content"
              className="input"
              rows={5}
              maxLength={INQUIRY_CONTENT_MAX_LENGTH}
              placeholder="문의하실 내용을 자세히 입력해 주세요 (최대 5,000자)"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              style={{ resize: "vertical" }}
            />
            <div className="text-muted" style={{ fontSize: 12, textAlign: "right", marginTop: 4 }}>
              {content.length} / {INQUIRY_CONTENT_MAX_LENGTH}
            </div>
          </div>

          {formError && (
            <p role="alert" style={{ color: "var(--color-danger)", marginBottom: 12 }}>
              {formError}
            </p>
          )}
          {formSuccess && (
            <p role="status" style={{ color: "var(--color-success)", marginBottom: 12 }}>
              {formSuccess}
            </p>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              type="submit"
              className="btn btn-primary blueprint"
              disabled={submitting}
            >
              <BlueprintCorners />
              {submitting ? "등록 중..." : "문의 등록"}
            </button>
          </div>
        </form>
      </section>

      <h3 style={{ marginBottom: 16 }}>내 문의 내역</h3>

      {loading && (
        <p className="text-muted" role="status">
          문의 내역을 불러오는 중입니다...
        </p>
      )}

      {!loading && error && (
        <div role="alert" style={{ marginBottom: 16 }}>
          <p style={{ color: "var(--color-danger)", marginBottom: 8 }}>{error}</p>
          <button
            type="button"
            className="btn btn-secondary blueprint"
            onClick={handleRetry}
          >
            <BlueprintCorners />
            다시 시도
          </button>
        </div>
      )}

      {!loading && !error && inquiries.length === 0 && (
        <p className="text-muted">등록한 1:1 문의가 없습니다.</p>
      )}

      {!loading && !error && inquiries.length > 0 && (
        <ul
          style={{
            listStyle: "none",
            padding: 0,
            margin: 0,
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          {inquiries.map((inquiry) => (
            <li key={inquiry.id} className="card blueprint elev-sm" style={{ padding: 16 }}>
              <BlueprintCorners />
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                  marginBottom: 8,
                }}
              >
                <Tag variant={inquiryStatusVariant[inquiry.status] ?? "neutral"}>
                  {inquiryStatusLabel[inquiry.status] ?? inquiry.status}
                </Tag>
                <Tag variant="neutral">
                  {inquiryCategoryLabel[inquiry.category] ?? inquiry.category}
                </Tag>
                {inquiry.orderId !== null && (
                  <a
                    href={`/mypage/orders/${inquiry.orderId}`}
                    style={{ color: "var(--color-accent)", fontSize: 13 }}
                  >
                    주문 #{inquiry.orderId}
                  </a>
                )}
                <span className="text-muted" style={{ fontSize: 13, marginLeft: "auto" }}>
                  {serverTime(inquiry.createdAt).toLocaleDateString("ko-KR")}
                </span>
              </div>

              <h4 style={{ margin: "0 0 8px", fontSize: 16 }}>{inquiry.title}</h4>
              <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{inquiry.content}</p>

              {inquiry.status === "ANSWERED" && inquiry.answerContent && (
                <div
                  style={{
                    marginTop: 12,
                    paddingTop: 12,
                    borderTop: "1px solid var(--color-divider)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 6,
                    }}
                  >
                    <strong style={{ fontSize: 14 }}>운영자 답변</strong>
                    {inquiry.answeredAt && (
                      <span className="text-muted" style={{ fontSize: 12 }}>
                        {serverTime(inquiry.answeredAt).toLocaleDateString("ko-KR")}
                      </span>
                    )}
                  </div>
                  <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{inquiry.answerContent}</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {!loading && !error && totalPages > 1 && (
        <div style={{ display: "flex", justifyContent: "center", marginTop: 24 }}>
          <Pagination
            page={page + 1}
            totalPages={totalPages}
            onPageChange={handlePageChange}
          />
        </div>
      )}
    </div>
  );
}

/**
 * 1:1 고객 문의 페이지(`/inquiries`)의 Suspense 래퍼.
 *
 * `useSearchParams()`로 `?orderId=` 쿼리를 읽어 주문번호 입력칸을 미리 채우므로,
 * Next.js 정적/SSR 빌드 안전을 위해 Suspense 경계로 감싼다.
 *
 * @author leedohyun
 * @since 2026-12-25
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/122}
 */
export default function MyInquiriesPage() {
  return (
    // 비워 두면 본문이 그려질 때 푸터가 화면 안에서 크게 밀린다.
    <Suspense fallback={<div style={{ minHeight: "100vh" }} />}>
      <MyInquiriesContent />
    </Suspense>
  );
}
