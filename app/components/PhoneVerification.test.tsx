import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhoneVerificationFields, usePhoneVerification } from "./PhoneVerification";

function Harness() {
  const verification = usePhoneVerification(true);
  return <PhoneVerificationFields verification={verification} />;
}

describe("PhoneVerificationFields", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("인증요청 성공 시 60초 카운트다운을 시작하고 0초가 되면 재발송 버튼을 다시 활성화한다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 200 })),
    );

    render(<Harness />);
    fireEvent.change(screen.getByLabelText("휴대폰 번호"), { target: { value: "01012345678" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "인증요청" }));
    });

    const button = screen.getByRole("button", { name: "재발송 (60s)" });
    expect(button).toBeDisabled();

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByRole("button", { name: "재발송 (59s)" })).toBeDisabled();

    await act(async () => {
      vi.advanceTimersByTime(59_000);
    });
    expect(screen.getByRole("button", { name: "재발송" })).toBeEnabled();
  });

  it("429 응답에 Retry-After 헤더가 있으면 해당 남은 초로 카운트다운을 시작한다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "재발송은 35초 후에 가능합니다." }), {
          status: 429,
          headers: { "Content-Type": "application/json", "Retry-After": "35" },
        }),
      ),
    );

    render(<Harness />);
    fireEvent.change(screen.getByLabelText("휴대폰 번호"), { target: { value: "01012345678" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "인증요청" }));
    });

    expect(screen.getByText("재발송은 35초 후에 가능합니다.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "재발송 (35s)" })).toBeDisabled();
  });

  it("쿨다운 중 번호를 변경하면 타이머를 초기화하고 인증요청 버튼을 활성화한다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 200 })),
    );

    render(<Harness />);
    const phoneInput = screen.getByLabelText("휴대폰 번호");
    fireEvent.change(phoneInput, { target: { value: "01012345678" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "인증요청" }));
    });
    expect(screen.getByRole("button", { name: "재발송 (60s)" })).toBeDisabled();

    fireEvent.change(phoneInput, { target: { value: "01099998888" } });
    expect(screen.getByRole("button", { name: "인증요청" })).toBeEnabled();
  });
});
