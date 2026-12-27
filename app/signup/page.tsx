"use client";

import { useRef, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Logo } from "@posselect/ui";
import { readErrorMessage } from "@/lib/http";
import { replaceLocation, safeRedirectUri } from "@/lib/navigation";
import { evaluatePasswordRules, validatePassword } from "@/lib/password";
import { AgreementChecks, AgreementDialog, useAgreements } from "../components/Agreements";
import { EmailVerificationFields, useEmailVerification } from "../components/EmailVerification";
import { PhoneVerificationFields, usePhoneVerification } from "../components/PhoneVerification";

/**
 * 이 화면의 사용자 노출 문구를 한곳에 모아둔다. #103(next-intl 로케일 라우팅)이 붙으면 이
 * 객체가 그대로 ko 메시지 카탈로그가 되고 호출부만 `t("...")`로 바뀌므로, 그때 JSX를 다시
 * 훑을 필요가 없다. 서버가 내려주는 문구(검증 실패 등)는 이미 요청 로케일에 맞춰져 있으니
 * 여기 것으로 덮어쓰지 말고 그대로 보여줄 것 — 여기 있는 건 어디까지나 폴백이다.
 *
 * <p>이메일 인증·휴대폰 번호·약관 동의 블록의 문구는 그 컴포넌트(app/components)가 갖고 있다.
 */
const MESSAGES = {
  passwordLabel: "비밀번호",
  passwordConfirmLabel: "비밀번호 확인",
  nameLabel: "이름",
  namePlaceholder: "홍길동",

  emailRequired: "이메일을 입력하세요.",
  nameRequired: "이름을 입력하세요.",
  passwordMismatch: "비밀번호가 일치하지 않습니다.",
  emailNotVerified: "이메일 인증을 완료해주세요.",
  emailVerificationExpired: "이메일 인증이 만료되었습니다. 다시 인증해주세요.",
  phoneNotVerified: "휴대폰 본인 인증을 완료해주세요.",
  phoneVerificationExpired: "휴대폰 인증이 만료되었습니다. 다시 인증해주세요.",
  agreementsRequired: "필수 약관에 동의해주세요.",
  emailTaken: "이미 가입된 이메일입니다.",
  signupFailed: "회원가입 중 오류가 발생했습니다.",
  autoLoginFailedNotice:
    "회원가입은 완료되었지만 자동 로그인에 실패했습니다. 아래 버튼으로 로그인해주세요.",

  submit: "가입하기",
  submitting: "가입 처리 중...",
  doneTitle: "회원가입이 완료되었습니다",
  doneBody: (email: string) => `${email}로 로그인할 수 있습니다.`,
  goToLogin: "로그인하러 가기",
  haveAccount: "이미 계정이 있으신가요?",
  login: "로그인",
} as const;

type SignupField =
  | "email"
  | "password"
  | "passwordConfirm"
  | "name"
  | "phone"
  | "agreements";

type FieldErrors = Partial<Record<SignupField, string>>;

const FIELD_ORDER: ReadonlyArray<{ field: SignupField; elementId: string }> = [
  { field: "email", elementId: "email" },
  { field: "password", elementId: "password" },
  { field: "passwordConfirm", elementId: "passwordConfirm" },
  { field: "name", elementId: "name" },
  { field: "phone", elementId: "phone" },
  { field: "agreements", elementId: "agree-terms" },
];

const DEFAULT_AFTER_SIGNUP = "https://www.posselect.com";

/**
 * 회원가입 폼 컴포넌트
 *
 * 버튼을 항상 활성 상태로 두어 누를 때마다 누락·오류 항목을 해당 칸 옆에 안내하고 첫 오류 칸으로
 * 초점을 옮긴다. 비밀번호 규칙은 상시 노출하며 입력 즉시 충족 여부를 표시하고, 가입 성공 직후
 * 자동 로그인을 시도한다.
 *
 * @author antigravity
 * @since 2026-12-27
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/114}
 *
 * @returns {JSX.Element} 회원가입 폼 렌더링
 */
function SignupForm() {
  const emailVerification = useEmailVerification();
  const { email, token: emailVerificationToken } = emailVerification;
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [name, setName] = useState("");
  const phoneVerification = usePhoneVerification();
  const agreements = useAgreements();
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [autoLoginFailed, setAutoLoginFailed] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const searchParams = useSearchParams();
  const rawRedirectUri = searchParams.get("redirect_uri");
  const safeTarget = rawRedirectUri ? safeRedirectUri(rawRedirectUri) : DEFAULT_AFTER_SIGNUP;

  const focusField = (field: SignupField) => {
    const target = FIELD_ORDER.find((entry) => entry.field === field);
    if (!target) return;
    formRef.current?.querySelector<HTMLElement>(`#${target.elementId}`)?.focus();
  };

  const setSingleFieldError = (field: SignupField, message: string) => {
    setFormError("");
    setFieldErrors({ [field]: message });
    focusField(field);
  };

  const clearFieldError = (field: SignupField) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const errorPropsFor = (field: SignupField, extraDescribedBy?: string) => {
    const hasError = Boolean(fieldErrors[field]);
    const errorId = `${field}-error`;
    const describedBy = [extraDescribedBy, hasError ? errorId : undefined]
      .filter(Boolean)
      .join(" ");
    return {
      "aria-invalid": hasError || undefined,
      "aria-describedby": describedBy || undefined,
    };
  };

  const passwordRules = evaluatePasswordRules(password, email);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError("");

    const errors: FieldErrors = {};
    if (!email.trim()) {
      errors.email = MESSAGES.emailRequired;
    } else if (!emailVerificationToken) {
      errors.email = MESSAGES.emailNotVerified;
    }

    const passwordError = validatePassword(password, email);
    if (passwordError) {
      errors.password = passwordError;
    }
    if (!passwordConfirm || password !== passwordConfirm) {
      errors.passwordConfirm = MESSAGES.passwordMismatch;
    }
    if (!name.trim()) {
      errors.name = MESSAGES.nameRequired;
    }

    const normalized = phoneVerification.normalize();
    if (normalized.error) {
      errors.phone = normalized.error;
    } else if (!phoneVerification.satisfied) {
      errors.phone = MESSAGES.phoneNotVerified;
    }

    if (!agreements.requiredAgreed) {
      errors.agreements = MESSAGES.agreementsRequired;
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const firstInvalid = FIELD_ORDER.find(({ field }) => errors[field]);
      if (firstInvalid) {
        focusField(firstInvalid.field);
      }
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
          name: name.trim(),
          phoneNumber: normalized.value,
          emailVerificationToken,
          marketingOptIn: agreements.agreeMarketing,
        }),
      });
      if (res.status === 201) {
        // 가입 직후 자동 로그인 시도. 실패하면 가짜 로그인 처리 없이 안내와 로그인 링크를 보여 준다.
        try {
          const loginRes = await fetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ email: email.trim(), password, rememberMe: false }),
          });
          if (loginRes.ok) {
            replaceLocation(safeTarget);
            return;
          }
          setAutoLoginFailed(true);
        } catch {
          setAutoLoginFailed(true);
        }
        setDone(true);
        return;
      }
      if (res.status === 409) {
        const message = await readErrorMessage(res);
        // 문구가 있으면 휴대폰 번호 중복이고, 본문 없는 409 는 이미 가입된 이메일이다.
        if (message) {
          setSingleFieldError("phone", message);
        } else {
          setSingleFieldError("email", MESSAGES.emailTaken);
        }
        return;
      }
      if (res.status === 400) {
        const message = await readErrorMessage(res);
        // 이메일·휴대폰 미인증만 기계 코드로 내려온다(그 외 400은 서버가 번역한 검증 실패 문구).
        // 인증 만료일 때만 인증 단계를 되돌리고, 다른 입력 오류로 인증을 날리진 않는다.
        if (message === "EMAIL_NOT_VERIFIED") {
          emailVerification.reset();
          setSingleFieldError("email", MESSAGES.emailVerificationExpired);
          return;
        }
        if (message === "PHONE_NOT_VERIFIED") {
          phoneVerification.expire();
          setSingleFieldError(
            "phone",
            phoneVerification.otpRequired ? MESSAGES.phoneVerificationExpired : MESSAGES.phoneNotVerified,
          );
          return;
        }
        setFormError(message ?? MESSAGES.signupFailed);
        return;
      }
      setFormError(MESSAGES.signupFailed);
    } catch {
      setFormError(MESSAGES.signupFailed);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (done) {
    const loginUrl = `/login?redirect_uri=${encodeURIComponent(safeTarget)}`;
    return (
      <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--color-bg)" }}>
        <div style={{ maxWidth: 420, width: "100%", padding: "36px 32px", border: "1px solid var(--color-divider)", textAlign: "center" }}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 24 }}>
            <Logo size={24} />
          </div>
          <h1 className="heading-lg" style={{ marginBottom: 8 }}>{MESSAGES.doneTitle}</h1>
          <p style={{ color: "var(--color-neutral-700)", fontSize: 14, marginBottom: autoLoginFailed ? 12 : 24 }}>
            {MESSAGES.doneBody(email)}
          </p>
          {autoLoginFailed && (
            <p role="alert" style={{ color: "var(--color-danger)", fontSize: 13, marginBottom: 20 }}>
              {MESSAGES.autoLoginFailedNotice}
            </p>
          )}
          <a href={loginUrl} className="btn btn-secondary btn-block" style={{ minHeight: 48 }}>
            {MESSAGES.goToLogin}
          </a>
        </div>
      </main>
    );
  }

  return (
    <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--color-bg)", padding: "40px 0" }}>
      <div style={{ maxWidth: 420, width: "100%", padding: "36px 32px", border: "1px solid var(--color-divider)" }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 24 }}>
          <Logo size={24} />
        </div>
        <h1 className="sr-only">회원가입</h1>

        <form ref={formRef} onSubmit={handleSubmit} noValidate>
          <EmailVerificationFields
            verification={emailVerification}
            formErrorId={fieldErrors.email ? "email-error" : undefined}
          />
          {fieldErrors.email && (
            <p id="email-error" role="alert" style={{ color: "var(--color-danger)", fontSize: 12.5, margin: "-6px 0 12px" }}>
              {fieldErrors.email}
            </p>
          )}

          <div className="field" style={{ marginBottom: 12 }}>
            <label htmlFor="password">{MESSAGES.passwordLabel}</label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              className="input"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldError("password");
              }}
              required
              {...errorPropsFor("password", "password-rules")}
            />
            <ul
              id="password-rules"
              aria-label="비밀번호 규칙"
              style={{ listStyle: "none", padding: 0, margin: "6px 0 0", display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5 }}
            >
              {passwordRules.map((rule) => (
                <li
                  key={rule.id}
                  style={{ color: rule.met ? "var(--color-success, #1a7f37)" : "var(--color-neutral-700)" }}
                >
                  <span aria-hidden="true">{rule.met ? "✓" : "○"} </span>
                  {rule.label}
                  <span className="sr-only">{rule.met ? " (충족)" : " (미충족)"}</span>
                </li>
              ))}
            </ul>
            {fieldErrors.password && (
              <p id="password-error" role="alert" style={{ color: "var(--color-danger)", fontSize: 12.5, margin: "4px 0 0" }}>
                {fieldErrors.password}
              </p>
            )}
          </div>

          <div className="field" style={{ marginBottom: 12 }}>
            <label htmlFor="passwordConfirm">{MESSAGES.passwordConfirmLabel}</label>
            <input
              id="passwordConfirm"
              type="password"
              autoComplete="new-password"
              className="input"
              value={passwordConfirm}
              onChange={(e) => {
                setPasswordConfirm(e.target.value);
                clearFieldError("passwordConfirm");
              }}
              required
              {...errorPropsFor("passwordConfirm")}
            />
            {fieldErrors.passwordConfirm && (
              <p id="passwordConfirm-error" role="alert" style={{ color: "var(--color-danger)", fontSize: 12.5, margin: "4px 0 0" }}>
                {fieldErrors.passwordConfirm}
              </p>
            )}
          </div>

          <div className="field" style={{ marginBottom: 12 }}>
            <label htmlFor="name">{MESSAGES.nameLabel}</label>
            <input
              id="name"
              type="text"
              autoComplete="name"
              className="input"
              placeholder={MESSAGES.namePlaceholder}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clearFieldError("name");
              }}
              required
              {...errorPropsFor("name")}
            />
            {fieldErrors.name && (
              <p id="name-error" role="alert" style={{ color: "var(--color-danger)", fontSize: 12.5, margin: "4px 0 0" }}>
                {fieldErrors.name}
              </p>
            )}
          </div>

          <PhoneVerificationFields verification={phoneVerification} />
          {fieldErrors.phone && (
            <p id="phone-error" role="alert" style={{ color: "var(--color-danger)", fontSize: 12.5, margin: "-6px 0 12px" }}>
              {fieldErrors.phone}
            </p>
          )}

          <div style={{ marginBottom: 8 }} />

          <AgreementChecks agreements={agreements} />
          {fieldErrors.agreements && (
            <p id="agreements-error" role="alert" style={{ color: "var(--color-danger)", fontSize: 12.5, margin: "-12px 0 16px" }}>
              {fieldErrors.agreements}
            </p>
          )}

          {formError && (
            <div id="signup-error" role="alert" style={{ color: "var(--color-danger)", fontSize: 13, marginBottom: 16 }}>
              {formError}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={isSubmitting}
            aria-busy={isSubmitting || undefined}
            style={{ minHeight: 48 }}
          >
            {isSubmitting ? MESSAGES.submitting : MESSAGES.submit}
          </button>
        </form>

        <div style={{ textAlign: "center", marginTop: 16, fontSize: "12.5px", color: "var(--color-neutral-700)" }}>
          {MESSAGES.haveAccount}{" "}
          <a href="/login" style={{ color: "var(--color-text)", fontWeight: 600 }}>
            {MESSAGES.login}
          </a>
        </div>
      </div>

      <AgreementDialog agreements={agreements} />
    </main>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupForm />
    </Suspense>
  );
}
