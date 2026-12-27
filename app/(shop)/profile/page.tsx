"use client";

import { useEffect, useRef, useState } from "react";
import { BlueprintCorners } from "@posselect/ui";
import { PasswordInput } from "@/app/components/PasswordInput";
import { readErrorMessage } from "@/lib/http";
import { PASSWORD_RULE_HINT, readPasswordPolicyViolation, validatePassword } from "@/lib/password";

type Me = { email: string; name: string };

const SESSION_EXPIRED = "로그인이 만료되었습니다. 다시 로그인한 뒤 저장해주세요.";
const NETWORK_ERROR = "서버에 연결하지 못했습니다. 잠시 후 다시 시도해주세요.";

/** 바꾸는 항목만 보낸다. auth.api 는 빠진 필드를 그대로 둔다. */
function putMe(body: Partial<Me> & { password?: string }): Promise<Response> {
  return fetch("/api/auth/me", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
}

/** 저장 결과를 그 양식의 버튼 바로 위에 보여 준다. */
function FormStatus({ error, message }: { error: string; message: string }) {
  return (
    <>
      {error && (
        <p role="alert" style={{ color: "var(--color-danger)", margin: "0 0 16px" }}>
          {error}
        </p>
      )}
      {message && (
        <p role="status" style={{ color: "var(--color-success)", margin: "0 0 16px" }}>
          {message}
        </p>
      )}
    </>
  );
}

function BasicInfoForm({ me, onSaved }: { me: Me; onSaved: (updated: Me, emailChanged: boolean) => void }) {
  const [name, setName] = useState(me.name ?? "");
  const [email, setEmail] = useState(me.email);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError("");
    setMessage("");
    if (!email || !name) {
      setError("이메일과 이름은 비워둘 수 없습니다.");
      return;
    }
    const body: Partial<Me> = {};
    if (email !== me.email) body.email = email;
    if (name !== me.name) body.name = name;
    if (Object.keys(body).length === 0) {
      setMessage("변경된 내용이 없습니다.");
      return;
    }
    setSaving(true);
    try {
      const res = await putMe(body);
      if (res.ok) {
        const updated: Me = await res.json();
        setMessage("기본 정보를 저장했습니다.");
        onSaved(updated, Boolean(body.email));
      } else if (res.status === 401) {
        setError(SESSION_EXPIRED);
      } else {
        setError((await readErrorMessage(res)) ?? "기본 정보를 저장하지 못했습니다. 잠시 후 다시 시도해주세요.");
      }
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} aria-labelledby="basic-info-heading">
      <h2 id="basic-info-heading" className="heading-md" style={{ marginTop: 0, marginBottom: 16 }}>기본 정보</h2>
      <div className="field" style={{ marginBottom: 16 }}>
        <label htmlFor="name">이름</label>
        <input
          id="name"
          type="text"
          autoComplete="name"
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </div>
      <div className="field" style={{ marginBottom: 16 }}>
        <label htmlFor="email">이메일</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          className="input"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-describedby="email-help"
          required
        />
        <p id="email-help" style={{ fontSize: 13, margin: "4px 0 0" }}>
          이메일을 바꾸면 다시 로그인해야 합니다.
        </p>
      </div>
      <FormStatus error={error} message={message} />
      <button type="submit" className="btn btn-primary btn-block blueprint" style={{ minHeight: 48 }} disabled={saving}>
        <BlueprintCorners />
        {saving ? "저장 중..." : "기본 정보 저장"}
      </button>
    </form>
  );
}

type PasswordField = "password" | "passwordConfirm";

function PasswordForm({ email }: { email: string }) {
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [fieldError, setFieldError] = useState<{ field: PasswordField; text: string } | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const failField = (field: PasswordField, text: string) => {
    setFieldError({ field, text });
    formRef.current?.querySelector<HTMLInputElement>(`#${field}`)?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFieldError(null);
    setError("");
    setMessage("");
    const passwordError = validatePassword(password, email);
    if (passwordError) {
      failField("password", passwordError);
      return;
    }
    if (password !== passwordConfirm) {
      failField("passwordConfirm", "비밀번호가 일치하지 않습니다.");
      return;
    }
    setSaving(true);
    try {
      const res = await putMe({ password });
      if (res.ok) {
        setPassword("");
        setPasswordConfirm("");
        setMessage("비밀번호를 변경했습니다.");
      } else if (res.status === 401) {
        setError(SESSION_EXPIRED);
      } else {
        const policyMessage = await readPasswordPolicyViolation(res);
        if (policyMessage) failField("password", policyMessage);
        else setError("비밀번호를 변경하지 못했습니다. 잠시 후 다시 시도해주세요.");
      }
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setSaving(false);
    }
  };

  const errorText = (field: PasswordField) =>
    fieldError?.field === field && (
      <p id={`${field}-error`} role="alert" style={{ color: "var(--color-danger)", fontSize: 13, margin: "4px 0 0" }}>
        {fieldError.text}
      </p>
    );
  const invalid = (field: PasswordField) => fieldError?.field === field;

  return (
    <form ref={formRef} onSubmit={handleSubmit} aria-labelledby="password-heading">
      <h2 id="password-heading" className="heading-md" style={{ marginTop: 0, marginBottom: 16 }}>비밀번호 변경</h2>
      {/* 비밀번호 관리자가 어느 계정의 새 비밀번호인지 알 수 있게 한다. */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <div className="field" style={{ marginBottom: 16 }}>
        <PasswordInput
          id="password"
          label="새 비밀번호"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={invalid("password") || undefined}
          aria-describedby={invalid("password") ? "password-rule password-error" : "password-rule"}
          required
        />
        <p id="password-rule" style={{ fontSize: 13, margin: "4px 0 0" }}>
          {PASSWORD_RULE_HINT}
        </p>
        {errorText("password")}
      </div>
      <div className="field" style={{ marginBottom: 16 }}>
        <PasswordInput
          id="passwordConfirm"
          label="새 비밀번호 확인"
          autoComplete="new-password"
          value={passwordConfirm}
          onChange={(e) => setPasswordConfirm(e.target.value)}
          aria-invalid={invalid("passwordConfirm") || undefined}
          aria-describedby={invalid("passwordConfirm") ? "passwordConfirm-error" : undefined}
          required
        />
        {errorText("passwordConfirm")}
      </div>
      <FormStatus error={error} message={message} />
      <button type="submit" className="btn btn-primary btn-block blueprint" style={{ minHeight: 48 }} disabled={saving}>
        <BlueprintCorners />
        {saving ? "변경 중..." : "비밀번호 변경"}
      </button>
    </form>
  );
}

/**
 * 나의 정보 화면(`/profile`).
 *
 * 이름만 고치려다 비밀번호까지 바뀌는 일이 없도록 기본 정보와 비밀번호를 따로 저장한다.
 *
 * @author leedohyun
 * @since 2026-12-26
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/119}
 */
export default function ProfilePage() {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState("");
  const [emailChanged, setEmailChanged] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => {
        if (!res.ok) throw new Error("unauthorized");
        return res.json();
      })
      .then((data: Me) => setMe(data))
      .catch(() => setError("로그인이 필요합니다."));
  }, []);

  if (emailChanged) {
    return (
      <div style={{ maxWidth: 400, margin: "80px auto", padding: 32 }}>
        <div className="card blueprint elev-sm" style={{ textAlign: "center" }}>
          <BlueprintCorners />
          <h1 className="heading-lg" style={{ marginBottom: 8 }}>이메일이 변경되었습니다</h1>
          <p className="text-muted" style={{ marginBottom: 16 }}>
            변경 사항을 반영하려면 다시 로그인해주세요.
          </p>
          <a href="/login" className="btn btn-ghost">
            다시 로그인하기
          </a>
        </div>
      </div>
    );
  }

  return (
    // 불러오는 동안 높이를 잡아 둬 양식이 그려질 때 푸터가 화면 안에서 밀리지 않게 한다.
    <div style={{ maxWidth: 464, margin: "80px auto", padding: 32, minHeight: me || error ? undefined : "100vh" }}>
      <h1 className="heading-lg" style={{ textAlign: "center", marginBottom: 16 }}>나의 정보</h1>
      {error && (
        <div style={{ textAlign: "center" }}>
          <p role="alert" style={{ color: "var(--color-danger)" }}>{error}</p>
          <a href="/login" className="btn btn-ghost">
            로그인하러 가기
          </a>
        </div>
      )}
      {me && (
        <>
          <section className="card blueprint elev-sm" style={{ marginBottom: 16 }}>
            <BlueprintCorners />
            <BasicInfoForm
              me={me}
              onSaved={(updated, changed) => {
                setMe(updated);
                setEmailChanged(changed);
              }}
            />
          </section>
          <section className="card blueprint elev-sm" style={{ marginBottom: 16 }}>
            <BlueprintCorners />
            <PasswordForm email={me.email} />
          </section>
          <section className="card blueprint elev-sm" style={{ textAlign: "center" }}>
            <BlueprintCorners />
            <p className="text-muted" style={{ margin: "0 0 8px", fontSize: 13 }}>
              더 이상 PosSelect 를 이용하지 않으시나요?
            </p>
            <a
              href="/mypage/withdraw"
              className="btn btn-ghost"
              style={{ color: "var(--color-danger)", minHeight: 44 }}
            >
              회원 탈퇴
            </a>
          </section>
        </>
      )}
    </div>
  );
}
