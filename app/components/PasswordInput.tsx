"use client";

import { useState, type InputHTMLAttributes } from "react";

/**
 * 「보기」 버튼이 붙은 비밀번호 입력칸.
 *
 * 휴대폰에서는 가려진 글자를 잘못 치기 쉬워, 확인하고 고칠 수 있게 한다.
 *
 * @author leedohyun
 * @since 2026-12-26
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/119}
 */
export function PasswordInput({
  label,
  ...inputProps
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className" | "style"> & { id: string; label: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <label htmlFor={inputProps.id}>{label}</label>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          {...inputProps}
          type={visible ? "text" : "password"}
          className="input"
          autoCapitalize="none"
          spellCheck={false}
          style={{ flex: 1, minWidth: 0 }}
        />
        <button
          type="button"
          className="btn btn-secondary"
          aria-label={`${label} ${visible ? "숨기기" : "보기"}`}
          aria-controls={inputProps.id}
          onClick={() => setVisible(!visible)}
          style={{ flexShrink: 0, minHeight: 48 }}
        >
          {visible ? "숨기기" : "보기"}
        </button>
      </div>
    </>
  );
}
