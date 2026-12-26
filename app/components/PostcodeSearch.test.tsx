import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import AddressesPage from "../(shop)/mypage/addresses/page";
import { toPostcodeAddress, type KakaoPostcodeData } from "./PostcodeSearch";

const result: KakaoPostcodeData = {
  zonecode: "13529",
  roadAddress: "경기 성남시 분당구 판교역로 166",
  jibunAddress: "경기 성남시 분당구 백현동 532",
  bname: "백현동",
  buildingName: "카카오 판교 아지트",
  apartment: "N",
};

/** 검색 화면을 끼워 넣은 것까지만 흉내 내고, 돌려받은 콜백으로 주소 선택을 일으킨다. */
function stubKakao() {
  const state: { select?: (data: KakaoPostcodeData) => void; embedded: number } = { embedded: 0 };
  vi.stubGlobal("kakao", {
    Postcode: class {
      constructor(options: { oncomplete: (data: KakaoPostcodeData) => void }) {
        state.select = options.oncomplete;
      }
      embed() {
        state.embedded += 1;
      }
    },
  });
  return state;
}

async function openForm() {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("[]")));
  render(<AddressesPage />);
  fireEvent.click(screen.getByRole("button", { name: "새 배송지 추가" }));
  fireEvent.change(await screen.findByLabelText("받는 사람"), { target: { value: "홍길동" } });
}

afterEach(() => {
  cleanup();
  document.head.querySelectorAll("script").forEach((s) => s.remove());
  vi.unstubAllGlobals();
});

describe("우편번호 검색 (customer.front#117)", () => {
  it("도로명 주소에 법정동과 아파트 이름을 붙이고, 도로명이 없으면 지번을 쓴다", () => {
    expect(toPostcodeAddress(result)).toEqual({
      zipCode: "13529",
      address1: "경기 성남시 분당구 판교역로 166 (백현동)",
    });
    expect(toPostcodeAddress({ ...result, apartment: "Y" }).address1).toBe(
      "경기 성남시 분당구 판교역로 166 (백현동, 카카오 판교 아지트)",
    );
    expect(toPostcodeAddress({ ...result, bname: "양평읍 백안리" }).address1).toBe("경기 성남시 분당구 판교역로 166");
    expect(toPostcodeAddress({ ...result, roadAddress: "" }).address1).toBe("경기 성남시 분당구 백현동 532");
  });

  it("주소를 고르면 우편번호와 주소를 채우고 상세주소로 초점을 옮기며, 먼저 쓴 값은 남는다", async () => {
    const kakao = stubKakao();
    await openForm();
    fireEvent.click(screen.getByRole("button", { name: "우편번호 찾기" }));
    await waitFor(() => expect(kakao.embedded).toBe(1));

    act(() => kakao.select?.(result));

    expect(screen.getByLabelText("우편번호")).toHaveValue("13529");
    expect(screen.getByLabelText("주소")).toHaveValue("경기 성남시 분당구 판교역로 166 (백현동)");
    expect(screen.getByLabelText("받는 사람")).toHaveValue("홍길동");
    expect(screen.getByLabelText("상세주소 (선택)")).toHaveFocus();
    expect(screen.queryByRole("group", { name: "우편번호 검색" })).not.toBeInTheDocument();
  });

  it("검색 화면은 버튼과 Esc 로 닫히고 배송지 입력 창은 그대로 남는다", async () => {
    const kakao = stubKakao();
    await openForm();
    fireEvent.click(screen.getByRole("button", { name: "우편번호 찾기" }));
    await waitFor(() => expect(kakao.embedded).toBe(1));
    fireEvent.keyDown(screen.getByRole("button", { name: "검색 닫기" }), { key: "Escape" });
    expect(screen.queryByRole("group", { name: "우편번호 검색" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "우편번호 찾기" }));
    fireEvent.click(await screen.findByRole("button", { name: "검색 닫기" }));
    expect(screen.queryByRole("group", { name: "우편번호 검색" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "우편번호 찾기" })).toHaveFocus();
  });

  it("스크립트를 못 받으면 직접 입력을 안내하고, 다시 누르면 다시 받는다", async () => {
    await openForm();
    fireEvent.click(screen.getByRole("button", { name: "우편번호 찾기" }));
    const script = () => document.head.querySelector<HTMLScriptElement>('script[src*="postcode"]');
    fireEvent.error(script()!);
    expect(await screen.findByRole("alert")).toHaveTextContent("직접 입력해주세요");
    fireEvent.change(screen.getByLabelText("우편번호"), { target: { value: "04524" } });
    expect(screen.getByLabelText("우편번호")).toHaveValue("04524");

    expect(script()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "우편번호 찾기" }));
    expect(script()).not.toBeNull();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
