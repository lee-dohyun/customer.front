"use client";

import { useState } from "react";
import { Logo } from "@posselect/ui";
import { toE164 } from "@/lib/phone";

type FindIdMode = "phone" | "joinDate";

/**
 * 아이디 찾기 화면(`/find-id`, gateway#463).
 *
 * 기본은 휴대폰 번호(`POST /api/auth/find-id` `{ name, phoneNumber }`)이며,
 * 보조 탭으로 기존 가입일 방식(`{ name, joinDate }`)도 유지한다.
 */
export default function FindIdPage() {
  const [mode, setMode] = useState<FindIdMode>("phone");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [joinDate, setJoinDate] = useState("");
  const [error, setError] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMaskedEmail("");

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("이름을 입력하세요.");
      return;
    }

    let payload: { name: string; phoneNumber?: string; joinDate?: string };
    if (mode === "phone") {
      const normalized = toE164(phone, "82");
      if (normalized.error) {
        setError(normalized.error);
        return;
      }
      payload = { name: trimmedName, phoneNumber: normalized.value };
    } else {
      if (!joinDate) {
        setError("이름과 가입일을 입력하세요.");
        return;
      }
      payload = { name: trimmedName, joinDate };
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/find-id", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const body = await res.json();
        setMaskedEmail(body.maskedEmail);
      } else {
        setError("일치하는 계정을 찾을 수 없습니다.");
      }
    } catch {
      setError("아이디 찾기 중 오류가 발생했습니다.");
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

        <h1 className="heading-md" style={{ textAlign: "center", marginBottom: maskedEmail ? 8 : 24 }}>
          {maskedEmail ? "아이디를 찾았습니다" : "아이디 찾기"}
        </h1>

        {maskedEmail ? (
          <div style={{ textAlign: "center" }}>
            <p style={{ color: "var(--color-neutral-700)", fontSize: 14, marginBottom: 24 }}>
              가입하신 이메일은 <strong>{maskedEmail}</strong> 입니다.
            </p>
            <a href="/login" className="btn btn-primary btn-block">
              로그인하러 가기
            </a>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div role="tablist" aria-label="아이디 찾기 방법" style={{ display: "flex", gap: 6, marginBottom: 16 }}>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "phone"}
                className={mode === "phone" ? "btn btn-primary" : "btn btn-ghost"}
                style={{ flex: 1 }}
                onClick={() => {
                  setMode("phone");
                  setError("");
                }}
              >
                휴대폰 번호로 찾기
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "joinDate"}
                className={mode === "joinDate" ? "btn btn-primary" : "btn btn-ghost"}
                style={{ flex: 1 }}
                onClick={() => {
                  setMode("joinDate");
                  setError("");
                }}
              >
                가입일로 찾기
              </button>
            </div>

            <div className="field" style={{ marginBottom: 12 }}>
              <label htmlFor="name">이름</label>
              <input
                id="name"
                type="text"
                autoComplete="name"
                className="input"
                placeholder="가입 시 입력한 이름"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            {mode === "phone" ? (
              <div className="field" style={{ marginBottom: 12 }}>
                <label htmlFor="phoneNumber">휴대폰 번호</label>
                <input
                  id="phoneNumber"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  className="input"
                  placeholder="예: 010-1234-5678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>
            ) : (
              <div className="field" style={{ marginBottom: 12 }}>
                <label htmlFor="joinDate">가입일</label>
                <input
                  id="joinDate"
                  type="date"
                  autoComplete="off"
                  className="input"
                  value={joinDate}
                  onChange={(e) => setJoinDate(e.target.value)}
                  required
                />
              </div>
            )}

            {error && (
              <div role="alert" style={{ color: "var(--color-danger)", fontSize: 13, marginBottom: 16 }}>
                {error}
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={submitting}
              style={{ marginBottom: 16 }}
            >
              {submitting ? "조회 중..." : "아이디 찾기"}
            </button>
          </form>
        )}

        <div style={{ display: "flex", justifyContent: "center", gap: 12, fontSize: "12.5px", color: "var(--color-neutral-700)" }}>
          <a href="/login" style={{ color: "inherit", padding: "4px 0" }}>
            로그인으로 돌아가기
          </a>
        </div>
      </div>
    </div>
  );
}
