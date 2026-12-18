"use client";

import { useEffect, useState } from "react";
import { BlueprintCorners } from "@posselect/ui";
import { PASSWORD_RULE_HINT, readPasswordPolicyViolation, validatePassword } from "@/lib/password";

type Me = { email: string; name: string };

export default function ProfilePage() {
  const [me, setMe] = useState<Me | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [emailChanged, setEmailChanged] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => {
        if (!res.ok) throw new Error("unauthorized");
        return res.json();
      })
      .then((data: Me) => {
        setMe(data);
        setEmail(data.email);
        setName(data.name ?? "");
      })
      .catch(() => setError("로그인이 필요합니다."));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!email || !name) {
      setError("이메일과 이름은 비워둘 수 없습니다.");
      return;
    }
    const body: { email?: string; name?: string; password?: string } = {};
    if (me && email !== me.email) body.email = email;
    if (me && name !== me.name) body.name = name;
    if (password) {
      // auth.api 는 비밀번호를 이메일보다 먼저 바꾸므로 서버는 지금 아이디(me.email)와 비교한다.
      // 이메일도 바꾸는 중이면 새 이메일과도 같지 않게 막는다.
      const passwordError =
        validatePassword(password, me?.email ?? "") ?? validatePassword(password, email);
      if (passwordError) {
        setError(passwordError);
        return;
      }
      body.password = password;
    }

    if (Object.keys(body).length === 0) {
      setMessage("변경된 내용이 없습니다.");
      return;
    }

    try {
      const res = await fetch("/api/auth/me", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const updated: Me = await res.json();
        setMe(updated);
        setPassword("");
        if (body.email) {
          setEmailChanged(true);
        } else {
          setMessage("정보가 수정되었습니다.");
        }
      } else {
        const policyMessage = await readPasswordPolicyViolation(res);
        setError(policyMessage ?? "정보 수정에 실패했습니다.");
      }
    } catch {
      setError("정보 수정 중 오류가 발생했습니다.");
    }
  };

  if (error && !me) {
    return (
      <div style={{ maxWidth: 400, margin: "80px auto", padding: 32, textAlign: "center" }}>
        <p style={{ color: "var(--color-danger)" }}>{error}</p>
        <a href="/login" className="btn btn-ghost">
          로그인하러 가기
        </a>
      </div>
    );
  }

  if (emailChanged) {
    return (
      <div style={{ maxWidth: 400, margin: "80px auto", padding: 32 }}>
        <div className="card blueprint elev-sm" style={{ textAlign: "center" }}>
          <BlueprintCorners />
          <h2 style={{ marginBottom: 8 }}>이메일이 변경되었습니다</h2>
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

  if (!me) {
    return null;
  }

  return (
    <div style={{ maxWidth: 400, margin: "80px auto", padding: 32 }}>
      <div className="card blueprint elev-sm">
        <BlueprintCorners />
        <h2 style={{ textAlign: "center", marginBottom: 8 }}>나의 정보</h2>
        <form onSubmit={handleSubmit}>
          <div className="field" style={{ marginBottom: 16 }}>
            <label htmlFor="name">이름</label>
            <input
              id="name"
              type="text"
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
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="field" style={{ marginBottom: 16 }}>
            <label htmlFor="password">새 비밀번호 (변경 시에만 입력)</label>
            <input
              id="password"
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={`변경하지 않으려면 비워두세요 (${PASSWORD_RULE_HINT})`}
            />
          </div>
          {error && (
            <div style={{ color: "var(--color-danger)", marginBottom: 16 }}>{error}</div>
          )}
          {message && (
            <div style={{ color: "var(--color-success)", marginBottom: 16 }}>{message}</div>
          )}
          <button type="submit" className="btn btn-primary btn-block blueprint">
            <BlueprintCorners />
            저장
          </button>
        </form>
      </div>
    </div>
  );
}
