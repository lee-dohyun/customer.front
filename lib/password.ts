/**
 * 고객 비밀번호 규칙(gateway#327).
 *
 * <p>규칙의 원본은 Keycloak customer 렐름의 비밀번호 정책이다 — `~/msa/keycloak/apply-password-policy.sh`
 * 의 `length(10) and notUsername`(아이디 = 이메일). 정책을 바꾸면 이 값도 같이 바꿀 것. 여기 검사는
 * 사용자에게 먼저 알려 주기 위한 사본일 뿐이고, 최종 판정은 서버(Keycloak → auth.api 400
 * `PASSWORD_POLICY_VIOLATION`)가 한다.
 */
export const PASSWORD_MIN_LENGTH = 10;

export const PASSWORD_RULE_HINT = `${PASSWORD_MIN_LENGTH}자 이상, 이메일과 다른 비밀번호`;

export const PASSWORD_ERROR_MESSAGES = {
  tooShort: `비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상이어야 합니다.`,
  sameAsEmail: "아이디(이메일)와 같은 비밀번호는 사용할 수 없습니다.",
  policy: "비밀번호가 보안 기준을 충족하지 않습니다. 다른 비밀번호를 입력하세요.",
} as const;

export type PasswordRuleStatus = {
  id: "length" | "notEmail";
  label: string;
  met: boolean;
};

/**
 * 회원가입 비밀번호 입력 중 각 규칙 충족 여부를 실시간으로 계산한다.
 *
 * 규칙이 입력칸 placeholder 에만 있으면 입력을 시작하자마자 사라지므로, 상시 노출할 체크리스트에 쓴다.
 *
 * @author antigravity
 * @since 2026-12-27
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/114}
 */
export function evaluatePasswordRules(password: string, email: string): PasswordRuleStatus[] {
  const normalizedEmail = email.trim().toLowerCase();
  const notSameAsEmail =
    password.length > 0 &&
    (!normalizedEmail || password.trim().toLowerCase() !== normalizedEmail);
  return [
    {
      id: "length",
      label: `${PASSWORD_MIN_LENGTH}자 이상`,
      met: password.length >= PASSWORD_MIN_LENGTH,
    },
    {
      id: "notEmail",
      label: "이메일과 다른 비밀번호",
      met: notSameAsEmail,
    },
  ];
}

/** 규칙 위반이면 보여 줄 문구, 통과면 null. `email` 은 그 계정의 (바뀔) 이메일. */
export function validatePassword(password: string, email: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return PASSWORD_ERROR_MESSAGES.tooShort;
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (normalizedEmail && password.trim().toLowerCase() === normalizedEmail) {
    return PASSWORD_ERROR_MESSAGES.sameAsEmail;
  }
  return null;
}

/**
 * auth.api 응답이 비밀번호 정책 위반(400, `code: "PASSWORD_POLICY_VIOLATION"`)이면 서버가 요청 로케일로
 * 번역한 문구를, 아니면 null 을 돌려준다. 응답 본문을 읽으므로 호출 뒤 같은 Response 를 다시 읽지 말 것.
 */
export async function readPasswordPolicyViolation(res: Response): Promise<string | null> {
  const body: unknown = await res.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return null;
  }
  const values = body as Record<string, unknown>;
  if (values.code !== "PASSWORD_POLICY_VIOLATION") {
    return null;
  }
  return typeof values.error === "string" && values.error ? values.error : PASSWORD_ERROR_MESSAGES.policy;
}
