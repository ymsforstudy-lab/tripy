"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import LoadingScreen from "@/components/ui/LoadingScreen";
import { useAuth } from "@/contexts/AuthContext";
import { useTrip } from "@/contexts/TripContext";
import { useRepository } from "@/hooks/useRepository";
import { RepositoryError } from "@/lib/data/repository";
import type { Trip } from "@/lib/data/types";
import SetupScreen from "./_components/SetupScreen";
import { EMPTY_TRIP_FORM, fromTrip } from "./_lib/tripForm";
import { useCanGoBack } from "./_lib/useCanGoBack";

// /setup            새 여행 등록 (createTrip)
// /setup?tripId=…   여행 정보 수정 (updateTrip). 진입점은 여행 상세(C 담당)가 연결한다
//   &from=/travels/… 저장 후 돌아갈 경로. 없으면 /home
export default function SetupPage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <SetupRoute />
    </Suspense>
  );
}

function SetupRoute() {
  const searchParams = useSearchParams();
  const tripId = searchParams.get("tripId");
  const from = searchParams.get("from");
  // 외부 주소로 보내지 않도록 앱 안 경로만 받는다
  const returnTo = from?.startsWith("/") && !from.startsWith("//") ? from : "/home";

  return tripId ? <EditTrip tripId={tripId} returnTo={returnTo} /> : <CreateTrip />;
}

const LOADING_MESSAGE = "로그인 상태를 확인하고 있어요. 잠시 후 다시 눌러주세요.";

function saveErrorMessage(e: unknown) {
  console.error("여행 저장 실패:", e);
  return e instanceof RepositoryError
    ? `${e.message} 잠시 후 다시 시도해주세요.`
    : "여행을 저장하지 못했어요. 잠시 후 다시 시도해주세요.";
}

function CreateTrip() {
  const router = useRouter();
  const { user } = useAuth();
  const { trips, refresh } = useTrip();
  const repo = useRepository();
  const canGoBack = useCanGoBack();

  // 앱 안 기록이 없으면(/·온보딩에서 replace로 들어옴, 주소 직접 입력) 뒤로가기가 앱 밖으로 나가므로 대신 보낼 곳.
  // 여행이 없는 로그인 사용자는 갈 곳이 없어 버튼을 숨긴다 (2026-12-02 결정, E10)
  const fallback = trips.length > 0 ? "/home" : !user ? "/onboarding" : null;
  const onBack = canGoBack
    ? () => router.back()
    : fallback
      ? () => router.replace(fallback)
      : undefined;

  return (
    <SetupScreen
      mode="create"
      initialForm={EMPTY_TRIP_FORM}
      onBack={onBack}
      onSave={async (input) => {
        // 로그인은 Supabase, 게스트는 localStorage 저장소. null은 인증 로딩 중일 때뿐이다
        if (!repo) return LOADING_MESSAGE;
        try {
          await repo.createTrip(input);
        } catch (e) {
          return saveErrorMessage(e);
        }
        await refresh();
        return null;
      }}
      onSaved={() => router.replace("/home")}
    />
  );
}

function EditTrip({ tripId, returnTo }: { tripId: string; returnTo: string }) {
  const router = useRouter();
  const { refresh } = useTrip();
  const repo = useRepository();
  const canGoBack = useCanGoBack();
  const [loaded, setLoaded] = useState<{ id: string; trip: Trip | null; error?: boolean } | null>(null);

  useEffect(() => {
    if (!repo) return;
    let cancelled = false;
    repo
      .getTrip(tripId)
      .then((trip) => {
        if (!cancelled) setLoaded({ id: tripId, trip });
      })
      .catch((e) => {
        console.error("여행 불러오기 실패:", e);
        if (!cancelled) setLoaded({ id: tripId, trip: null, error: true });
      });
    return () => {
      cancelled = true;
    };
  }, [repo, tripId]);

  // 인증 로딩 중(repo 없음)이거나, 다른 tripId로 바뀐 직후에는 이전 여행을 보여주지 않는다
  if (!loaded || loaded.id !== tripId) return <LoadingScreen />;
  if (loaded.error) return <Notice text="여행 정보를 불러오지 못했어요. 잠시 후 다시 시도해주세요." />;
  if (!loaded.trip) return <Notice text="여행을 찾을 수 없어요." />;

  return (
    <SetupScreen
      // 여행이 바뀌면 폼 상태를 새로 만든다
      key={loaded.trip.id}
      mode="edit"
      initialForm={fromTrip(loaded.trip)}
      // 기록이 없으면(주소 직접 입력 등) 저장 후 돌아갈 곳으로 보낸다
      onBack={canGoBack ? () => router.back() : () => router.replace(returnTo)}
      onSave={async (input) => {
        if (!repo) return LOADING_MESSAGE;
        try {
          // 수정 모드는 insert하지 않는다
          await repo.updateTrip(tripId, input);
        } catch (e) {
          return saveErrorMessage(e);
        }
        await refresh();
        return null;
      }}
      onSaved={() => router.replace(returnTo)}
    />
  );
}

function Notice({ text }: { text: string }) {
  return (
    <div className="flex min-h-screen-safe items-center justify-center bg-surface-default px-4">
      <p className="text-center text-body-m text-text-muted">{text}</p>
    </div>
  );
}
