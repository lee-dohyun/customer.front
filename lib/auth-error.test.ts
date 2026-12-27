import { describe, it, expect } from "vitest";
import {
  LOGIN_NETWORK_ERROR_MESSAGE,
  resolveAuthError,
  resolveLoginErrorMessage,
  type AuthErrorReason,
} from "./auth-error";

describe("resolveAuthError", () => {
  const cases: Array<{ reason: AuthErrorReason; expectedTitle: string }> = [
    { reason: "access_denied", expectedTitle: "로그인이 취소되었습니다" },
    { reason: "invalid_state", expectedTitle: "로그인 요청이 만료되었습니다" },
    { reason: "token_exchange_failed", expectedTitle: "인증 처리에 실패했습니다" },
    { reason: "sync_failed", expectedTitle: "계정 정보를 불러오지 못했습니다" },
    { reason: "oauth_error", expectedTitle: "소셜 로그인 중 오류가 발생했습니다" },
  ];

  it.each(cases)(
    "알려진 reason($reason)에 대해 전용 한글 안내 문구를 반환한다",
    ({ reason, expectedTitle }) => {
      const info = resolveAuthError(reason);
      expect(info.code).toBe(reason);
      expect(info.title).toBe(expectedTitle);
      expect(info.description.length).toBeGreaterThan(0);
    },
  );

  it("누락되거나 빈 reason은 안전한 기본 오류(oauth_error)로 폴백한다", () => {
    for (const input of [undefined, null, "", "   "]) {
      const info = resolveAuthError(input);
      expect(info.code).toBe("oauth_error");
      expect(info.title).toBe("소셜 로그인 중 오류가 발생했습니다");
    }
  });

  it("알 수 없는 reason이나 XSS 페이로드가 들어와도 원문을 노출하지 않고 기본 오류로 폴백한다", () => {
    const raw = "<script>alert(1)</script>";
    const info = resolveAuthError(raw);
    expect(info.code).toBe("oauth_error");
    expect(info.title).not.toContain(raw);
    expect(info.description).not.toContain(raw);
  });

  it("프로토타입 체인 키(toString, constructor 등)는 안전하게 폴백한다", () => {
    expect(resolveAuthError("toString").code).toBe("oauth_error");
    expect(resolveAuthError("constructor").code).toBe("oauth_error");
  });

  it("배열 형태 쿼리 파라미터에서는 첫 번째 값을 해석한다", () => {
    const info = resolveAuthError(["invalid_state", "access_denied"]);
    expect(info.code).toBe("invalid_state");
  });
});

describe("resolveLoginErrorMessage (customer.front#113)", () => {
  it("429 는 요청 과다 안내를 반환한다", () => {
    expect(resolveLoginErrorMessage(429)).toContain("너무 많습니다");
  });

  it("502/503/504 는 일시적인 서버 연결 오류 안내를 반환한다", () => {
    for (const status of [502, 503, 504]) {
      expect(resolveLoginErrorMessage(status)).toContain("로그인 서버에 연결할 수 없습니다");
    }
  });

  it("403 은 이메일 미인증 코드와 일반 거부를 구분한다", () => {
    expect(resolveLoginErrorMessage(403, "EMAIL_NOT_VERIFIED")).toContain("이메일 인증");
    expect(resolveLoginErrorMessage(403, "OTHER")).toContain("로그인할 수 없습니다");
  });

  it("401 은 자격증명 확인 안내를 반환한다", () => {
    expect(resolveLoginErrorMessage(401)).toContain("이메일 또는 비밀번호가 올바르지 않습니다");
  });

  it("네트워크 오류 상수가 비어 있지 않다", () => {
    expect(LOGIN_NETWORK_ERROR_MESSAGE).toContain("네트워크");
  });
});
