/**
 * OAuth 소셜 로그인 콜백 실패 사유(`reason` 쿼리 파라미터)별 사용자 안내 문구 매핑.
 *
 * `auth.api`가 콜백 오류 시 `/auth/error?reason=<code>`로 302 리다이렉트할 때 사용한다.
 * 알 수 없거나 누락된 `reason` 값은 절대 원문 쿼리 문자열을 화면에 그대로 노출하지 않고
 * 안전한 기본 오류 안내(`oauth_error`)로 폴백한다.
 */

export type AuthErrorReason =
  | "access_denied"
  | "invalid_state"
  | "token_exchange_failed"
  | "sync_failed"
  | "oauth_error";

export interface AuthErrorInfo {
  code: AuthErrorReason;
  title: string;
  description: string;
}

const AUTH_ERROR_MAP: Record<AuthErrorReason, AuthErrorInfo> = {
  access_denied: {
    code: "access_denied",
    title: "로그인이 취소되었습니다",
    description:
      "소셜 로그인을 취소했거나 접근 권한이 거부되었습니다. 다시 로그인해 주세요.",
  },
  invalid_state: {
    code: "invalid_state",
    title: "로그인 요청이 만료되었습니다",
    description:
      "보안 검증에 실패했거나 로그인 요청 시간이 지났습니다. 로그인 화면에서 다시 시도해 주세요.",
  },
  token_exchange_failed: {
    code: "token_exchange_failed",
    title: "인증 처리에 실패했습니다",
    description:
      "인증 서버와 통신하는 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.",
  },
  sync_failed: {
    code: "sync_failed",
    title: "계정 정보를 불러오지 못했습니다",
    description:
      "계정 정보 동기화 중 일시적인 오류가 발생했습니다. 잠시 후 다시 로그인해 주세요.",
  },
  oauth_error: {
    code: "oauth_error",
    title: "소셜 로그인 중 오류가 발생했습니다",
    description:
      "일시적인 문제로 로그인을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.",
  },
};

function isAuthErrorReason(value: string): value is AuthErrorReason {
  return Object.prototype.hasOwnProperty.call(AUTH_ERROR_MAP, value);
}

/**
 * 쿼리 파라미터의 `reason` 값을 정해진 안내 문구로 변환한다.
 * 정의되지 않은 값이 들어와도 원문 문자열을 반환하지 않고 `oauth_error`로 폴백한다.
 */
export function resolveAuthError(
  reason: string | string[] | null | undefined,
): AuthErrorInfo {
  const raw = Array.isArray(reason) ? reason[0] : reason;
  const normalized = typeof raw === "string" ? raw.trim() : "";

  if (normalized && isAuthErrorReason(normalized)) {
    return AUTH_ERROR_MAP[normalized];
  }

  return AUTH_ERROR_MAP.oauth_error;
}

/** 네트워크 단절 등으로 fetch 가 거부됐을 때 로그인 화면에 띄우는 안내 문구. */
export const LOGIN_NETWORK_ERROR_MESSAGE =
  "네트워크 연결이 불안정해 로그인하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해주세요.";

/**
 * 이메일·비밀번호 로그인 실패 응답(`status`, 서버 `error` 코드)을 사용자 행동 안내 문구로 바꾼다.
 *
 * 요청 과다(429)나 서버 장애(502/503/504)를 「이메일 또는 비밀번호가 올바르지 않습니다」로 잘못
 * 알리면 사용자가 맞는 비밀번호를 계속 고치며 막히므로, 상황·원인·다음 행동을 구분해 알려 준다.
 *
 * @author antigravity
 * @since 2026-12-27
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/113}
 */
export function resolveLoginErrorMessage(status: number, errorCode?: string | null): string {
  if (status === 429) {
    return "로그인 시도가 너무 많습니다. 잠시 후(약 1분 뒤) 다시 시도해주세요.";
  }
  if (status === 502 || status === 503 || status === 504 || status >= 500) {
    return "일시적으로 로그인 서버에 연결할 수 없습니다. 잠시 후 다시 시도해주세요.";
  }
  if (status === 403) {
    if (errorCode === "EMAIL_NOT_VERIFIED") {
      return "이메일 인증이 완료되지 않았습니다. 가입 시 받은 메일을 확인해주세요.";
    }
    return "로그인할 수 없습니다. 계정 상태를 확인하거나 고객센터로 문의해주세요.";
  }
  return "이메일 또는 비밀번호가 올바르지 않습니다. 다시 확인하거나 비밀번호 찾기를 이용해주세요.";
}
