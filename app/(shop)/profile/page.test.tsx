import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PASSWORD_RULE_HINT } from "@/lib/password";
import ProfilePage from "./page";

const typed = "long-enough-pw";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function mockMe(put: () => Response | Promise<Response>) {
  const bodies: unknown[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method !== "PUT") return json({ email: "hong@example.com", name: "홍길동" });
      bodies.push(JSON.parse(String(init.body)));
      return put();
    }),
  );
  return bodies;
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("나의 정보 (customer.front#119)", () => {
  it("기본 정보를 저장할 때 입력해 둔 비밀번호를 보내지 않는다", async () => {
    const bodies = mockMe(() => json({ email: "hong@example.com", name: "김길동" }));
    render(<ProfilePage />);
    await screen.findByLabelText("이름");
    type("이름", "김길동");
    type("새 비밀번호", typed);
    fireEvent.click(screen.getByRole("button", { name: "기본 정보 저장" }));

    expect(await screen.findByRole("status")).toHaveTextContent("기본 정보를 저장했습니다.");
    expect(bodies).toEqual([{ name: "김길동" }]);
    expect(screen.getByLabelText("새 비밀번호")).toHaveValue(typed);
  });

  it("비밀번호만 보내고, 바꾸는 동안 표시하고, 끝나면 칸을 비운다", async () => {
    let finish: (res: Response) => void = () => {};
    const bodies = mockMe(() => new Promise<Response>((resolve) => { finish = resolve; }));
    render(<ProfilePage />);
    await screen.findByLabelText("이름");
    type("이름", "저장하지 않은 이름");
    type("새 비밀번호", typed);
    type("새 비밀번호 확인", typed);
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 변경" }));

    expect(screen.getByRole("button", { name: "변경 중..." })).toBeDisabled();
    finish(json({ email: "hong@example.com", name: "홍길동" }));
    expect(await screen.findByRole("status")).toHaveTextContent("비밀번호를 변경했습니다.");
    expect(bodies).toEqual([{ password: typed }]);
    expect(screen.getByLabelText("새 비밀번호")).toHaveValue("");
    expect(screen.getByLabelText("이름")).toHaveValue("저장하지 않은 이름");
  });

  it("규칙은 늘 보이고, 어긴 칸에 오류를 잇고 초점을 옮기며, 서버에는 보내지 않는다", async () => {
    const bodies = mockMe(() => json({}));
    render(<ProfilePage />);
    await screen.findByLabelText("이름");
    expect(screen.getByText(PASSWORD_RULE_HINT)).toBeInTheDocument();
    type("새 비밀번호", typed);
    type("새 비밀번호 확인", "different-pw");
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 변경" }));

    const confirm = screen.getByLabelText("새 비밀번호 확인");
    expect(confirm).toHaveFocus();
    expect(confirm).toHaveAccessibleDescription("비밀번호가 일치하지 않습니다.");
    expect(bodies).toEqual([]);
  });

  it("보기 버튼은 그 칸만 보이게 하고 autocomplete 를 지킨다", async () => {
    mockMe(() => json({}));
    render(<ProfilePage />);
    const password = await screen.findByLabelText("새 비밀번호");
    expect(password).toHaveAttribute("autocomplete", "new-password");
    fireEvent.click(screen.getByRole("button", { name: "새 비밀번호 보기" }));
    expect(password).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("새 비밀번호 확인")).toHaveAttribute("type", "password");
  });

  it("이미 쓰는 이메일이면 서버 문구를 보여 준다", async () => {
    mockMe(() => json({ error: "이미 사용 중인 이메일입니다." }, 409));
    render(<ProfilePage />);
    await screen.findByLabelText("이메일");
    type("이메일", "taken@example.com");
    fireEvent.click(screen.getByRole("button", { name: "기본 정보 저장" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("이미 사용 중인 이메일입니다.");
  });
});
