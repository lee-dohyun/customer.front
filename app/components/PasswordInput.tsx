"use client";

import { useState, type InputHTMLAttributes } from "react";

/** 눈 모양 아이콘. 지금 상태를 그린다 — 보이면 뜬 눈, 가려져 있으면 빗금 친 눈. */
function EyeIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-icon={open ? "eye" : "eye-off"}
    >
      <path d="M2.5 12C4.6 8 8 5.75 12 5.75S19.4 8 21.5 12c-2.1 4-5.5 6.25-9.5 6.25S4.6 16 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
      {!open && <path d="M4.5 4.5l15 15" />}
    </svg>
  );
}

/**
 * 눈 아이콘 버튼이 붙은 비밀번호 입력칸.
 *
 * 휴대폰에서는 가려진 글자를 잘못 치기 쉬워, 확인하고 고칠 수 있게 한다.
 * 아이콘은 지금 상태를, 버튼 이름(aria-label)은 누르면 될 일을 나타낸다.
 *
 * @author leedohyun
 * @since 2026-12-26
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/119}
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/128}
 */
export function PasswordInput({
  label,
  ...inputProps
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className" | "style"> & { id: string; label: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <label htmlFor={inputProps.id}>{label}</label>
      <div className="password-input">
        <input
          {...inputProps}
          type={visible ? "text" : "password"}
          className="input"
          autoCapitalize="none"
          spellCheck={false}
        />
        <button
          type="button"
          className="password-toggle"
          aria-label={`${label} ${visible ? "숨기기" : "보기"}`}
          aria-controls={inputProps.id}
          onClick={() => setVisible(!visible)}
        >
          <EyeIcon open={visible} />
        </button>
      </div>
    </>
  );
}
