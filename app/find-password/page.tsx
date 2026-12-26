"use client";

import { useState } from "react";
import { Logo } from "@posselect/ui";

const ERRORS = {
  empty: "이메일을 입력하세요.",
  invalid: "이메일 주소를 확인한 뒤 다시 시도해주세요.",
  tooMany: "요청이 많아 메일을 보내지 못했습니다. 잠시 후 다시 시도해주세요.",
  server: "일시적인 문제로 메일을 보내지 못했습니다. 잠시 후 다시 시도해주세요.",
  network: "서버에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해주세요.",
} as const;

function errorFor(status: number): string {
  if (status === 429) return ERRORS.tooMany;
  if (status === 400) return ERRORS.invalid;
  return ERRORS.server;
}

/**
 * 비밀번호 찾기 화면(`/find-password`).
 *
 * auth.api 는 가입하지 않은 이메일에도 200 을 준다. 그래서 200 이 아닌 응답은 계정과 무관한 실패이고,
 * 그대로 다시 시도하라고 알려도 가입 여부가 드러나지 않는다.
 *
 * @author leedohyun
 * @since 2026-12-26
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/120}
 */
export default function FindPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError("");
    if (!email) {
      setError(ERRORS.empty);
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.ok) {
        setSent(true);
      } else {
        setError(errorFor(res.status));
      }
    } catch {
      setError(ERRORS.network);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--color-bg)" }}>
      <div style={{ maxWidth: 420, width: "100%", padding: "36px 32px", border: "1px solid var(--color-divider)" }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 24 }}>
          <Logo size={24} />
        </div>

        <h1 className="heading-md" style={{ textAlign: "center", marginBottom: sent ? 8 : 24 }}>
          {sent ? "메일을 확인해주세요" : "비밀번호 찾기"}
        </h1>

        {sent ? (
          <div role="status">
            <p style={{ color: "var(--color-neutral-700)", fontSize: 14, marginBottom: 16, textAlign: "center", overflowWrap: "anywhere" }}>
              {email}로 비밀번호 재설정 메일을 보냈습니다(가입된 이메일인 경우). 메일의 링크는 1시간 동안 유효합니다.
            </p>
            <div style={{ fontSize: 14, marginBottom: 24 }}>
              <p style={{ margin: "0 0 4px", fontWeight: 600 }}>몇 분이 지나도 메일이 오지 않으면</p>
              <ul style={{ margin: 0, paddingLeft: 20, listStyle: "disc" }}>
                <li>스팸함을 확인해주세요.</li>
                <li>가입할 때 쓴 이메일이 맞는지 확인해주세요.</li>
                <li>그래도 없으면 아래에서 메일을 다시 받아주세요.</li>
              </ul>
            </div>
            <a href="/login" className="btn btn-primary btn-block" style={{ minHeight: 48, marginBottom: 8 }}>
              로그인으로 돌아가기
            </a>
            <button
              type="button"
              className="btn btn-secondary btn-block"
              style={{ minHeight: 48 }}
              onClick={() => setSent(false)}
            >
              메일 다시 받기
            </button>
          </div>
        ) : (
          <>
            <form onSubmit={handleSubmit}>
              <div className="field" style={{ marginBottom: 12 }}>
                <label htmlFor="email">이메일</label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  className="input"
                  placeholder="가입 시 등록한 이메일"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-describedby={error ? "find-password-error" : undefined}
                  required
                />
              </div>

              {error && (
                <div id="find-password-error" role="alert" style={{ color: "var(--color-danger)", fontSize: 13, marginBottom: 16 }}>
                  {error}
                </div>
              )}

              <button type="submit" className="btn btn-primary btn-block" style={{ minHeight: 48, marginBottom: 16 }} disabled={submitting}>
                {submitting ? "보내는 중..." : "재설정 메일 받기"}
              </button>
            </form>
            <div style={{ display: "flex", justifyContent: "center", fontSize: "12.5px", color: "var(--color-neutral-700)" }}>
              <a href="/login" style={{ color: "inherit", padding: "4px 0" }}>
                로그인으로 돌아가기
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
