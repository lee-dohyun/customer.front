import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import SignupPage from "./page";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function mockAuthApi(signup: () => Response = () => new Response(null, { status: 201 })) {
  const calls: { url: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
      if (url === "/api/auth/email/verify-otp") return json({ emailVerificationToken: "token-1" });
      if (url === "/api/auth/signup") return signup();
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

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("회원가입(/signup)", () => {
  it("이메일 인증만으로 가입하고, 문자 인증은 요청하지 않는다", async () => {
    const calls = mockAuthApi();
    render(<SignupPage />);
    expect(submitButton()).toBeDisabled();
    await fillAndSubmit();

    expect(await screen.findByText("회원가입이 완료되었습니다")).toBeInTheDocument();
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
    ]);
  });

  it("인증한 뒤 이메일을 바꾸면 인증이 풀린다", async () => {
    mockAuthApi();
    render(<SignupPage />);
    await verifyEmail();
    expect(submitButton()).toBeEnabled();
    type("이메일", "other@example.com");
    expect(submitButton()).toBeDisabled();
    expect(screen.getByRole("button", { name: "이메일 인증" })).toBeEnabled();
  });

  it("휴대폰 번호 중복이면 서버 문구를 보여 주고 이메일 인증은 유지한다", async () => {
    mockAuthApi(() => json({ error: "이미 다른 계정에서 사용 중인 휴대폰 번호입니다." }, 409));
    render(<SignupPage />);
    await fillAndSubmit();
    expect(await screen.findByText("이미 다른 계정에서 사용 중인 휴대폰 번호입니다.")).toBeInTheDocument();
    expect(screen.getByLabelText("이메일")).not.toHaveAttribute("aria-invalid");
    await waitFor(() => expect(submitButton()).toBeEnabled());
  });

  it("이미 가입된 이메일이면 이메일 칸에 오류를 잇는다", async () => {
    mockAuthApi(() => new Response(null, { status: 409 }));
    render(<SignupPage />);
    await fillAndSubmit();
    expect(await screen.findByText("이미 가입된 이메일입니다.")).toBeInTheDocument();
    expect(screen.getByLabelText("이메일")).toHaveAccessibleDescription("이미 가입된 이메일입니다.");
  });

  it("이메일 인증이 만료됐다는 응답이면 이메일 인증부터 다시 한다", async () => {
    mockAuthApi(() => json({ error: "EMAIL_NOT_VERIFIED" }, 400));
    render(<SignupPage />);
    await fillAndSubmit();
    expect(await screen.findByText("이메일 인증이 만료되었습니다. 다시 인증해주세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "이메일 인증" })).toBeEnabled();
    expect(submitButton()).toBeDisabled();
  });

  it("서버가 문자 인증을 요구하면 문자 인증 칸을 연다", async () => {
    mockAuthApi(() => json({ error: "PHONE_NOT_VERIFIED" }, 400));
    render(<SignupPage />);
    await fillAndSubmit();
    expect(await screen.findByText("휴대폰 본인 인증을 완료해주세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "인증요청" })).toBeEnabled();
    expect(submitButton()).toBeDisabled();
  });
});
