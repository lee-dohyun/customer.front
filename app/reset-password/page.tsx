"use client";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Logo } from "@posselect/ui";
import { PASSWORD_RULE_HINT, readPasswordPolicyViolation, validatePassword } from "@/lib/password";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const email = searchParams.get("email") || "";
  const token = searchParams.get("token") || "";
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email || !token) {
      setError("링크가 유효하지 않습니다. 비밀번호 찾기를 다시 시도해주세요.");
      return;
    }
    if (!password) {
      setError("새 비밀번호를 입력하세요.");
      return;
    }
    const passwordError = validatePassword(password, email);
    if (passwordError) {
      setError(passwordError);
      return;
    }
    if (password !== passwordConfirm) {
      setError("비밀번호가 일치하지 않습니다.");
      return;
    }
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token, newPassword: password }),
      });
      if (res.ok) {
        setDone(true);
        return;
      }
      // 비밀번호 정책 위반(400 PASSWORD_POLICY_VIOLATION)이면 링크는 아직 유효하다 — 서버 문구를 보여 주고
      // 다른 비밀번호로 다시 시도하게 한다. 그 밖의 400(본문 없음)은 토큰 만료·불일치다.
      const policyMessage = await readPasswordPolicyViolation(res);
      setError(policyMessage ?? "링크가 만료되었거나 이미 사용되었습니다. 비밀번호 찾기를 다시 시도해주세요.");
    } catch {
      setError("비밀번호 재설정 중 오류가 발생했습니다.");
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--color-bg)" }}>
      <div style={{ maxWidth: 420, width: "100%", padding: "36px 32px", border: "1px solid var(--color-divider)" }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 24 }}>
          <Logo size={24} />
        </div>

        <h1 className="heading-md" style={{ textAlign: "center", marginBottom: done ? 8 : 24 }}>
          {done ? "비밀번호가 변경되었습니다" : "비밀번호 재설정"}
        </h1>

        {done ? (
          <div style={{ textAlign: "center" }}>
            <a href="/login" className="btn btn-primary btn-block">
              로그인하러 가기
            </a>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="field" style={{ marginBottom: 12 }}>
              <label htmlFor="password">새 비밀번호</label>
              <input
                id="password"
                type="password"
                className="input"
                placeholder={PASSWORD_RULE_HINT}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="field" style={{ marginBottom: 12 }}>
              <label htmlFor="passwordConfirm">새 비밀번호 확인</label>
              <input
                id="passwordConfirm"
                type="password"
                className="input"
                placeholder="••••••••"
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                required
              />
            </div>

            {error && (
              <div style={{ color: "var(--color-danger)", fontSize: 13, marginBottom: 16 }}>{error}</div>
            )}

            <button type="submit" className="btn btn-primary btn-block" style={{ marginBottom: 16 }}>
              비밀번호 변경
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
