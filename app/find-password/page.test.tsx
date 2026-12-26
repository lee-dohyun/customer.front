import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import FindPasswordPage from "./page";

function submitWith(respond: () => Promise<Response>) {
  const fetchMock = vi.fn(respond);
  vi.stubGlobal("fetch", fetchMock);
  render(<FindPasswordPage />);
  fireEvent.change(screen.getByLabelText("이메일"), { target: { value: "hong@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "재설정 메일 받기" }));
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("비밀번호 찾기 (customer.front#120)", () => {
  it.each([
    [429, "요청이 많아"],
    [500, "일시적인 문제로"],
    [503, "일시적인 문제로"],
  ])("%i 이면 메일을 보냈다고 하지 않고 다시 시도하게 한다", async (status, text) => {
    submitWith(async () => new Response(null, { status }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(text);
    expect(alert).toHaveTextContent("다시 시도해주세요");
    expect(screen.getByLabelText("이메일")).toHaveValue("hong@example.com");
    expect(screen.getByRole("button", { name: "재설정 메일 받기" })).toBeEnabled();
  });

  it("보내는 동안 다시 눌러도 한 번만 보내고, 성공하면 메일이 안 올 때 할 일을 보여 준다", async () => {
    let finish: (res: Response) => void = () => {};
    const fetchMock = submitWith(() => new Promise<Response>((resolve) => { finish = resolve; }));
    fireEvent.submit(screen.getByLabelText("이메일").closest("form")!);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    finish(new Response(null, { status: 200 }));

    expect(await screen.findByRole("heading", { level: 1, name: "메일을 확인해주세요" })).toBeInTheDocument();
    expect(screen.getByText(/가입된 이메일인 경우/)).toBeInTheDocument();
    expect(screen.getByText("스팸함을 확인해주세요.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "메일 다시 받기" }));
    expect(screen.getByLabelText("이메일")).toHaveValue("hong@example.com");
  });
});
