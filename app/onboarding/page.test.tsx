import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import OnboardingPage from "./page";
import { replaceLocation } from "@/lib/navigation";

vi.mock("@/lib/navigation", () => ({ replaceLocation: vi.fn() }));

type Call = { method: string; url: string; body: unknown };

/**
 * auth.api 흉내. `status` 는 GET /api/auth/onboarding 의 응답, `complete` 는 POST 의 응답이다.
 * OTP 발송/확인은 항상 성공시킨다 — 그 규칙은 백엔드 몫이고 이 화면이 검사할 일이 아니다.
 */
function mockAuthApi(options: { status: Response | (() => Response); complete?: () => Response }) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : null });
      if (url === "/api/auth/onboarding" && method === "GET") {
        return typeof options.status === "function" ? options.status() : options.status;
      }
      if (url === "/api/auth/onboarding" && method === "POST") {
        return options.complete ? options.complete() : new Response(null, { status: 200 });
      }
      return new Response(null, { status: 200 });
    }),
  );
  return calls;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const enterPhone = () =>
  fireEvent.change(screen.getByLabelText("휴대폰 번호"), { target: { value: "+82 10-1234-5678" } });

/** 문자 인증이 켜진 서버가 거절한 뒤 열리는 인증 칸을 통과한다. */
async function verifyPhone() {
  fireEvent.click(screen.getByRole("button", { name: "인증요청" }));
  fireEvent.change(await screen.findByLabelText("인증번호"), { target: { value: "123456" } });
  fireEvent.click(screen.getByRole("button", { name: "확인" }));
  await screen.findByText("휴대폰 인증이 완료되었습니다.");
}

beforeEach(() => {
  vi.mocked(replaceLocation).mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("가입 마무리(/onboarding)", () => {
  it("이미 마친 회원은 폼을 보여 주지 않고 마이페이지로 보낸다", async () => {
    mockAuthApi({ status: json({ required: false }) });
    render(<OnboardingPage />);
    await waitFor(() => expect(replaceLocation).toHaveBeenCalledWith("/mypage"));
    expect(screen.queryByLabelText("휴대폰 번호")).not.toBeInTheDocument();
  });

  it("로그인이 풀려 있으면 로그인 화면으로 보낸다", async () => {
    mockAuthApi({ status: new Response(null, { status: 401 }) });
    render(<OnboardingPage />);
    await waitFor(() => expect(replaceLocation).toHaveBeenCalledWith("/login"));
  });

  it("상태 조회가 실패하면 안내 문구를 보여 주고 어디로도 보내지 않는다", async () => {
    mockAuthApi({ status: new Response(null, { status: 404 }) });
    render(<OnboardingPage />);
    expect(await screen.findByText("가입 정보를 확인하지 못했습니다. 잠시 후 다시 시도해주세요.")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(replaceLocation).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("휴대폰 번호")).not.toBeInTheDocument();
  });

  it("가입 마무리 폼 화면에 h1 이 정확히 1개 있다 (customer.front#121)", async () => {
    mockAuthApi({ status: json({ required: true }) });
    render(<OnboardingPage />);
    await screen.findByLabelText("휴대폰 번호");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "가입 마무리" })).toBeInTheDocument();
  });

  it("번호가 비어 있거나 형식이 틀리면 요청을 보내지 않는다", async () => {
    const calls = mockAuthApi({ status: json({ required: true }) });
    render(<OnboardingPage />);
    fireEvent.change(await screen.findByLabelText("휴대폰 번호"), { target: { value: "abc" } });
    fireEvent.click(screen.getByLabelText("전체 동의"));
    fireEvent.click(screen.getByRole("button", { name: "가입 완료" }));
    expect(await screen.findByText("휴대폰 번호를 다시 확인해주세요.")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("필수 약관에 동의하지 않으면 요청을 보내지 않는다", async () => {
    const calls = mockAuthApi({ status: json({ required: true }) });
    render(<OnboardingPage />);
    await screen.findByLabelText("휴대폰 번호");
    enterPhone();
    fireEvent.click(screen.getByRole("button", { name: "가입 완료" }));
    expect(await screen.findByText("필수 약관에 동의해주세요.")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "POST" && c.url === "/api/auth/onboarding")).toBe(false);
  });

  it("번호와 동의 여부를 문자 인증 없이 보내고, 성공하면 마이페이지로 간다", async () => {
    const calls = mockAuthApi({ status: json({ required: true }) });
    render(<OnboardingPage />);
    await screen.findByLabelText("휴대폰 번호");
    enterPhone();
    fireEvent.click(screen.getByLabelText("(필수) 이용약관 동의"));
    fireEvent.click(screen.getByLabelText("(필수) 개인정보 수집 및 이용 동의"));
    fireEvent.click(screen.getByRole("button", { name: "가입 완료" }));

    await waitFor(() => expect(replaceLocation).toHaveBeenCalledWith("/mypage"));
    expect(calls.filter((c) => c.method === "POST").map((c) => [c.url, c.body])).toEqual([
      [
        "/api/auth/onboarding",
        { phoneNumber: "+821012345678", agreeTerms: true, agreePrivacy: true, marketingOptIn: false },
      ],
    ]);
  });

  it("전체 동의를 누르면 마케팅 수신 동의도 함께 보낸다", async () => {
    const calls = mockAuthApi({ status: json({ required: true }) });
    render(<OnboardingPage />);
    await screen.findByLabelText("휴대폰 번호");
    enterPhone();
    fireEvent.click(screen.getByLabelText("전체 동의"));
    fireEvent.click(screen.getByRole("button", { name: "가입 완료" }));

    await waitFor(() => expect(replaceLocation).toHaveBeenCalledWith("/mypage"));
    expect(calls.at(-1)?.body).toMatchObject({ marketingOptIn: true });
  });

  it("서버가 문자 인증을 요구하면 인증 칸을 열고, 마치면 같은 번호로 다시 제출한다", async () => {
    let attempts = 0;
    const calls = mockAuthApi({
      status: json({ required: true }),
      complete: () =>
        ++attempts === 1 ? json({ error: "PHONE_NOT_VERIFIED" }, 400) : new Response(null, { status: 200 }),
    });
    render(<OnboardingPage />);
    await screen.findByLabelText("휴대폰 번호");
    enterPhone();
    expect(screen.queryByRole("button", { name: "인증요청" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("전체 동의"));
    fireEvent.click(screen.getByRole("button", { name: "가입 완료" }));

    expect(await screen.findByText("휴대폰 본인 인증을 완료해주세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "가입 완료" })).toBeDisabled();
    await verifyPhone();
    fireEvent.click(screen.getByRole("button", { name: "가입 완료" }));
    await waitFor(() => expect(replaceLocation).toHaveBeenCalledWith("/mypage"));
    // 세 요청의 번호가 완전히 같아야 백엔드가 인증 이력을 찾는다.
    const phones = calls.filter((c) => c.method === "POST").map((c) => (c.body as { phoneNumber: string }).phoneNumber);
    expect(new Set(phones)).toEqual(new Set(["+821012345678"]));
  });

  it("다른 계정이 쓰는 번호면 서버가 준 문구를 그대로 보여 준다", async () => {
    mockAuthApi({
      status: json({ required: true }),
      complete: () => json({ error: "이미 다른 계정에서 사용 중인 휴대폰 번호입니다." }, 409),
    });
    render(<OnboardingPage />);
    await screen.findByLabelText("휴대폰 번호");
    enterPhone();
    fireEvent.click(screen.getByLabelText("전체 동의"));
    fireEvent.click(screen.getByRole("button", { name: "가입 완료" }));

    expect(await screen.findByText("이미 다른 계정에서 사용 중인 휴대폰 번호입니다.")).toBeInTheDocument();
    expect(replaceLocation).not.toHaveBeenCalled();
  });
});
