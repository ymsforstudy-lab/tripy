"use client";

import { useRef, useState } from "react";
import Header from "@/components/ui/Header";
import BottomCTA from "@/components/ui/BottomCTA";
import type { TripInput } from "@/lib/data/types";
import TripSetupForm from "./TripSetupForm";
import TripConfirmSheet from "./TripConfirmSheet";
import InfoBanner from "./InfoBanner";
import { isTripFormComplete, toTripInput, type TripFormValue } from "../_lib/tripForm";
import { useSheetHistory } from "../_lib/useSheetHistory";

export type SetupMode = "create" | "edit";

interface SetupScreenProps {
  mode: SetupMode;
  initialForm: TripFormValue;
  /** 저장만 한다. 실패하면 시트에 보여줄 문구를 돌려준다 */
  onSave: (input: TripInput) => Promise<string | null>;
  /** 저장 성공 후 이동 (`router.replace`). 시트용 기록을 지운 뒤에 부른다 */
  onSaved: () => void;
  /** 헤더 뒤로가기. 돌아갈 곳이 없으면 넘기지 않고, 버튼을 숨긴다 */
  onBack?: () => void;
}

// 04·05 여행 정보 입력 + 06 확인 바텀시트. 입력값은 이 화면 상태로만 들고 있고 `확인`에서만 저장한다.
export default function SetupScreen({ mode, initialForm, onSave, onSaved, onBack }: SetupScreenProps) {
  const [form, setForm] = useState<TripFormValue>(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // setState 반영 전에 두 번 눌려도 한 번만 저장되게 한다
  const submittingRef = useRef(false);
  // 시트가 열린 동안 뒤로가기는 시트만 닫는다 (E11)
  const sheet = useSheetHistory(submittingRef);

  const complete = isTripFormComplete(form);

  const handleConfirm = async () => {
    const input = toTripInput(form);
    if (submittingRef.current || !input) return;
    submittingRef.current = true;
    setSubmitting(true);
    setErrorMessage(null);

    const error = await onSave(input);
    if (error) {
      setErrorMessage(error);
      setSubmitting(false);
      submittingRef.current = false;
      return;
    }
    // 이동할 때까지 버튼은 계속 잠가 둔다
    sheet.leave(onSaved);
  };

  return (
    <div className="flex min-h-screen-safe flex-col bg-surface-default pb-28">
      {/* 버튼이 없어도 제목 위치가 바뀌지 않게 헤더 높이(64px)만큼 비워 둔다 */}
      {onBack ? <Header onBack={onBack} /> : <div aria-hidden className="h-16" />}

      <h1 className="mt-4 px-4 py-1 text-title-xl font-semibold text-text-strong">
        {mode === "create" ? "떠날 여행을" : "여행 정보를"}
        <br />
        {mode === "create" ? "등록해주세요" : "수정해주세요"}
      </h1>

      {/* mb-8: 화면이 낮아 mt-auto 여백이 0이 돼도 배너가 예산 입력에 붙지 않게 최소 간격을 둔다 */}
      <div className="mt-12 mb-8">
        <TripSetupForm value={form} onChange={setForm} />
      </div>

      <InfoBanner text="여행 일정은 나중에도 변경할 수 있어요!" className="mx-4 mt-auto" />

      <BottomCTA
        label="다음"
        disabled={!complete}
        onClick={() => {
          setErrorMessage(null);
          sheet.show();
        }}
      />

      <TripConfirmSheet
        open={sheet.open}
        value={form}
        onEdit={sheet.hide}
        onConfirm={handleConfirm}
        submitting={submitting}
        errorMessage={errorMessage}
      />
    </div>
  );
}
