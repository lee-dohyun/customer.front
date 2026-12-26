/**
 * 마이페이지 등급 카드의 문구 (gateway#81).
 *
 * 응답 타입은 auth.api `GET /api/auth/me/grade` 계약 그대로다. 문구를 컴포넌트 밖에 둔 이유는
 * 경계(최고 등급 / 기준 달성 / 금액 미수신)를 단위 테스트로 고정하기 위해서다 — 설명서
 * (docs/user-guide/membership-grade.md)가 이 문구를 원문으로 인용한다. 문구를 고치면 설명서도 고칠 것.
 */
export type GradeBenefit = {
  code: string;
  name: string;
  discountRate: number;
  minSpendAmount: number | null;
  sortOrder: number;
};

export type MyGrade = {
  code: string;
  name: string;
  /** 퍼센트 값(5.0 = 5%) */
  discountRate: number;
  /** 등급 산정 기간(개월) */
  windowMonths: number;
  /** 현재 등급의 기준 구매확정액(산정 대상 밖 등급이면 null) */
  currentMinSpendAmount?: number | null;
  /** 최근 windowMonths 개월 실제 구매확정액(미수신 시 null — 프론트에서 추정하지 않는다) */
  confirmedSpendAmount?: number | null;
  /** 최고 등급이면 null */
  nextGrade: { code: string; name: string; discountRate: number; minSpendAmount: number } | null;
  /** 다음 등급이 없거나 서버가 구매확정 금액을 집계하지 못하면 null — 프론트에서 추정하지 않는다 */
  amountToNextGrade: number | null;
  /** sortOrder 오름차순 전체 등급 혜택표 */
  grades?: GradeBenefit[];
};

export function benefitText(grade: MyGrade): string {
  return grade.discountRate > 0 ? `${grade.discountRate}% 할인` : "등급 할인 혜택이 없습니다.";
}

/**
 * 등급 진행률(0~100)을 계산한다.
 * 서버에서 실제 구매확정액(`confirmedSpendAmount`)을 내려주지 않았으면 추측하지 않고 `null`을 반환한다.
 */
export function gradeProgressPercent(grade: MyGrade): number | null {
  if (typeof grade.confirmedSpendAmount !== "number" || Number.isNaN(grade.confirmedSpendAmount)) {
    return null;
  }
  if (!grade.nextGrade) {
    return 100;
  }
  const base = typeof grade.currentMinSpendAmount === "number" ? grade.currentMinSpendAmount : 0;
  const target = grade.nextGrade.minSpendAmount;
  if (target <= base) {
    return grade.confirmedSpendAmount >= target ? 100 : 0;
  }
  const ratio = ((grade.confirmedSpendAmount - base) / (target - base)) * 100;
  return Math.max(0, Math.min(100, Math.round(ratio)));
}

export function nextGradeText(grade: MyGrade): string {
  if (!grade.nextGrade) {
    return "현재 최고 등급입니다.";
  }
  const next = grade.nextGrade.name;
  if (grade.amountToNextGrade === null) {
    return `다음 등급은 ${next}입니다. 남은 금액을 불러오지 못했습니다.`;
  }
  if (grade.amountToNextGrade <= 0) {
    return `${next} 등급 기준을 채웠습니다. 다음 등급 산정(월 1회) 때 반영됩니다.`;
  }
  return `${next} 등급까지 ${grade.amountToNextGrade.toLocaleString("ko-KR")}원 남았습니다. (최근 ${grade.windowMonths}개월 구매확정 금액 기준)`;
}
