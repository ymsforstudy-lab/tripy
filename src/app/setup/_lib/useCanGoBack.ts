"use client";

import { useSyncExternalStore } from "react";

// Navigation API(Chrome·Edge, 최신 Safari). entries에는 같은 출처(이 앱) 기록만 들어가므로
// canGoBack이 true면 뒤로가기로 앱 밖에 나가지 않는다.
type NavigationLike = EventTarget & { canGoBack: boolean };

function getNavigation(): NavigationLike | undefined {
  return (window as Window & { navigation?: NavigationLike }).navigation;
}

function subscribe(onChange: () => void) {
  const navigation = getNavigation();
  navigation?.addEventListener("currententrychange", onChange);
  return () => navigation?.removeEventListener("currententrychange", onChange);
}

/**
 * 앱 안에서 뒤로 갈 기록이 있는지.
 * `/`·온보딩은 replace로 /setup에 보내므로 첫 진입이면 false다 (docs/qa/2026-12-02-fix-plan.md E10).
 * Navigation API가 없는 브라우저는 알 수 없으므로 false로 보고 대체 경로를 쓴다.
 */
export function useCanGoBack(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => getNavigation()?.canGoBack ?? false,
    () => false,
  );
}
