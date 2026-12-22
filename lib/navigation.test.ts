import { describe, expect, it } from "vitest";
import { safeRedirectUri, withHash } from "./navigation";

describe("withHash", () => {
  it("돌아갈 주소에 해시를 붙인다", () => {
    expect(withHash("https://customer.posselect.com/mypage", "#wishlist")).toBe("https://customer.posselect.com/mypage#wishlist");
    expect(withHash("/mypage", "#wishlist")).toBe("/mypage#wishlist");
  });
  it("해시가 없으면 그대로 둔다", () => {
    expect(withHash("/mypage", "")).toBe("/mypage");
    expect(withHash("/mypage", "#")).toBe("/mypage");
  });
  it("돌아갈 주소에 이미 해시가 있으면 덮어쓰지 않는다", () => {
    expect(withHash("/mypage#orders", "#wishlist")).toBe("/mypage#orders");
  });
});

describe("safeRedirectUri", () => {
  it.each([
    "/",
    "/mypage",
    "/mypage/orders/1?from=mail#items",
    "/login-help?next=https://evil.com",
    "https://posselect.com/",
    "https://customer.posselect.com/mypage?tab=a&q=%ED%95%9C",
    "https://bulk-review.posselect.com/my",
    "https://www.posselect.com/products/1#reviews",
  ])("허용: %s 를 그대로 돌려준다", (uri) => {
    expect(safeRedirectUri(uri)).toBe(uri);
  });

  it.each([
    ["값 없음", null],
    ["빈 값", ""],
    ["외부 사이트", "https://evil.com/"],
    ["프로토콜 상대 주소", "//evil.com"],
    ["프로토콜 상대 주소(허용 도메인)", "//posselect.com"],
    ["앞부분만 같은 도메인", "https://posselect.com.evil.com"],
    ["뒷부분만 같은 도메인", "https://evilposselect.com"],
    ["사용자 정보로 위장", "https://posselect.com@evil.com"],
    ["허용 도메인의 사용자 정보", "https://user:pw@posselect.com/"],
    ["역슬래시 상대 주소", "/\\evil.com"],
    ["역슬래시 두 개", "\\\\evil.com"],
    ["절대 주소 안의 역슬래시", "https://evil.com\\.posselect.com"],
    ["탭이 끼인 상대 주소", "/\t/evil.com"],
    ["줄바꿈이 끼인 상대 주소", "/\n/evil.com"],
    ["공백으로 시작하는 주소", " //evil.com"],
    ["javascript", "javascript:alert(1)"],
    ["대소문자를 섞은 javascript", "JaVaScRiPt:alert(1)"],
    ["공백 뒤 javascript", " javascript:alert(1)"],
    ["허용 도메인을 넣은 javascript", "javascript://posselect.com/%0aalert(1)"],
    ["data", "data:text/html,<script>alert(1)</script>"],
    ["평문 http", "http://customer.posselect.com/mypage"],
    ["슬래시 없는 상대 경로", "mypage"],
  ])("거부: %s 는 /mypage 로 바꾼다", (_name, uri) => {
    expect(safeRedirectUri(uri)).toBe("/mypage");
  });

  it("허용한 주소에 해시를 이어 붙일 수 있다", () => {
    expect(withHash(safeRedirectUri("https://customer.posselect.com/mypage"), "#wishlist")).toBe(
      "https://customer.posselect.com/mypage#wishlist",
    );
  });
});
