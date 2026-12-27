import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import SignupPage from "./page";
import { replaceLocation } from "@/lib/navigation";

let searchParams = new URLSearchParams();
vi.mock("next/navigation", () => ({ useSearchParams: () => searchParams }));
vi.mock("@/lib/navigation", async (original) => ({
  ...(await original<typeof import("@/lib/navigation")>()),
  replaceLocation: vi.fn(),
}));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function mockAuthApi(options?: {
  signup?: () => Response;
  login?: () => Response;
}) {
  const calls: { url: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
      if (url === "/api/auth/email/verify-otp") return json({ emailVerificationToken: "token-1" });
      if (url === "/api/auth/signup") {
        return options?.signup ? options.signup() : new Response(null, { status: 201 });
      }
      if (url === "/api/auth/login") {
        return options?.login ? options.login() : new Response(null, { status: 200 });
      }
      return new Response(null, { status: 200 });
    }),
  );
  return calls;
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submitButton = () => screen.getByRole("button", { name: "가입하기" });

async function verifyEmail() {
  type("이메일", "new@example.com");
  fireEvent.click(screen.getByRole("button", { name: "이메일 인증" }));
  fireEvent.change(await screen.findByLabelText("이메일 인증번호"), { target: { value: "123456" } });
  fireEvent.click(screen.getByRole("button", { name: "이메일 확인" }));
  await screen.findByText("이메일 인증이 완료되었습니다.");
}

async function fillAndSubmit() {
  await verifyEmail();
  type("비밀번호", "long-password-1");
  type("비밀번호 확인", "long-password-1");
  type("이름", "홍길동");
  type("휴대폰 번호", "+82 10-1234-5678");
  fireEvent.click(screen.getByLabelText("(필수) 이용약관 동의"));
  fireEvent.click(screen.getByLabelText("(필수) 개인정보 수집 및 이용 동의"));
  fireEvent.click(submitButton());
}

beforeEach(() => {
  searchParams = new URLSearchParams();
  vi.mocked(replaceLocation).mockReset();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("회원가입(/signup)", () => {
  it("가입 버튼이 늘 눌릴 수 있고, 누르면 빠진 칸 옆에 오류를 띄우고 첫 칸에 초점을 맞춘다 (#114)", () => {
    mockAuthApi();
    render(<SignupPage />);
    expect(submitButton()).toBeEnabled();

    fireEvent.click(submitButton());

    expect(screen.getByText("이메일을 입력하세요.")).toBeInTheDocument();
    expect(screen.getByText("비밀번호는 10자 이상이어야 합니다.")).toBeInTheDocument();
    expect(screen.getByText("이름을 입력하세요.")).toBeInTheDocument();
    expect(screen.getByText("필수 약관에 동의해주세요.")).toBeInTheDocument();
    expect(screen.getByLabelText("이메일")).toHaveFocus();
  });

  it("비밀번호 규칙이 상시 노출되고 입력 중 충족 여부가 갱신되며 autocomplete 속성이 지정된다 (#114)", () => {
    render(<SignupPage />);
    const passwordInput = screen.getByLabelText("비밀번호");
    const confirmInput = screen.getByLabelText("비밀번호 확인");
    const nameInput = screen.getByLabelText("이름");

    expect(passwordInput).toHaveAttribute("autocomplete", "new-password");
    expect(confirmInput).toHaveAttribute("autocomplete", "new-password");
    expect(nameInput).toHaveAttribute("autocomplete", "name");

    expect(screen.getByText(/10자 이상/)).toBeInTheDocument();
    expect(screen.getByText(/이메일과 다른 비밀번호/)).toBeInTheDocument();

    type("이메일", "user@example.com");
    type("비밀번호", "long-password-1");
    expect(screen.getByText(/10자 이상/).textContent).toContain("(충족)");
    expect(screen.getByText(/이메일과 다른 비밀번호/).textContent).toContain("(충족)");
  });

  it("가입 성공 후 자동 로그인에 성공하면 메인(또는 안전한 redirect_uri)으로 이동한다 (#114)", async () => {
    const calls = mockAuthApi();
    render(<SignupPage />);
    await fillAndSubmit();

    await waitFor(() => expect(replaceLocation).toHaveBeenCalledWith("https://www.posselect.com"));
    expect(calls).toEqual([
      { url: "/api/auth/email/send-otp", body: { email: "new@example.com" } },
      { url: "/api/auth/email/verify-otp", body: { email: "new@example.com", code: "123456" } },
      {
        url: "/api/auth/signup",
        body: {
          email: "new@example.com",
          password: "long-password-1",
          name: "홍길동",
          phoneNumber: "+821012345678",
          emailVerificationToken: "token-1",
          marketingOptIn: false,
        },
      },
      {
        url: "/api/auth/login",
        body: {
          email: "new@example.com",
          password: "long-password-1",
          rememberMe: false,
        },
      },
    ]);
  });

  it("가입 성공 후 자동 로그인에 실패하면 안내 문구와 로그인 링크를 보여 준다 (#114)", async () => {
    mockAuthApi({ login: () => new Response(null, { status: 401 }) });
    render(<SignupPage />);
    await fillAndSubmit();

    expect(await screen.findByText("회원가입이 완료되었습니다")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("자동 로그인에 실패했습니다");
    expect(screen.getByRole("link", { name: "로그인하러 가기" })).toBeInTheDocument();
    expect(replaceLocation).not.toHaveBeenCalled();
  });

  it("인증한 뒤 이메일을 바꾸면 인증이 풀리고 제출 시 이메일 인증 오류를 보여 준다", async () => {
    mockAuthApi();
    render(<SignupPage />);
    await verifyEmail();
    type("이메일", "other@example.com");
    fireEvent.click(submitButton());
    expect(await screen.findByText("이메일 인증을 완료해주세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "이메일 인증" })).toBeEnabled();
  });

  it("휴대폰 번호 중복이면 휴대폰 칸에 서버 문구를 보여 주고 이메일 인증은 유지한다", async () => {
    mockAuthApi({
      signup: () => json({ error: "이미 다른 계정에서 사용 중인 휴대폰 번호입니다." }, 409),
    });
    render(<SignupPage />);
    await fillAndSubmit();
    expect(await screen.findByText("이미 다른 계정에서 사용 중인 휴대폰 번호입니다.")).toBeInTheDocument();
    expect(screen.getByLabelText("이메일")).not.toHaveAttribute("aria-invalid");
    await waitFor(() => expect(submitButton()).toBeEnabled());
  });

  it("이미 가입된 이메일이면 이메일 칸에 오류를 잇는다", async () => {
    mockAuthApi({ signup: () => new Response(null, { status: 409 }) });
    render(<SignupPage />);
    await fillAndSubmit();
    expect(await screen.findByText("이미 가입된 이메일입니다.")).toBeInTheDocument();
    expect(screen.getByLabelText("이메일")).toHaveAccessibleDescription("이미 가입된 이메일입니다.");
  });

  it("이메일 인증이 만료됐다는 응답이면 이메일 인증부터 다시 한다", async () => {
    mockAuthApi({ signup: () => json({ error: "EMAIL_NOT_VERIFIED" }, 400) });
    render(<SignupPage />);
    await fillAndSubmit();
    expect(await screen.findByText("이메일 인증이 만료되었습니다. 다시 인증해주세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "이메일 인증" })).toBeEnabled();
  });

  it("서버가 문자 인증을 요구하면 문자 인증 칸을 연다", async () => {
    mockAuthApi({ signup: () => json({ error: "PHONE_NOT_VERIFIED" }, 400) });
    render(<SignupPage />);
    await fillAndSubmit();
    expect(await screen.findByText("휴대폰 본인 인증을 완료해주세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "인증요청" })).toBeEnabled();
  });
});
