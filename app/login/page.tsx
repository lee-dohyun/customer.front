"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Logo } from "@posselect/ui";
import { PasswordInput } from "@/app/components/PasswordInput";
import { LOGIN_NETWORK_ERROR_MESSAGE, resolveLoginErrorMessage } from "@/lib/auth-error";
import { replaceLocation, safeRedirectUri, withHash } from "@/lib/navigation";
import { GUEST_ORDER_URL } from "@/lib/urls";

const RESUMED_AT_KEY = "posselect_login_resumed_at";
const RESUME_COOLDOWN_MS = 10_000;

/** 방금 이어 준 로그인으로도 되돌아왔다면 다시 시도하지 않는다 — 두 화면을 끝없이 오가지 않게 한다. */
function canResumeLogin(): boolean {
  // LOGIN_SESSION 은 auth.api 가 주는 표시용 쿠키다. 로그인 유지 기간 동안만 남아 있다(gateway#445).
  if (!document.cookie.split("; ").includes("LOGIN_SESSION=1")) return false;
  return Date.now() - Number(sessionStorage.getItem(RESUMED_AT_KEY) ?? 0) > RESUME_COOLDOWN_MS;
}

/**
 * 이메일·비밀번호 및 간편 로그인 폼.
 *
 * auth.api 는 이메일을 계정 아이디로 사용하므로 입력 라벨·형식·자동완성을 실제 규칙에 맞춘다.
 * 429·503·네트워크 오류를 자격증명 오류와 구분해 안내하고, 전송 중 중복 제출을 막는다.
 *
 * @author antigravity
 * @since 2026-12-27
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/113}
 */
function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const searchParams = useSearchParams();

  // 게이트웨이는 액세스 토큰(5분)만 보고 이 화면으로 보낸다. 아직 유지 기간 안이면 묻지 않고 보던 화면으로 돌려보낸다.
  useEffect(() => {
    if (!canResumeLogin()) return;
    let cancelled = false;
    fetch("/api/auth/refresh", { method: "POST", credentials: "include" })
      .then((res) => {
        if (cancelled || !res.ok) return;
        sessionStorage.setItem(RESUMED_AT_KEY, String(Date.now()));
        replaceLocation(withHash(safeRedirectUri(searchParams.get("redirect_uri")), window.location.hash));
      })
      .catch(() => {
        // 갱신하지 못하면 로그인 폼을 그대로 쓴다.
      });
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError("");
    setNeedsVerification(false);
    setResent(false);
    if (!email.trim() || !password) {
      setError("이메일과 비밀번호를 입력하세요.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim(), password, rememberMe }),
      });
      if (res.ok) {
        const redirectUri = safeRedirectUri(searchParams.get("redirect_uri"));
        window.location.href = withHash(redirectUri, window.location.hash);
        return;
      }
      const body = await res.json().catch(() => null);
      const errorCode =
        body && typeof body === "object" && typeof (body as { error?: unknown }).error === "string"
          ? (body as { error: string }).error
          : null;
      if (res.status === 403 && errorCode === "EMAIL_NOT_VERIFIED") {
        setNeedsVerification(true);
      }
      setError(resolveLoginErrorMessage(res.status, errorCode));
    } catch (err) {
      if (err instanceof TypeError) {
        setError(LOGIN_NETWORK_ERROR_MESSAGE);
      } else {
        setError("로그인 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    try {
      await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      setResent(true);
    } finally {
      setResending(false);
    }
  };

  const handleSocialLogin = (provider: string) => {
    const keycloakUrl = process.env.NEXT_PUBLIC_KEYCLOAK_URL || "https://keycloak.posselect.com";
    // CSRF 방지용 state — 콜백(auth.api)이 같은 오리진 쿠키로 받은 값과 대조한다.
    const state = crypto.randomUUID();
    document.cookie = `oauth_state=${state}; path=/; max-age=300; SameSite=Lax; Secure`;
    const redirectUri = encodeURIComponent(window.location.origin + "/api/auth/callback");
    // Keycloak /userinfo 호출 시 Access Token 에 openid 스코프가 없으면 403 이 반환된다 (customer.front#95).
    // 「로그인 상태 유지」는 offline_access 로 요청해야 14일 동안 갱신할 수 있다(gateway#445).
    const scope = encodeURIComponent(`openid email profile${rememberMe ? " offline_access" : ""}`);
    const authUrl = `${keycloakUrl}/realms/customer/protocol/openid-connect/auth?client_id=auth-api-backend&response_type=code&scope=${scope}&kc_idp_hint=${provider}&redirect_uri=${redirectUri}&state=${state}`;
    window.location.href = authUrl;
  };

  // 어느 칸이 틀렸는지는 서버가 알려 주지 않으므로(계정 존재 노출 방지) 두 칸을 함께 오류 문구에 잇는다.
  const errorProps = error && !needsVerification
    ? { "aria-invalid": true, "aria-describedby": "login-error" }
    : {};

  return (
    <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--color-bg)" }}>
      <div style={{ maxWidth: 420, width: "100%", padding: "36px 32px", border: "1px solid var(--color-divider)" }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 24 }}>
          <Logo size={24} />
        </div>
        <h1 className="sr-only">로그인</h1>

        <form onSubmit={handleSubmit}>
          <div className="field" style={{ marginBottom: 12 }}>
            <label htmlFor="email">이메일</label>
            <input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              className="input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              {...errorProps}
            />
          </div>
          <div className="field" style={{ marginBottom: 12 }}>
            <PasswordInput
              id="password"
              label="비밀번호"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              {...errorProps}
            />
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--color-neutral-700)", marginBottom: 20 }}>
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />
            로그인 상태 유지
          </label>

          {error && (
            <div id="login-error" role="alert" style={{ color: "var(--color-danger)", fontSize: 13, marginBottom: 16 }}>{error}</div>
          )}
          {needsVerification &&
            (resent ? (
              <div role="status" style={{ color: "var(--color-accent)", fontSize: 13, marginBottom: 16 }}>
                인증 메일을 다시 보냈습니다. 메일함을 확인해주세요.
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-secondary btn-block"
                onClick={handleResend}
                disabled={resending}
                style={{ marginBottom: 16, minHeight: 48 }}
              >
                {resending ? "발송 중..." : "인증 메일 다시 받기"}
              </button>
            ))}

          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={submitting}
            aria-busy={submitting || undefined}
            style={{ marginBottom: 16, minHeight: 48 }}
          >
            {submitting ? "로그인 중..." : "로그인"}
          </button>
        </form>

        <div style={{ display: "flex", justifyContent: "center", gap: 12, fontSize: "12.5px", color: "var(--color-neutral-700)" }}>
          <a href="/find-id" style={{ color: "inherit" }}>
            아이디 찾기
          </a>
          <span>|</span>
          <a href="/find-password" style={{ color: "inherit" }}>
            비밀번호 찾기
          </a>
          <span>|</span>
          <a href="/signup" style={{ color: "var(--color-text)", fontWeight: 600 }}>
            회원가입
          </a>
        </div>

        <div style={{ marginTop: 12, textAlign: "center", fontSize: "12.5px" }}>
          <a href={GUEST_ORDER_URL} style={{ color: "var(--color-neutral-700)", textDecoration: "underline" }}>
            비회원 주문조회
          </a>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "28px 0" }}>
          <div style={{ flex: 1, height: 1, background: "var(--color-divider)" }} />
          <div style={{ fontSize: 12, color: "var(--color-neutral-700)" }}>간편 로그인</div>
          <div style={{ flex: 1, height: 1, background: "var(--color-divider)" }} />
        </div>

        {/*
          카카오 로그인은 잠시 비활성화(customer.front#39). Keycloak IdP 등록까지는
          끝났지만, 카카오 콘솔에서 이메일(account_email) 동의항목이 "권한 없음"이라
          email이 null로 넘어오고, Keycloak이 그 경우 first broker login 플로우를
          강제 재실행하면서(KC-SERVICES0020) 잘못된 경로로 빠져 로그인이 완료되지 않는다.
          네이버 로그인: 아직 네이버 개발자 콘솔에 앱 등록 전(customer.front#2) — Keycloak IdP도 미등록.
          사용 불가 버튼이 활성 버튼처럼 보이지 않도록 흐리게 처리하고 "준비 중"을 명시한다.
        */}
        <div style={{ display: "flex", gap: 16, justifyContent: "center", alignItems: "flex-start" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <button
              type="button"
              aria-label="카카오 로그인 (준비 중)"
              disabled
              style={{ width: 48, height: 48, border: "1px dashed var(--color-divider)", borderRadius: "50%", background: "#FEE500", color: "#1d1f20", cursor: "not-allowed", opacity: 0.45 }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" style={{ margin: "0 auto" }}>
                <path d="M12 3C6.5 3 2 6.6 2 11c0 2.8 1.9 5.3 4.7 6.7-.2.7-1 3.5-1 3.7 0 0 2.6-1.7 3.6-2.4.9.1 1.8.2 2.7.2 5.5 0 10-3.6 10-8s-4.5-8-10-8z"></path>
              </svg>
            </button>
            <span style={{ fontSize: 11, color: "var(--color-neutral-700)" }}>준비 중</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <button
              type="button"
              aria-label="네이버 로그인 (준비 중)"
              disabled
              style={{ width: 48, height: 48, border: "1px dashed var(--color-divider)", borderRadius: "50%", background: "#03C75A", color: "#ffffff", cursor: "not-allowed", fontWeight: 800, fontSize: 15, opacity: 0.45 }}
            >
              N
            </button>
            <span style={{ fontSize: 11, color: "var(--color-neutral-700)" }}>준비 중</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <button
              type="button"
              aria-label="구글 로그인"
              onClick={() => handleSocialLogin("google")}
              style={{ width: 48, height: 48, border: "1px solid var(--color-divider)", borderRadius: "50%", background: "#ffffff", color: "var(--color-text)", cursor: "pointer", fontWeight: 700, fontSize: 15 }}
            >
              G
            </button>
            <span style={{ fontSize: 11, color: "var(--color-neutral-700)" }}>Google</span>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
