"use client";

import { useEffect, useState } from "react";
import { BlueprintCorners, Dialog, Pagination, Tag } from "@posselect/ui";
import { readErrorMessage } from "@/lib/http";
import { serverTime } from "@/lib/order";
import {
  formatStarRating,
  parseTotalCount,
  REVIEW_PAGE_SIZE,
  reviewProductUrl,
  type ReviewItem,
} from "@/lib/review";

/**
 * 내가 작성한 리뷰 목록 페이지(`/reviews`).
 *
 * 게이트웨이 쿠키 인증으로 `/api/reviews/me`를 조회해 작성한 리뷰의 별점·본문·작성일·숨김 상태를
 * 보여 주고, 상품 상세 이동과 리뷰 삭제(`DELETE /api/reviews/{id}`)를 제공한다.
 *
 * @author leedohyun
 * @since 2026-12-17
 * @see {@link https://github.com/lee-dohyun/gateway/issues/333}
 */
export default function MyReviewsPage() {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [page, setPage] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ReviewItem | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/reviews/me?page=${page}&size=${REVIEW_PAGE_SIZE}`, {
      credentials: "include",
    })
      .then(async (res) => {
        if (!res.ok) {
          const message = await readErrorMessage(res);
          throw new Error(message ?? "리뷰 목록을 불러오지 못했습니다.");
        }
        const data: ReviewItem[] = await res.json();
        const total = parseTotalCount(res.headers.get("X-Total-Count"), data.length);
        if (!cancelled) {
          setReviews(data);
          setTotalCount(total);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "리뷰 목록을 불러오지 못했습니다.");
          setReviews([]);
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
    setActionError("");
    setPage(nextPage - 1);
  };

  const handleRetry = () => {
    setLoading(true);
    setError("");
    setActionError("");
    setReloadKey((prev) => prev + 1);
  };

  const handleDelete = async (review: ReviewItem) => {
    setDeletingId(review.id);
    setActionError("");
    try {
      const res = await fetch(`/api/reviews/${review.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        setPendingDelete(null);
        setReviews((prev) => prev.filter((item) => item.id !== review.id));
        setTotalCount((prev) => Math.max(0, prev - 1));
      } else {
        const message = await readErrorMessage(res);
        setActionError(message ?? "리뷰 삭제에 실패했습니다.");
      }
    } catch {
      setActionError("리뷰 삭제에 실패했습니다.");
    } finally {
      setDeletingId(null);
    }
  };

  const totalPages = Math.ceil(totalCount / REVIEW_PAGE_SIZE);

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
        <h1 className="heading-lg" style={{ margin: 0 }}>내 리뷰</h1>
        <a href="/mypage" className="btn btn-ghost">
          마이페이지로 돌아가기
        </a>
      </div>

      {actionError && (
        <p role="alert" style={{ color: "var(--color-danger)", marginBottom: 16 }}>
          {actionError}
        </p>
      )}

      {loading && (
        <p className="text-muted" role="status">
          리뷰를 불러오는 중입니다...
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

      {!loading && !error && reviews.length === 0 && (
        <p className="text-muted">작성한 리뷰가 없습니다.</p>
      )}

      {!loading && !error && reviews.length > 0 && (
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
          {reviews.map((review) => (
            <li key={review.id} className="card blueprint elev-sm" style={{ padding: 16 }}>
              <BlueprintCorners />
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 12,
                }}
              >
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                      marginBottom: 6,
                    }}
                  >
                    <span
                      aria-label={`별점 ${review.rating}점`}
                      style={{ color: "var(--color-warning)", fontWeight: 600 }}
                    >
                      {formatStarRating(review.rating)}
                    </span>
                    <span className="text-muted" style={{ fontSize: 13 }}>
                      {serverTime(review.createdAt).toLocaleDateString("ko-KR")}
                    </span>
                    {review.status === "HIDDEN" && <Tag variant="warning">숨김 처리됨</Tag>}
                  </div>
                  <p style={{ margin: "0 0 8px", whiteSpace: "pre-wrap" }}>{review.content}</p>
                  <a
                    href={reviewProductUrl(review.productId)}
                    style={{ color: "var(--color-accent)", fontSize: 14 }}
                  >
                    상품 상세 보기 (상품 #{review.productId})
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingDelete(review)}
                  disabled={deletingId === review.id}
                  className="btn btn-ghost"
                  style={{ color: "var(--color-danger)" }}
                >
                  {deletingId === review.id ? "삭제 중..." : "삭제"}
                </button>
              </div>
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
      {pendingDelete && (
        <Dialog
          title="리뷰 삭제"
          onClose={() => setPendingDelete(null)}
          actions={
            <>
              <button type="button" onClick={() => setPendingDelete(null)} className="btn btn-ghost">
                취소
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(pendingDelete)}
                disabled={deletingId === pendingDelete.id}
                className="btn btn-primary"
                style={{ background: "var(--color-danger)", borderColor: "var(--color-danger)", color: "#ffffff" }}
              >
                {deletingId === pendingDelete.id ? "삭제 중..." : "삭제"}
              </button>
            </>
          }
        >
          <p style={{ margin: 0 }}>
            작성한 리뷰를 삭제하시겠습니까? 삭제한 리뷰는 되돌릴 수 없습니다.
          </p>
        </Dialog>
      )}
    </div>
  );
}
