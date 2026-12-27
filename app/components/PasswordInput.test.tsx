import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PasswordInput } from "./PasswordInput";

describe("PasswordInput", () => {
  it("누를 때마다 아이콘·버튼 이름·입력칸 type 이 함께 바뀌고 값은 그대로다", () => {
    render(<PasswordInput id="pw" label="비밀번호" defaultValue="Sample123" />);
    const input = screen.getByLabelText("비밀번호");
    const button = screen.getByRole("button", { name: "비밀번호 보기" });
    const icon = () => button.querySelector("svg");

    expect(input).toHaveAttribute("type", "password");
    expect(icon()).toHaveAttribute("data-icon", "eye-off");
    expect(icon()).toHaveAttribute("aria-hidden", "true");
    expect(button).toHaveTextContent("");

    fireEvent.click(button);
    expect(input).toHaveAttribute("type", "text");
    expect(input).toHaveValue("Sample123");
    expect(button).toHaveAccessibleName("비밀번호 숨기기");
    expect(icon()).toHaveAttribute("data-icon", "eye");

    fireEvent.click(button);
    expect(input).toHaveAttribute("type", "password");
    expect(button).toHaveAccessibleName("비밀번호 보기");
    expect(icon()).toHaveAttribute("data-icon", "eye-off");
  });

  it("아이콘을 눌러도 양식이 제출되지 않는다", () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <PasswordInput id="pw" label="비밀번호" />
      </form>,
    );
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 보기" }));
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
