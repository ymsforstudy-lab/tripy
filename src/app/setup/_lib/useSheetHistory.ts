"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

/**
 * 06 확인 시트를 브라우저 기록 한 칸으로 다룬다 (docs/flow-v2.md §5 「04 뒤로가기」, QA E11).
 * 시트를 열 때 같은 주소로 기록을 하나 넣어, 브라우저·안드로이드 뒤로가기가 /setup을 떠나지 않고 시트만 닫게 한다.
 * 공용 Modal은 ui 정리 중이라 건드리지 않고 이 화면에서만 처리한다.
 *
 * @param keepOpenRef true인 동안(저장 중) 뒤로가기로 시트를 닫지 않는다
 */
export function useSheetHistory(keepOpenRef: RefObject<boolean>) {
  const [open, setOpen] = useState(false);
  // 시트용 기록이 쌓여 있는지
  const pushedRef = useRef(false);
  // 시트용 기록을 지운 뒤 할 일 (저장 성공 후 이동)
  const afterPopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const onPopState = () => {
      if (!pushedRef.current) return;
      pushedRef.current = false;

      const after = afterPopRef.current;
      if (after) {
        afterPopRef.current = null;
        after();
        return;
      }
      // 저장 중에는 닫지 않는다. 뒤로가기는 막을 수 없으므로 기록을 다시 넣어 시트를 유지한다
      if (keepOpenRef.current) {
        window.history.pushState(window.history.state, "");
        pushedRef.current = true;
        return;
      }
      setOpen(false);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [keepOpenRef]);

  const show = useCallback(() => {
    setOpen(true);
    if (pushedRef.current) return;
    // Next 라우터가 쓰는 state를 그대로 복사해 같은 화면 기록으로 넣는다
    window.history.pushState(window.history.state, "");
    pushedRef.current = true;
  }, []);

  /** `수정`·바깥 탭으로 닫기. 넣어 둔 기록도 지운다 */
  const hide = useCallback(() => {
    setOpen(false);
    if (pushedRef.current) window.history.back();
  }, []);

  /** 시트 기록을 지운 다음 이동한다. 그대로 replace하면 기록에 /setup이 한 칸 남아 뒤로가기로 돌아온다 */
  const leave = useCallback((navigate: () => void) => {
    if (!pushedRef.current) {
      navigate();
      return;
    }
    afterPopRef.current = navigate;
    window.history.back();
  }, []);

  return { open, show, hide, leave };
}
