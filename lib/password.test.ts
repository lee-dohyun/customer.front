import { describe, expect, it } from "vitest";
import {
  evaluatePasswordRules,
  PASSWORD_ERROR_MESSAGES,
  PASSWORD_MIN_LENGTH,
  readPasswordPolicyViolation,
  validatePassword,
} from "@/lib/password";

describe("validatePassword", () => {
  it("운영 정책과 같은 최소 길이(10자)를 쓴다", () => {
    expect(PASSWORD_MIN_LENGTH).toBe(10);
  });

  it("10자 미만이면 길이 오류", () => {
    expect(validatePassword("abcdefghi", "u@example.com")).toBe(PASSWORD_ERROR_MESSAGES.tooShort);
  });

  it("10자 이상이고 이메일과 다르면 통과", () => {
    expect(validatePassword("abcdefghij", "u@example.com")).toBeNull();
  });

  it("이메일과 같으면(대소문자·앞뒤 공백 무시) 오류", () => {
    expect(validatePassword("longname@example.com", "longname@example.com")).toBe(
      PASSWORD_ERROR_MESSAGES.sameAsEmail,
    );
    expect(validatePassword("LongName@Example.com", " longname@example.com ")).toBe(
      PASSWORD_ERROR_MESSAGES.sameAsEmail,
    );
  });

  it("이메일을 아직 모르면 길이만 본다", () => {
    expect(validatePassword("abcdefghij", "")).toBeNull();
  });
});

describe("readPasswordPolicyViolation", () => {
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  it("PASSWORD_POLICY_VIOLATION 이면 서버 문구를 돌려준다", async () => {
    const res = json(400, {
      error: "비밀번호는 10자 이상이어야 합니다.",
      code: "PASSWORD_POLICY_VIOLATION",
      rule: "MIN_LENGTH",
      minLength: 10,
    });
    expect(await readPasswordPolicyViolation(res)).toBe("비밀번호는 10자 이상이어야 합니다.");
  });

  it("다른 400(링크 만료 등, 본문 없음)은 null", async () => {
    expect(await readPasswordPolicyViolation(new Response(null, { status: 400 }))).toBeNull();
    expect(await readPasswordPolicyViolation(json(400, { error: "PHONE_NOT_VERIFIED" }))).toBeNull();
  });

  it("문구가 비어 있으면 화면 기본 문구로 대신한다", async () => {
    const res = json(400, { code: "PASSWORD_POLICY_VIOLATION", rule: "OTHER" });
    expect(await readPasswordPolicyViolation(res)).toBe(PASSWORD_ERROR_MESSAGES.policy);
  });
});

describe("evaluatePasswordRules (customer.front#114)", () => {
  it("빈 비밀번호는 두 규칙 모두 미충족이다", () => {
    expect(evaluatePasswordRules("", "user@example.com")).toEqual([
      { id: "length", label: "10자 이상", met: false },
      { id: "notEmail", label: "이메일과 다른 비밀번호", met: false },
    ]);
  });

  it("10자 미만이고 이메일과 다르면 길이만 미충족이다", () => {
    expect(evaluatePasswordRules("short", "user@example.com")).toEqual([
      { id: "length", label: "10자 이상", met: false },
      { id: "notEmail", label: "이메일과 다른 비밀번호", met: true },
    ]);
  });

  it("이메일과 같으면 notEmail 규칙이 미충족이다", () => {
    expect(evaluatePasswordRules("longname@example.com", "LongName@example.com")).toEqual([
      { id: "length", label: "10자 이상", met: true },
      { id: "notEmail", label: "이메일과 다른 비밀번호", met: false },
    ]);
  });

  it("10자 이상이고 이메일과 다르면 모두 충족이다", () => {
    expect(evaluatePasswordRules("secure-pass-123", "user@example.com")).toEqual([
      { id: "length", label: "10자 이상", met: true },
      { id: "notEmail", label: "이메일과 다른 비밀번호", met: true },
    ]);
  });
});
