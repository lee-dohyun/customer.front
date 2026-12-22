/**
 * 현재 화면을 다른 주소로 바꾼다(뒤로 가기로 되돌아오지 않는다).
 *
 * <p>"조건이 안 맞아서 다른 화면으로 보내는" 이동에 쓴다 — `location.href` 로 보내면 이력이 남아
 * 뒤로 가기를 눌렀을 때 같은 조건 검사에 걸려 다시 튕기는 고리가 생긴다.
 *
 * <p>함수로 감싼 이유는 테스트다. jsdom 의 `window.location` 은 재정의할 수 없어서 "어디로 보냈는가"를
 * 검증하려면 가로챌 수 있는 모듈 경계가 필요하다.
 */
export function replaceLocation(url: string): void {
  window.location.replace(url);
}

/**
 * 로그인 뒤 돌아갈 주소에, 로그인 화면이 물려받은 해시(`#wishlist` 등)를 다시 붙인다.
 *
 * <p>해시는 서버로 전송되지 않는다. 그래서 게이트웨이가 만든 `redirect_uri` 에는 해시가 빠져 있고,
 * 브라우저만 리다이렉트를 건너 해시를 들고 온다(`/login?redirect_uri=...%2Fmypage#wishlist`).
 * 안 붙이면 비로그인으로 「찜」 아이콘을 누른 사람은 로그인 후 마이페이지 맨 위에 떨어진다(product.api#10).
 */
export function withHash(url: string, hash: string): string {
  if (hash.length <= 1 || url.includes("#")) return url;
  return url + hash;
}

const DEFAULT_AFTER_LOGIN = "/mypage";
const TRUSTED_DOMAIN = "posselect.com";

/**
 * 로그인 뒤 이동할 주소(`redirect_uri`)를 검사한다. 허용하지 않는 값이면 마이페이지 주소를 돌려준다.
 *
 * <p>이 값은 링크를 만든 사람이 마음대로 정할 수 있다. 검사 없이 이동하면 로그인 직후 외부 사이트로
 * 보내지거나 `javascript:` 주소가 실행된다(customer.front#100).
 *
 * <p>허용: 같은 사이트의 상대 경로(`/` 로 시작), https 인 `posselect.com` 과 그 하위 도메인.
 */
export function safeRedirectUri(value: string | null): string {
  if (!value) return DEFAULT_AFTER_LOGIN;
  // 브라우저는 `\` 를 `/` 로 읽고 탭·줄바꿈은 지운다. `/\evil.com` 과 `/<탭>/evil.com` 이 `//evil.com` 이 된다.
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return DEFAULT_AFTER_LOGIN;
  if (value.startsWith("/")) return value.startsWith("//") ? DEFAULT_AFTER_LOGIN : value;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return DEFAULT_AFTER_LOGIN;
  }
  const trustedHost = url.hostname === TRUSTED_DOMAIN || url.hostname.endsWith(`.${TRUSTED_DOMAIN}`);
  if (url.protocol !== "https:" || !trustedHost || url.username || url.password) return DEFAULT_AFTER_LOGIN;
  // 검사한 주소와 실제로 이동하는 주소가 같도록 해석이 끝난 값을 돌려준다.
  return url.href;
}
