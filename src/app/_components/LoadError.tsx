"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import CircleAlertInfo from "@/components/ui/CircleAlertInfo";

export const TRIP_LOAD_ERROR = "여행 정보를 불러오지 못했어요.\n잠시 후 다시 시도해주세요.";
export const EXPENSE_LOAD_ERROR = "지출 내역을 불러오지 못했어요.\n잠시 후 다시 시도해주세요.";

interface LoadErrorProps {
  message: string;
  /** 다시 불러오기. 끝날 때까지 버튼을 잠근다 */
  onRetry: () => Promise<unknown> | void;
}

// 데이터를 불러오지 못했을 때 빈 상태 대신 보여준다.
// 빈 결과로 보고 /setup 같은 다른 화면으로 보내면 여행이 중복으로 생길 수 있다 (docs/qa/2026-12-02-fix-plan.md E1)
export default function LoadError({ message, onRetry }: LoadErrorProps) {
  const [retrying, setRetrying] = useState(false);

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-6 px-6">
      <div className="flex flex-col items-center gap-2 text-center">
        <CircleAlertInfo />
        <p className="whitespace-pre-line text-body-m leading-default text-gray-50">{message}</p>
      </div>
      <div className="w-50">
        <Button
          label={retrying ? "불러오는 중..." : "다시 시도"}
          size="M"
          variant="secondary"
          disabled={retrying}
          onClick={handleRetry}
        />
      </div>
    </div>
  );
}
