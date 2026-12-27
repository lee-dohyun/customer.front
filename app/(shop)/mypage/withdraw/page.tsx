"use client";

import { useState } from "react";
import { BlueprintCorners } from "@posselect/ui";
import { readErrorMessage } from "@/lib/http";
import { replaceLocation } from "@/lib/navigation";

/**
 * 회원 탈퇴 전용 화면(`/mypage/withdraw`).
 *
 * 마이페이지의 「로그아웃」 바로 옆에 있던 탈퇴 버튼을 분리하고, 실제 백엔드 파기 정책(gateway#446:
 * auth.api `MemberPurgeService`, product.api `MemberDataPurgeService`)에 따라 삭제·보관 항목을
 * 정확히 안내한 뒤 확인 체크를 거쳐야만 `DELETE /api/auth/me` 를 호출할 수 있게 한다.
 *
 * 이 경로는 로그인한 회원 전용이므로 게이트웨이 `PUBLIC_EXACT_PATHS` 에 등록하지 않는다.
 *
 * @author antigravity
 * @since 2026-12-27
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/116}
 * @see {@link https://github.com/lee-dohyun/gateway/issues/446}
 */
export default function WithdrawPage() {
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleWithdraw = async () => {
    if (!confirmed || submitting) return;
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        replaceLocation("/login");
        return;
      }
      if (res.status === 401) {
        setError("로그인이 만료되었습니다. 다시 로그인한 뒤 탈퇴를 진행해주세요.");
        return;
      }
      const message = await readErrorMessage(res);
      setError(message ?? "탈퇴 처리에 실패했습니다. 잠시 후 다시 시도해주세요.");
    } catch {
      setError("네트워크 연결이 불안정해 탈퇴를 처리하지 못했습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main style={{ maxWidth: 560, margin: "80px auto", padding: "32px 20px" }}>
      <a href="/profile" className="text-muted" style={{ display: "inline-block", padding: "4px 0" }}>
        ← 나의 정보
      </a>
      <h1 className="heading-lg" style={{ marginTop: 8, marginBottom: 16 }}>
        회원 탈퇴
      </h1>
      <p style={{ margin: "0 0 24px", color: "var(--color-neutral-700)", fontSize: 14 }}>
        탈퇴하기 전에 삭제되는 정보와 법령·정책에 따라 보관되는 정보를 꼭 확인해주세요. 탈퇴 후에는
        계정을 복구할 수 없습니다.
      </p>

      <section className="card blueprint elev-sm" style={{ marginBottom: 16 }}>
        <BlueprintCorners />
        <h2 className="heading-md" style={{ marginTop: 0, marginBottom: 10 }}>
          바로 삭제되는 정보
        </h2>
        <ul style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 6, fontSize: 14 }}>
          <li>계정 정보(로그인 계정, 이름, 이메일, 휴대폰 번호, 마케팅 수신 동의)</li>
          <li>저장한 배송지, 회원 등급 이력, 휴대폰 인증 기록</li>
          <li>찜 목록, 장바구니</li>
          <li>작성 후 3년이 지난 1:1 문의</li>
        </ul>
      </section>

      <section className="card blueprint elev-sm" style={{ marginBottom: 24 }}>
        <BlueprintCorners />
        <h2 className="heading-md" style={{ marginTop: 0, marginBottom: 10 }}>
          보관되거나 익명 처리되는 정보
        </h2>
        <ul style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 6, fontSize: 14 }}>
          <li>
            <strong>주문·결제 기록</strong>: 전자상거래법 시행령 제6조에 따라 5년간 보관됩니다.
          </li>
          <li>
            <strong>최근 3년 이내의 1:1 문의</strong>: 소비자 불만·분쟁처리 기록 보존 의무에 따라 3년간
            보관 후 자동 삭제됩니다.
          </li>
          <li>
            <strong>상품 리뷰</strong>: 작성자 이름과 회원 연결은 삭제(익명 처리)되며, 별점과 내용만 남습니다.
          </li>
        </ul>
      </section>

      <label
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 10,
          fontSize: 14,
          marginBottom: 20,
          cursor: "pointer",
          minHeight: 24,
        }}
      >
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          style={{ marginTop: 3, width: 18, height: 18, flexShrink: 0 }}
        />
        <span>위 안내를 모두 확인했으며, 회원 탈퇴가 되돌릴 수 없음을 이해했습니다.</span>
      </label>

      {error && (
        <p role="alert" style={{ color: "var(--color-danger)", fontSize: 14, margin: "0 0 16px" }}>
          {error}
        </p>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <button
          type="button"
          className="btn btn-primary btn-block"
          disabled={!confirmed || submitting}
          aria-busy={submitting || undefined}
          onClick={handleWithdraw}
          style={{
            minHeight: 48,
            background: "var(--color-danger)",
            borderColor: "var(--color-danger)",
            color: "#ffffff",
          }}
        >
          {submitting ? "탈퇴 처리 중..." : "회원 탈퇴"}
        </button>
        <a href="/mypage" className="btn btn-secondary btn-block" style={{ minHeight: 48 }}>
          취소하고 마이페이지로 돌아가기
        </a>
      </div>
    </main>
  );
}
