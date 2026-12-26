"use client";

import { useEffect, useState } from "react";
import { BlueprintCorners, Dialog, EmptyState, Pagination, Select, Tag } from "@posselect/ui";
import { readErrorMessage } from "@/lib/http";
import {
  buildNotificationsUrl,
  NOTIFICATION_PAGE_SIZE,
  NOTIFICATION_TYPE_FILTER_OPTIONS,
  notificationTypeLabel,
  safeNotificationLink,
  type NotificationInboxResponse,
  type NotificationItem,
} from "@/lib/notifications";
import { serverTime } from "@/lib/order";

/**
 * 전체 알림함 페이지(`/mypage/notifications`, gateway#463).
 *
 * 헤더 드롭다운 20건 제한으로 과거 알림이 묻히는 문제를 해소하기 위해
 * 페이지네이션·안 읽음/유형 필터·읽음 처리·개별/읽은 알림 삭제를 제공한다.
 *
 * @author leedohyun
 * @since 2026-12-26
 * @see {@link https://github.com/lee-dohyun/gateway/issues/463}
 */
export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [typeFilter, setTypeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmClearRead, setConfirmClearRead] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(
      buildNotificationsUrl({
        page,
        size: NOTIFICATION_PAGE_SIZE,
        unreadOnly,
        type: typeFilter || undefined,
      }),
      { credentials: "include" },
    )
      .then(async (res) => {
        if (!res.ok) {
          const message = await readErrorMessage(res);
          throw new Error(message ?? "알림 목록을 불러오지 못했습니다.");
        }
        const data: NotificationInboxResponse = await res.json();
        const headerTotal = Number.parseInt(res.headers.get("X-Total-Count") ?? "", 10);
        let total = data.items.length;
        if (typeof data.totalElements === "number") {
          total = data.totalElements;
        } else if (!Number.isNaN(headerTotal)) {
          total = headerTotal;
        }
        const pages =
          typeof data.totalPages === "number"
            ? data.totalPages
            : Math.ceil(total / NOTIFICATION_PAGE_SIZE);
        if (!cancelled) {
          setItems(data.items ?? []);
          setUnreadCount(data.unreadCount ?? 0);
          setTotalElements(total);
          setTotalPages(pages);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "알림 목록을 불러오지 못했습니다.");
          setItems([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page, unreadOnly, typeFilter, reloadKey]);

  const reload = (nextPage = page) => {
    setLoading(true);
    setError("");
    setPage(nextPage);
    setReloadKey((prev) => prev + 1);
  };

  const handleMarkRead = async (id: string) => {
    setBusyId(id);
    setError("");
    setStatusMessage("");
    try {
      const res = await fetch(`/api/auth/notifications/${encodeURIComponent(id)}/read`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        setError((await readErrorMessage(res)) ?? "읽음 처리에 실패했습니다.");
        return;
      }
      setItems((prev) =>
        unreadOnly
          ? prev.filter((item) => item.id !== id)
          : prev.map((item) => (item.id === id ? { ...item, read: true } : item)),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      setError("읽음 처리에 실패했습니다.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteOne = async (item: NotificationItem) => {
    setBusyId(item.id);
    setError("");
    setStatusMessage("");
    try {
      const res = await fetch(`/api/auth/notifications/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        setError((await readErrorMessage(res)) ?? "알림 삭제에 실패했습니다.");
        return;
      }
      setStatusMessage("알림을 삭제했습니다.");
      reload(items.length === 1 && page > 0 ? page - 1 : page);
    } catch {
      setError("알림 삭제에 실패했습니다.");
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    setBulkBusy(true);
    setError("");
    setStatusMessage("");
    try {
      const res = await fetch("/api/auth/notifications/read-all", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        setError((await readErrorMessage(res)) ?? "모두 읽음 처리에 실패했습니다.");
        return;
      }
      setStatusMessage("모든 알림을 읽음 처리했습니다.");
      reload(0);
    } catch {
      setError("모두 읽음 처리에 실패했습니다.");
    } finally {
      setBulkBusy(false);
    }
  };

  const handleDeleteRead = async () => {
    setConfirmClearRead(false);
    setBulkBusy(true);
    setError("");
    setStatusMessage("");
    try {
      const res = await fetch("/api/auth/notifications/read", {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        setError((await readErrorMessage(res)) ?? "읽은 알림 삭제에 실패했습니다.");
        return;
      }
      setStatusMessage("읽은 알림을 모두 삭제했습니다.");
      reload(0);
    } catch {
      setError("읽은 알림 삭제에 실패했습니다.");
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <main style={{ maxWidth: 680, margin: "80px auto", padding: 32 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 16,
        }}
      >
        <div>
          <h1 className="heading-lg" style={{ margin: 0 }}>알림함</h1>
          <p className="text-muted" style={{ margin: "4px 0 0", fontSize: 14 }}>
            전체 {totalElements.toLocaleString("ko-KR")}건 · 안 읽음 {unreadCount.toLocaleString("ko-KR")}건
          </p>
        </div>
        <a href="/mypage" className="btn btn-ghost">
          마이페이지로 돌아가기
        </a>
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 16,
        }}
      >
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <button
            type="button"
            className={!unreadOnly ? "btn btn-primary" : "btn btn-ghost"}
            aria-pressed={!unreadOnly}
            onClick={() => {
              setUnreadOnly(false);
              setLoading(true);
              setError("");
              setPage(0);
            }}
          >
            전체
          </button>
          <button
            type="button"
            className={unreadOnly ? "btn btn-primary" : "btn btn-ghost"}
            aria-pressed={unreadOnly}
            onClick={() => {
              setUnreadOnly(true);
              setLoading(true);
              setError("");
              setPage(0);
            }}
          >
            안 읽음
          </button>
          <Select
            aria-label="알림 유형 필터"
            value={typeFilter}
            style={{ width: "auto", minWidth: 140 }}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setLoading(true);
              setError("");
              setPage(0);
            }}
          >
            {NOTIFICATION_TYPE_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-secondary blueprint"
            disabled={bulkBusy || unreadCount === 0}
            onClick={handleMarkAllRead}
          >
            <BlueprintCorners />
            모두 읽음
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ color: "var(--color-danger)" }}
            disabled={bulkBusy}
            onClick={() => setConfirmClearRead(true)}
          >
            읽은 알림 삭제
          </button>
        </div>
      </div>

      {statusMessage && (
        <p role="status" style={{ color: "var(--color-success)", marginBottom: 12 }}>
          {statusMessage}
        </p>
      )}
      {error && (
        <div role="alert" style={{ marginBottom: 16 }}>
          <p style={{ color: "var(--color-danger)", marginBottom: 8 }}>{error}</p>
          <button type="button" className="btn btn-secondary blueprint" onClick={() => reload(page)}>
            <BlueprintCorners />
            다시 시도
          </button>
        </div>
      )}

      {loading && (
        <p className="text-muted" role="status">
          알림을 불러오는 중입니다...
        </p>
      )}

      {!loading && !error && items.length === 0 && (
        <EmptyState
          icon={<span aria-hidden="true">🔔</span>}
          title={unreadOnly ? "안 읽은 알림이 없습니다." : "받은 알림이 없습니다."}
          description="주문 상태, 문의 답변, 재입고 소식이 도착하면 여기에 표시됩니다."
        />
      )}

      {!loading && !error && items.length > 0 && (
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
          {items.map((item) => {
            const safeHref = safeNotificationLink(item.linkUrl);
            const busy = busyId === item.id;
            return (
              <li
                key={item.id}
                className="card blueprint elev-sm"
                style={{
                  padding: 16,
                  opacity: item.read ? 0.8 : 1,
                }}
              >
                <BlueprintCorners />
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
                  <Tag variant={item.read ? "neutral" : "accent"}>
                    {notificationTypeLabel(item.type)}
                  </Tag>
                  {!item.read && <Tag variant="warning">안 읽음</Tag>}
                  <span className="text-muted" style={{ fontSize: 12.5, marginLeft: "auto" }}>
                    {serverTime(item.createdAt).toLocaleString("ko-KR")}
                  </span>
                </div>

                <div style={{ fontWeight: item.read ? 500 : 700, marginBottom: item.body ? 4 : 0 }}>
                  {safeHref ? (
                    <a
                      href={safeHref}
                      style={{ color: "inherit", textDecoration: "underline" }}
                      onClick={() => {
                        if (!item.read) void handleMarkRead(item.id);
                      }}
                    >
                      {item.title}
                    </a>
                  ) : (
                    item.title
                  )}
                </div>

                {item.body && (
                  <p className="text-muted" style={{ margin: "4px 0 0", fontSize: 14, whiteSpace: "pre-wrap" }}>
                    {item.body}
                  </p>
                )}

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 10 }}>
                  {safeHref && (
                    <a
                      href={safeHref}
                      className="btn btn-ghost"
                      style={{ padding: "4px 8px", fontSize: 13 }}
                      onClick={() => {
                        if (!item.read) void handleMarkRead(item.id);
                      }}
                    >
                      자세히 보기
                    </a>
                  )}
                  {!item.read && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "4px 8px", fontSize: 13 }}
                      disabled={busy}
                      onClick={() => handleMarkRead(item.id)}
                    >
                      읽음
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: "4px 8px", fontSize: 13, color: "var(--color-danger)" }}
                    disabled={busy}
                    onClick={() => handleDeleteOne(item)}
                  >
                    삭제
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!loading && !error && totalPages > 1 && (
        <div style={{ display: "flex", justifyContent: "center", marginTop: 24 }}>
          <Pagination
            page={page + 1}
            totalPages={totalPages}
            onPageChange={(nextPage) => {
              setLoading(true);
              setError("");
              setPage(nextPage - 1);
            }}
          />
        </div>
      )}

      {confirmClearRead && (
        <Dialog
          onClose={() => setConfirmClearRead(false)}
          title="읽은 알림을 모두 삭제하시겠습니까?"
          actions={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmClearRead(false)}>
                취소
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ background: "var(--color-danger)", borderColor: "var(--color-danger)" }}
                onClick={handleDeleteRead}
              >
                삭제하기
              </button>
            </>
          }
        >
          <p style={{ margin: 0 }}>삭제된 알림은 되돌릴 수 없습니다. 안 읽은 알림은 유지됩니다.</p>
        </Dialog>
      )}
    </main>
  );
}
