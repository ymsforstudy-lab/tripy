"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import BottomNav from "@/components/ui/BottomNav";
import { useAuth } from "@/contexts/AuthContext";
import { useTrip } from "@/contexts/TripContext";
import { useRepository } from "@/hooks/useRepository";
import HomeHeader from "@/components/ui/HomeHeader";
import BudgetCard from "@/components/ui/BudgetCard";
import HomeFilter from "@/components/ui/HomeFilter";
import FilterCategory from "@/components/ui/FilterCategory";
import { getCurrencyUnit } from "@/lib/constants/currency";
import CategoryIcon from "@/components/ui/CategoryIcon";
import FAB from "@/components/ui/FAB";
import CircleAlertInfo from "@/components/ui/CircleAlertInfo";
import LoadingScreen from "@/components/ui/LoadingScreen";
import Toast from "@/components/ui/Toast";
import Button from "@/components/ui/Button";
import TripyCharacter from "@/components/ui/TripyCharacter";
import { useExchangeRates } from "@/hooks/useExchangeRates";
import { convertExpensesToBaseCurrency, FALLBACK_RATES } from "@/lib/exchange-rates";
import type { Expense } from "@/lib/data/types";
import { nightsBetween } from "@/lib/data/dates";
import LoadError, { EXPENSE_LOAD_ERROR, TRIP_LOAD_ERROR } from "../_components/LoadError";

const CATEGORY_LABEL: Record<string, string> = {
  accommodation: "숙소",
  food: "식비",
  transport: "교통",
  activity: "액티비티",
  shopping: "쇼핑",
  etc: "기타",
};

function formatAmount(amount: number) {
  return amount.toLocaleString("ko-KR");
}

function formatDate(dateStr: string) {
  // new Date("YYYY-MM-DD")는 UTC 자정으로 읽혀 미주 시간대에서 하루 전으로 보인다. 로컬 날짜로 만든다
  const [year, month0, date] = dateStr.split("-").map(Number);
  const d = new Date(year, month0 - 1, date);
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const dayNames = ["일", "월", "화", "수", "목", "금", "토"];
  const dayName = dayNames[d.getDay()];
  return `${month}.${day} (${dayName})`;
}

export default function HomePage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <HomePageContent />
    </Suspense>
  );
}

function HomePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { loading: authLoading } = useAuth();
  const { trip: cachedTrip, trips, loading: tripLoading, error: tripError, refresh: refreshTrip } = useTrip();
  const repository = useRepository();
  const { rates } = useExchangeRates();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [expenseError, setExpenseError] = useState(false);
  // 다시 시도할 때 올려서 지출을 다시 불러온다
  const [expenseReload, setExpenseReload] = useState(0);
  // 지출 등록 후 /home?toast=expense로 들어오면 한 번 띄운다
  const [toastVisible, setToastVisible] = useState(() => searchParams.get("toast") === "expense");

  useEffect(() => {
    if (searchParams.get("toast") !== "expense") return;
    refreshTrip();
    // 쿼리를 지워 새로고침·탭 복귀 때 토스트가 다시 뜨지 않게 한다
    router.replace("/home", { scroll: false });
  }, [searchParams, refreshTrip, router]);

  useEffect(() => {
    if (!toastVisible) return;
    const timer = setTimeout(() => setToastVisible(false), 3000);
    return () => clearTimeout(timer);
  }, [toastVisible]);

  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

  useEffect(() => {
    if (authLoading || tripLoading || !repository) return;

    if (!cachedTrip) {
      // 여행이 아예 없으면 04로 보낸다. 지난 여행만 있으면 아래 빈 상태를 보여준다
      // 조회 실패는 "여행 없음"이 아니므로 보내지 않는다 (여행 중복 생성 방지)
      if (trips.length === 0 && !tripError) router.replace("/setup");
      return;
    }

    let cancelled = false;
    async function fetchExpenses() {
      try {
        const data = await repository!.listExpenses(cachedTrip!.id);
        if (cancelled) return;
        setExpenses(data);
        setExpenseError(false);
      } catch (err) {
        console.error("지출 내역 조회 실패:", err);
        if (cancelled) return;
        // 빈 목록으로 보이면 지출이 사라진 것처럼 보이고 예산도 0원 기준으로 계산된다
        setExpenseError(true);
      }
      setLoading(false);
    }

    fetchExpenses();
    return () => {
      cancelled = true;
    };
  }, [authLoading, tripLoading, repository, cachedTrip, trips.length, tripError, router, expenseReload]);

  const filteredExpenses =
    selectedCategories.length > 0
      ? expenses.filter((e) => selectedCategories.includes(e.category))
      : expenses;

  const trip = cachedTrip;
  const nights = trip ? nightsBetween(trip.start_date, trip.end_date) : 0;

  const now = new Date();
  const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const baseCurrency = trip?.currency ?? "KRW";
  const effectiveRates = rates ?? FALLBACK_RATES;

  const todaySpent = convertExpensesToBaseCurrency(
    expenses.filter((e) => e.expense_date === localToday),
    baseCurrency,
    effectiveRates
  );

  const totalSpent = convertExpensesToBaseCurrency(expenses, baseCurrency, effectiveRates);
  const totalBudget = trip?.total_budget ?? 0;
  const remaining = totalBudget - totalSpent;
  const progressRatio = totalBudget > 0 ? totalSpent / totalBudget : 0;

  const tripDateStr = trip
    ? `${trip.start_date.replace(/-/g, ".")} ~ ${trip.end_date.replace(/-/g, ".")}`
    : "";
  // 확인 시트와 같게 "3박4일"로 붙여 쓴다 (docs/flow-v2.md, 2026-12-02 결정)
  const nightsLabel = !trip ? "" : nights === 0 ? "당일치기" : `${nights}박${nights + 1}일`;
  const tripName = trip?.title ?? "";

  // 여행·지출을 불러오지 못하면 빈 상태나 0원 대신 에러를 보여준다
  const loadErrorMessage =
    !authLoading && !tripLoading && tripError
      ? TRIP_LOAD_ERROR
      : !loading && expenseError
        ? EXPENSE_LOAD_ERROR
        : null;
  if (loadErrorMessage) {
    return (
      <div className="relative flex min-h-screen-safe w-full flex-col bg-white pb-[84px]">
        <HomeHeader />
        <LoadError
          message={loadErrorMessage}
          onRetry={
            loadErrorMessage === TRIP_LOAD_ERROR
              ? refreshTrip
              : () => {
                  setLoading(true);
                  setExpenseReload((n) => n + 1);
                }
          }
        />
        <BottomNav />
      </div>
    );
  }

  // 지난 여행만 있는 사용자: 진행 중·예정 여행이 없으므로 새 여행 등록을 유도한다
  // 디자인: Figma 「Tripy 2.0 · 홈 빈 상태 시안」 A안 (2026-11-11 확정)
  if (!authLoading && !tripLoading && !cachedTrip && trips.length > 0) {
    return (
      <div className="relative flex min-h-screen-safe w-full flex-col bg-white pb-[84px]">
        <HomeHeader />
        <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6">
          <TripyCharacter variant={6} />
          <div className="flex flex-col items-center gap-2 text-center">
            <h1 className="text-title-m font-bold leading-default text-gray-90">
              다음 여행, 어디로 떠나볼까요?
            </h1>
            <p className="text-body-m leading-default text-gray-50">
              진행 중이거나 예정된 여행이 없어요.
              <br />
              새 여행을 등록하고 예산을 관리해 보세요.
            </p>
          </div>
          <div className="w-50">
            <Button
              label="새 여행 등록하기"
              size="M"
              icon={
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M12 5V19M5 12H19" stroke="var(--color-gray-white)" strokeWidth="2" strokeLinecap="round" />
                </svg>
              }
              onClick={() => router.push("/setup")}
            />
          </div>
        </div>
        <BottomNav />
      </div>
    );
  }

  if (loading || authLoading || tripLoading) {
    return <LoadingScreen />;
  }

  return (
    <div className="relative flex min-h-screen-safe w-full flex-col bg-white pb-[84px]">
      <HomeHeader />

      <BudgetCard
        tripName={tripName}
        tripDateStr={tripDateStr}
        nightsLabel={nightsLabel}
        todaySpent={todaySpent}
        remaining={remaining}
        totalBudget={totalBudget}
        progressRatio={progressRatio}
        currency={trip?.currency}
      />

      {/* 구분선 */}
      <div className="mt-6 h-2 w-full border-t border-gray-30 bg-gray-10" />

      {/* 지출 내역 */}
      <div className="relative flex flex-col gap-1.5 px-4 pt-6 pb-20">
        <HomeFilter onFilterClick={() => setIsFilterOpen(!isFilterOpen)} />

        {isFilterOpen && (
          <FilterCategory
            selectedCategories={selectedCategories}
            onToggle={(id) => {
              setSelectedCategories((prev) =>
                prev.includes(id)
                  ? prev.filter((c) => c !== id)
                  : [...prev, id]
              );
            }}
            onClose={() => setIsFilterOpen(false)}
          />
        )}

        {filteredExpenses.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-16">
            <CircleAlertInfo />
            <span className="text-body-m text-gray-50">
              {/* 필터 때문에 비었으면 지출이 없는 것처럼 보이지 않게 문구를 나눈다 */}
              {expenses.length > 0 ? "선택한 카테고리의 지출이 없어요." : "아직 등록된 지출 내역이 없어요."}
            </span>
          </div>
        ) : (
          <div className="mt-2 flex flex-col gap-2">
            {filteredExpenses.map((expense) => (
              <div
                key={expense.id}
                className="flex items-center gap-4 overflow-hidden rounded-16 bg-white px-2.5 py-3"
                onClick={() => router.push(`/expense?expenseId=${expense.id}&from=/home`)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === "Enter") router.push(`/expense?expenseId=${expense.id}&from=/home`); }}
              >
                <div className="flex flex-1 items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-8 bg-info-5">
                    <CategoryIcon category={expense.category} size={20} />
                  </div>
                  <div className="flex flex-col leading-default">
                    <span className="text-body-m font-bold text-gray-90">
                      {CATEGORY_LABEL[expense.category] ?? expense.category}
                    </span>
                    <span className="text-body-s text-gray-50">
                      {formatDate(expense.expense_date)}
                    </span>
                  </div>
                </div>
                <span className="text-body-m font-medium text-gray-90">
                  {/* 여행 통화가 아니라 지출을 등록한 통화로 표시한다 */}
                  -{formatAmount(expense.amount)}{getCurrencyUnit(expense.currency)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <FAB href="/expense" tooltipText="경비를 등록해 볼까요?" />

      <Toast message="경비 등록이 완료되었습니다." visible={toastVisible} />

      <BottomNav />
    </div>
  );
}
