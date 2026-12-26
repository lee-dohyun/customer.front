"use client";

import { useEffect, useId, useRef, useState } from "react";

const SCRIPT_URL = "https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js";

/** 카카오 우편번호 `oncomplete` 결과 중 이 컴포넌트가 쓰는 필드. 값이 없으면 빈 문자열이다. */
export type KakaoPostcodeData = {
  zonecode: string;
  roadAddress: string;
  jibunAddress: string;
  bname: string;
  buildingName: string;
  apartment: string;
};

type PostcodeConstructor = new (options: {
  oncomplete: (data: KakaoPostcodeData) => void;
  onresize: (size: { width: number; height: number }) => void;
  width: string;
  height: string;
}) => { embed: (element: HTMLElement, options?: { autoClose?: boolean }) => void };

declare global {
  interface Window {
    kakao?: { Postcode?: PostcodeConstructor };
  }
}

export type PostcodeAddress = { zipCode: string; address1: string };

/**
 * 검색 결과를 배송지의 우편번호·주소로 바꾼다.
 *
 * 지번을 눌러도 짝이 되는 도로명 주소가 있으면 도로명으로 채운다. 지번 하나에 도로명이 여러 개면
 * 카카오가 도로명을 비워 보내므로 그때만 지번을 쓴다. 법정동과 아파트 이름은 카카오 안내의 예제대로
 * 도로명 주소 뒤 괄호에 붙인다.
 *
 * @author leedohyun
 * @since 2026-12-26
 * @see {@link https://postcode.map.kakao.com/guide}
 */
export function toPostcodeAddress(data: KakaoPostcodeData): PostcodeAddress {
  if (!data.roadAddress) {
    return { zipCode: data.zonecode, address1: data.jibunAddress };
  }
  const extras = [
    /[동로가]$/.test(data.bname) ? data.bname : "",
    data.apartment === "Y" ? data.buildingName : "",
  ].filter(Boolean);
  const suffix = extras.length > 0 ? ` (${extras.join(", ")})` : "";
  return { zipCode: data.zonecode, address1: data.roadAddress + suffix };
}

let loading: Promise<PostcodeConstructor> | null = null;

/** 스크립트를 처음 검색할 때 한 번만 받는다. 실패하면 다음에 열 때 다시 받는다. */
function loadPostcode(): Promise<PostcodeConstructor> {
  if (window.kakao?.Postcode) return Promise.resolve(window.kakao.Postcode);
  loading ??= new Promise<PostcodeConstructor>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      loading = null;
      script.remove();
      reject(new Error("postcode script failed"));
    };
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => (window.kakao?.Postcode ? resolve(window.kakao.Postcode) : fail());
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * 우편번호 입력칸과 카카오 우편번호 검색.
 *
 * 휴대폰에서 팝업이 막히거나 잘리지 않도록 검색 화면을 입력칸 바로 아래에 끼워 넣는다. 직접 입력도
 * 그대로 된다. 다른 저장소(product.front 주문서)로 이 파일만 옮겨 쓸 수 있게 외부 의존성을 두지 않았다.
 * 하단 카카오 로고를 가리거나 스크립트를 고치면 이용이 제한될 수 있다.
 *
 * @param onSelect 주소를 골랐을 때. 여기서 주소를 채우고 상세 주소 칸으로 초점을 옮긴다.
 * @author leedohyun
 * @since 2026-12-26
 * @see {@link https://github.com/lee-dohyun/customer.front/issues/117}
 */
export function PostcodeSearch({
  id,
  value,
  onChange,
  onSelect,
}: {
  id: string;
  value: string;
  onChange: (zipCode: string) => void;
  onSelect: (address: PostcodeAddress) => void;
}) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const panelId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  });

  useEffect(() => {
    const frame = frameRef.current;
    if (!open || !frame) return;
    let cancelled = false;
    panelRef.current?.scrollIntoView?.({ block: "start" });
    loadPostcode()
      .then((Postcode) => {
        if (cancelled) return;
        new Postcode({
          oncomplete: (data) => {
            setOpen(false);
            onSelectRef.current(toPostcodeAddress(data));
          },
          onresize: (size) => {
            frame.style.height = `${size.height}px`;
          },
          width: "100%",
          height: "100%",
        }).embed(frame, { autoClose: false });
      })
      .catch(() => {
        if (cancelled) return;
        setFailed(true);
        setOpen(false);
      });
    return () => {
      cancelled = true;
      frame.replaceChildren();
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    toggleRef.current?.focus();
  };

  return (
    <div className="field" style={{ marginBottom: 12 }}>
      <label htmlFor={id}>우편번호</label>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          id={id}
          type="text"
          className="input"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={10}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          style={{ flex: 1, minWidth: 0 }}
          required
        />
        <button
          ref={toggleRef}
          type="button"
          className="btn btn-secondary"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={() => {
            setFailed(false);
            setOpen(!open);
          }}
          style={{ flexShrink: 0, minHeight: 48 }}
        >
          우편번호 찾기
        </button>
      </div>
      {failed && (
        <p role="alert" style={{ color: "var(--color-danger)", fontSize: 13, margin: "4px 0 0" }}>
          우편번호 검색을 불러오지 못했습니다. 잠시 후 다시 누르거나 우편번호와 주소를 직접 입력해주세요.
        </p>
      )}
      {open && (
        <div
          id={panelId}
          ref={panelRef}
          role="group"
          aria-label="우편번호 검색"
          onKeyDown={(e) => {
            // 바깥 대화상자까지 닫혀 입력하던 배송지가 사라지지 않게 검색만 닫는다.
            if (e.key !== "Escape") return;
            e.stopPropagation();
            close();
          }}
          style={{ marginTop: 8, border: "1px solid var(--color-divider)", background: "var(--color-bg)" }}
        >
          <div
            style={{
              position: "sticky",
              top: 0,
              zIndex: 1,
              display: "flex",
              justifyContent: "flex-end",
              background: "var(--color-bg)",
            }}
          >
            <button type="button" className="btn btn-ghost" onClick={close} style={{ minHeight: 48 }}>
              검색 닫기
            </button>
          </div>
          <div ref={frameRef} style={{ height: 400 }} />
        </div>
      )}
    </div>
  );
}
