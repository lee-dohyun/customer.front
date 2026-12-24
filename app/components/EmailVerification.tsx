"use client";

import { useEffect, useState } from "react";
import { readErrorMessage } from "@/lib/http";

/** 이메일 인증 블록의 사용자 노출 문구. 서버가 준 문구가 있으면 그것이 우선이다. */
const MESSAGES = {
  emailLabel: "이메일",
  emailPlaceholder: "you@example.com",
  emailRequired: "이메일을 입력하세요.",

  codeLabel: "이메일 인증번호",
  codePlaceholder: "6자리 숫자",
  codeHint: "메일로 받은 인증번호를 10분 안에 입력하세요. 메일이 보이지 않으면 스팸함도 확인해주세요.",
  codeRequired: "인증번호를 입력하세요.",
  sendFailed: "인증 메일 발송에 실패했습니다. 잠시 후 다시 시도해주세요.",
  cooldown: "인증번호를 너무 자주 요청했습니다. 잠시 후 다시 시도해주세요.",
  verifyFailed: "인증번호 확인에 실패했습니다. 잠시 후 다시 시도해주세요.",
  verifiedNotice: "이메일 인증이 완료되었습니다.",
  send: "이메일 인증",
  sending: "발송중...",
  resend: "재발송",
  verified: "인증완료",
  verify: "이메일 확인",
  verifying: "확인중...",
} as const;

const RESEND_COOLDOWN_SECONDS = 60;

const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/**
 * 회원가입 이메일 인증(주소 입력 → 인증번호 발송 → 확인)의 상태와 동작.
 *
 * <p>확인에 성공하면 서버가 토큰을 준다. 가입 요청에 이 토큰을 실어야 하고, 주소를 바꾸면 토큰은 버린다.
 *
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/109}
 */
export function useEmailVerification() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setTimeout(() => setCooldownSeconds((prev) => prev - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldownSeconds]);

  /** 인증 단계를 처음으로 되돌린다(주소 입력은 남긴다). 서버가 "인증이 만료됐다"고 답했을 때도 쓴다. */
  const reset = () => {
    setSent(false);
    setCode("");
    setToken(null);
    setError("");
    setCooldownSeconds(0);
  };

  const changeEmail = (value: string) => {
    setEmail(value);
    reset();
  };

  const send = async () => {
    setError("");
    if (!email) {
      setError(MESSAGES.emailRequired);
      return;
    }
    setSending(true);
    try {
      const res = await post("/api/auth/email/send-otp", { email });
      if (res.ok) {
        setSent(true);
        setCode("");
        setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
        return;
      }
      if (res.status === 429) {
        const retryAfter = Number(res.headers.get("Retry-After"));
        if (Number.isFinite(retryAfter) && retryAfter > 0) setCooldownSeconds(Math.ceil(retryAfter));
      }
      setError((await readErrorMessage(res)) ?? (res.status === 429 ? MESSAGES.cooldown : MESSAGES.sendFailed));
    } catch {
      setError(MESSAGES.sendFailed);
    } finally {
      setSending(false);
    }
  };

  const verify = async () => {
    setError("");
    if (!code) {
      setError(MESSAGES.codeRequired);
      return;
    }
    setVerifying(true);
    try {
      const res = await post("/api/auth/email/verify-otp", { email, code });
      if (!res.ok) {
        setError((await readErrorMessage(res)) ?? MESSAGES.verifyFailed);
        return;
      }
      const body: { emailVerificationToken?: string } = await res.json();
      if (!body.emailVerificationToken) {
        setError(MESSAGES.verifyFailed);
        return;
      }
      setToken(body.emailVerificationToken);
      setCooldownSeconds(0);
    } catch {
      setError(MESSAGES.verifyFailed);
    } finally {
      setVerifying(false);
    }
  };

  return { email, sent, code, token, error, sending, verifying, cooldownSeconds, setCode, changeEmail, send, verify, reset };
}

export type EmailVerification = ReturnType<typeof useEmailVerification>;

function sendButtonLabel({ token, sending, cooldownSeconds, sent }: EmailVerification): string {
  if (token) return MESSAGES.verified;
  if (sending) return MESSAGES.sending;
  if (cooldownSeconds > 0) return `${MESSAGES.resend} (${cooldownSeconds}s)`;
  return sent ? MESSAGES.resend : MESSAGES.send;
}

/**
 * {@link useEmailVerification} 의 입력 칸들. 폼 안에 그대로 넣는다.
 *
 * @param formErrorId 폼의 오류가 이메일 칸을 가리킬 때 그 문구의 id
 */
export function EmailVerificationFields({
  verification,
  formErrorId,
}: Readonly<{ verification: EmailVerification; formErrorId?: string }>) {
  const { email, sent, code, token, error, sending, verifying, cooldownSeconds } = verification;
  const codeStep = sent && !token;
  const emailErrorId = error && !sent ? "email-otp-error" : formErrorId;

  return (
    <>
      <div className="field" style={{ marginBottom: 12 }}>
        <label htmlFor="email">{MESSAGES.emailLabel}</label>
        <div style={{ display: "flex", gap: 8 }}>
          <input
            id="email"
            type="email"
            autoComplete="email"
            className="input"
            placeholder={MESSAGES.emailPlaceholder}
            style={{ flex: 1, minWidth: 0 }}
            value={email}
            onChange={(e) => verification.changeEmail(e.target.value)}
            required
            aria-invalid={emailErrorId ? true : undefined}
            aria-describedby={emailErrorId}
          />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={verification.send}
            disabled={sending || Boolean(token) || cooldownSeconds > 0 || !email}
            style={{ flexShrink: 0, whiteSpace: "nowrap" }}
          >
            {sendButtonLabel(verification)}
          </button>
        </div>
      </div>

      {codeStep && (
        <div className="field" style={{ marginBottom: 12 }}>
          <label htmlFor="email-otp">{MESSAGES.codeLabel}</label>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              id="email-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              className="input"
              placeholder={MESSAGES.codePlaceholder}
              style={{ flex: 1, minWidth: 0 }}
              value={code}
              onChange={(e) => verification.setCode(e.target.value)}
              maxLength={6}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "email-otp-hint email-otp-error" : "email-otp-hint"}
            />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={verification.verify}
              disabled={verifying || !code}
              style={{ flexShrink: 0, whiteSpace: "nowrap" }}
            >
              {verifying ? MESSAGES.verifying : MESSAGES.verify}
            </button>
          </div>
          <p id="email-otp-hint" style={{ color: "var(--color-neutral-700)", fontSize: 12, marginTop: 6 }}>{MESSAGES.codeHint}</p>
        </div>
      )}

      {token && (
        <div role="status" style={{ color: "var(--color-success, #1a7f37)", fontSize: 12.5, marginBottom: 12 }}>
          {MESSAGES.verifiedNotice}
        </div>
      )}
      {error && <div id="email-otp-error" role="alert" style={{ color: "var(--color-danger)", fontSize: 12.5, marginBottom: 12 }}>{error}</div>}
    </>
  );
}
