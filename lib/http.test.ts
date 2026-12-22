import { describe, expect, it } from "vitest";
import { readErrorMessage } from "./http";

const respond = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe("readErrorMessage", () => {
  it("auth.api 의 서비스 예외 문구를 그대로 돌려준다", async () => {
    expect(await readErrorMessage(respond(503, { error: "현재 휴대폰 인증을 이용할 수 없습니다." }))).toBe(
      "현재 휴대폰 인증을 이용할 수 없습니다.",
    );
  });

  it("검증 실패 응답은 첫 필드 문구를 돌려준다", async () => {
    expect(await readErrorMessage(respond(400, { phoneNumber: "번호를 확인하세요." }))).toBe("번호를 확인하세요.");
  });

  it.each([
    [503, { status: 503, error: "Service Unavailable", message: "일시적인 장애가 발생했습니다. (Service Unavailable)" }],
    [500, { timestamp: "2026-12-22T07:23:52Z", status: 500, error: "Internal Server Error", path: "/api/auth" }],
  ])("게이트웨이·Spring 기본 오류 응답(%i)의 영어 문구는 노출하지 않는다", async (status, body) => {
    expect(await readErrorMessage(respond(status, body))).toBeNull();
  });
});
