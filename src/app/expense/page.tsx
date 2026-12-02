"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Header from "@/components/ui/Header";
import CalendarModal from "@/components/ui/CalendarModal";
import ExchangeDropdown from "@/components/ui/ExchangeDropdown";
import DeleteConfirmModal from "@/components/ui/DeleteConfirmModal";
import LoadingScreen from "@/components/ui/LoadingScreen";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { readGuestData } from "@/lib/data/local-repo";
import { useTrip } from "@/contexts/TripContext";
import { type Currency } from "@/lib/constants/currency";
import CategoryIcon from "@/components/ui/CategoryIcon";
import { useKeyboardInset } from "@/hooks/useKeyboardInset";
import { useRepository } from "@/hooks/useRepository";

type Tab = "expense" | "budget";
type PaymentMethod = "card" | "cash";

const CATEGORIES = [
  { id: "accommodation", label: "숙소" },
  { id: "food", label: "식비" },
  { id: "transport", label: "교통" },
  { id: "activity", label: "액티비티" },
  { id: "shopping", label: "쇼핑" },
  { id: "etc", label: "기타" },
] as const;

// ── 유틸 ──────────────────────────────────────────────────────────────────────

function formatNumber(raw: string) {
  const digits = raw.replace(/\D/g, "");
  return digits ? Number(digits).toLocaleString("ko-KR") : "";
}

function padNumber(value: number) {
  return String(value).padStart(2, "0");
}

function parseDateValue(value: string) {
  const matched = value.match(/^(\d{4})\.(\d{2})\.(\d{2})$/);
  if (!matched) return null;
  return { year: Number(matched[1]), month: Number(matched[2]), day: Number(matched[3]) };
}

function parseIsoDateValue(value: string | null | undefined) {
  if (!value) return null;
  const matched = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!matched) return null;
  return { year: Number(matched[1]), month: Number(matched[2]), day: Number(matched[3]) };
}

function normalizeDate(value: string) {
  return value.replace(/\./g, "-");
}

// ── Suspense 래퍼 ─────────────────────────────────────────────────────────────

export default function ExpensePage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <ExpensePageContent />
    </Suspense>
  );
}

// ── 본문 ─────────────────────────────────────────────────────────────────────

function ExpensePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const expenseId = searchParams.get("expenseId");
  // 돌아갈 화면. 앱 안 경로만 받는다 (외부 주소로 보내지 않게)
  const fromParam = searchParams.get("from");
  const from = fromParam && fromParam.startsWith("/") && !fromParam.startsWith("//") ? fromParam : "/home";
  const isEditMode = !!expenseId;

  const { user, loading: authLoading } = useAuth();
  const { trip: cachedTrip, trips, loading: tripLoading, refresh: refreshTrip } = useTrip();
  const repository = useRepository();

  const [tab, setTab] = useState<Tab>("expense");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("card");
  const [currency, setCurrency] = useState<Currency | null>(null);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<string>("");
  const [date, setDate] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarKey, setCalendarKey] = useState(0);
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [tripId, setTripId] = useState<string | null>(null);
  // 수정 모드: 이 지출이 속한 여행. 홈 여행과 다를 수 있다 (지난·예정 여행의 지출)
  const [expenseTripId, setExpenseTripId] = useState<string | null>(null);
  const [currentBudget, setCurrentBudget] = useState<number>(0);
  const currencyRef = useRef<HTMLDivElement>(null);
  const keyboardInset = useKeyboardInset();

  // 통화 드롭다운 외부 클릭 닫기
  useEffect(() => {
    if (!currencyOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (currencyRef.current && !currencyRef.current.contains(event.target as Node)) {
        setCurrencyOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setCurrencyOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [currencyOpen]);

  // Auth/Trip 준비 후 tripId·통화 설정
  useEffect(() => {
    if (authLoading || tripLoading) return;
    if (cachedTrip) {
      setTripId(cachedTrip.id);
      setCurrentBudget(cachedTrip.total_budget ?? 0);
      if (!currency) setCurrency((cachedTrip.currency as Currency) ?? "KRW");
    } else {
      if (!currency) setCurrency("KRW");
    }
  }, [authLoading, tripLoading, cachedTrip]);

  // 수정 모드: expenseId로 데이터 조회 후 폼 채우기
  useEffect(() => {
    if (!expenseId) return;

    // 1. 게스트: localStorage에서 조회 (즉시)
    if (!user) {
      const found = readGuestData().expenses.find((e) => e.id === expenseId);
      if (found) {
        setExpenseTripId(found.trip_id);
        setAmount(found.amount.toLocaleString("ko-KR"));
        setCurrency(found.currency as Currency);
        setCategory(found.category);
        setPaymentMethod((found.payment_method as PaymentMethod) ?? "card");
        setDate(found.expense_date.replace(/-/g, "."));
        setDescription(found.description ?? "");
      }
      return;
    }

    // 2. Supabase 지출 (비동기, 로그인 후)
    if (authLoading) return;
    supabase
      .from("expenses")
      .select("*")
      .eq("id", expenseId)
      .single()
      .then(({ data, error }) => {
        if (!error && data) {
          setExpenseTripId(data.trip_id);
          setAmount(data.amount.toLocaleString("ko-KR"));
          setCurrency(data.currency as Currency);
          setCategory(data.category);
          setPaymentMethod(data.payment_method ?? "card");
          setDate(data.expense_date.replace(/-/g, "."));
          setDescription(data.description ?? "");
        }
      });
  }, [expenseId, authLoading, user]);

  const rawAmount = amount.replace(/,/g, "");
  const isExpenseValid = !!rawAmount && !!paymentMethod && !!date;
  const isBudgetValid = !!rawAmount && !!date;
  // 날짜 선택 범위: 수정 모드는 지출이 속한 여행 기간, 등록 모드는 홈 여행 기간
  const dateRangeTrip =
    (isEditMode ? trips.find((t) => t.id === expenseTripId) : null) ?? cachedTrip;
  const tripStartDate = parseIsoDateValue(dateRangeTrip?.start_date);
  const tripEndDate = parseIsoDateValue(dateRangeTrip?.end_date);

  async function handleSubmit() {
    if (!isEditMode && !tripId) return;
    setSubmitting(true);

    try {
      // ── 수정 모드 ──────────────────────────────────────────────────────────
      if (isEditMode && expenseId) {
        if (!repository) throw new Error("저장소를 초기화하지 못했습니다.");
        await repository.updateExpense(expenseId, {
          amount: Number(rawAmount),
          currency: currency ?? "KRW",
          category: category || "etc",
          payment_method: paymentMethod,
          expense_date: normalizeDate(date),
          description: description || null,
        });
        await refreshTrip();
        router.replace(from);
        return;
      }

      // ── 등록 모드 ──────────────────────────────────────────────────────────
      if (!repository) throw new Error("저장소를 초기화하지 못했습니다.");
      if (tab === "expense") {
        await repository.createExpense({
          trip_id: tripId!,
          amount: Number(rawAmount),
          currency: currency ?? "KRW",
          category: category || "etc",
          payment_method: paymentMethod,
          expense_date: normalizeDate(date),
          description: description || null,
        });
        await refreshTrip();
      } else {
        const addedAmount = Number(rawAmount);
        await repository.updateTrip(tripId!, { total_budget: currentBudget + addedAmount });
        refreshTrip();
      }
      router.replace("/home?toast=expense");
    } catch (err) {
      console.error(err);
      alert("저장에 실패했습니다. 다시 시도해주세요.");
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!expenseId) return;
    setSubmitting(true);
    try {
      if (!repository) throw new Error("저장소를 초기화하지 못했습니다.");
      await repository.deleteExpense(expenseId);
      await refreshTrip();
      router.replace(from);
    } catch (err) {
      console.error(err);
      alert("삭제에 실패했습니다. 다시 시도해주세요.");
      setSubmitting(false);
      setDeleteOpen(false);
    }
  }

  return (
    <div className="relative flex min-h-screen-safe flex-col bg-white">
      <Header
        // 바로 들어온 경우(기록 없음)에도 들어온 화면(기본 홈)으로 가도록 back 대신 replace
        onBack={() => router.replace(from)}
        title={isEditMode ? "경비 수정" : "경비 등록"}
        onClose={() => router.replace(from)}
      />

      {/* 탭 — 수정 모드에서는 숨김 */}
      {!isEditMode && (
        <div className="mx-auto mt-0 flex w-[343px] gap-[5px] rounded-xl bg-gray-5 p-2">
          <button
            onClick={() => setTab("expense")}
            className={`flex flex-1 items-center justify-center rounded-[10px] py-2 text-body-m font-bold transition-colors ${
              tab === "expense" ? "bg-green-10 text-green-70" : "bg-gray-5 text-gray-60"
            }`}
          >
            지출 추가
          </button>
          <button
            onClick={() => setTab("budget")}
            className={`flex flex-1 items-center justify-center rounded-[10px] py-2 text-body-m font-bold transition-colors ${
              tab === "budget" ? "bg-green-10 text-green-70" : "bg-gray-5 text-gray-60"
            }`}
          >
            예산 추가
          </button>
        </div>
      )}

      {/* 금액 입력 */}
      <div className="mx-auto mt-3 flex w-[343px] items-center justify-between rounded-[15px] bg-gray-5 px-4 py-5">
        <ExchangeDropdown value={currency ?? "KRW"} onChange={setCurrency} />
        <input
          type="text"
          inputMode="numeric"
          value={amount}
          onChange={(e) => setAmount(formatNumber(e.target.value))}
          placeholder="0"
          className="bg-transparent text-right text-title-xl font-bold text-black opacity-90 outline-none placeholder:text-gray-30 w-36"
        />
      </div>

      {/* 폼 */}
      <div className="mx-auto mt-6 flex w-[343px] flex-col gap-6 pb-32">
        {/* 결제 수단 */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1">
            <span className="text-body-l font-bold text-black">결제 수단</span>
            <span className="text-caption-s text-danger-50">*</span>
          </div>
          <div className="flex gap-2">
            {(["card", "cash"] as const).map((method) => (
              <button
                key={method}
                onClick={() => setPaymentMethod(method)}
                className={`flex flex-1 items-center justify-center rounded-[8px] py-2 text-body-m font-bold transition-colors ${
                  paymentMethod === method ? "bg-green-50 text-white" : "bg-gray-20 text-gray-70"
                }`}
              >
                {method === "card" ? "카드" : "현금"}
              </button>
            ))}
          </div>
        </div>

        {/* 카테고리 — 지출 탭 또는 수정 모드 */}
        {(tab === "expense" || isEditMode) && (
          <div className="flex flex-col gap-2">
            <span className="text-body-l font-bold text-black">카테고리</span>
            <div className="flex items-center justify-between">
              {CATEGORIES.map((cat) => (
                <div key={cat.id} className="flex flex-col items-center gap-2">
                  <button
                    onClick={() => setCategory(cat.id)}
                    className={`flex size-12 items-center justify-center rounded-xl transition-all ${
                      category === cat.id
                        ? "border-[2.2px] border-green-50 bg-green-0"
                        : "bg-gray-10"
                    }`}
                  >
                    <CategoryIcon category={cat.id} size={20} />
                  </button>
                  <span
                    className={`text-body-s ${
                      category === cat.id ? "font-bold text-black" : "font-normal text-black"
                    }`}
                  >
                    {cat.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 날짜 */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1">
            <span className="text-body-l font-bold text-black">
              {tab === "expense" || isEditMode ? "지출 날짜" : "여행 날짜"}
            </span>
            <span className="text-caption-s text-danger-50">*</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setCalendarKey((k) => k + 1);
              setCalendarOpen(true);
            }}
            className="flex w-full items-center justify-between rounded-xl bg-gray-5 px-3 py-3 text-left"
            aria-label="날짜 선택 열기"
          >
            <span
              className={`text-sm ${date ? "font-medium text-gray-90" : "text-gray-50"}`}
            >
              {date || "날짜"}
            </span>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <rect
                x="1.5" y="2.5" width="13" height="12" rx="2"
                stroke="var(--color-gray-50)" strokeWidth="1.5"
              />
              <path
                d="M5 1V4M11 1V4M1.5 6.5H14.5"
                stroke="var(--color-gray-50)" strokeWidth="1.5" strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        {/* 내용 */}
        <div className="flex flex-col gap-2">
          <span className="text-body-l font-bold text-black">
            {tab === "expense" || isEditMode ? "지출 내용" : "추가 내용"}
          </span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="내용을 입력해 주세요"
            rows={4}
            className="h-[98px] w-full resize-none rounded-xl border border-gray-30 bg-white px-4 py-2 text-base text-gray-90 outline-none placeholder:text-gray-50"
          />
        </div>
      </div>

      {/* 하단 버튼 */}
      <div
        className="fixed bottom-0 left-1/2 w-full -translate-x-1/2 bg-white px-4 pb-4 pt-7 max-w-[390px]"
        style={{ bottom: keyboardInset }}
      >
        {/* 추가하기 / 수정하기 */}
        <button
          onClick={handleSubmit}
          disabled={
            submitting ||
            (tab === "expense" || isEditMode ? !isExpenseValid : !isBudgetValid)
          }
          className="flex h-14 w-full items-center justify-center rounded-xl bg-green-50 text-body-l font-bold text-white opacity-50 disabled:opacity-50 enabled:opacity-100 transition-opacity"
        >
          {isEditMode ? "수정하기" : "추가하기"}
        </button>

        {/* 삭제하기 — 수정 모드에서만 표시 */}
        {isEditMode && (
          <button
            onClick={() => setDeleteOpen(true)}
            disabled={submitting}
            className="mt-3 flex h-14 w-full items-center justify-center rounded-16 border border-danger-50 text-body-l font-bold text-danger-50 disabled:opacity-50"
          >
            삭제하기
          </button>
        )}
      </div>

      {/* 삭제 확인 모달 */}
      <DeleteConfirmModal
        open={deleteOpen}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
      />

      <CalendarModal
        // 열 때마다 현재 날짜·여행 기간으로 다시 그린다 (CalendarModal은 첫 마운트 때만 초기값을 읽는다)
        key={calendarKey}
        open={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        singleDate={true}
        initialDeparture={parseDateValue(date)}
        initialArrival={null}
        minDate={tripStartDate}
        maxDate={tripEndDate}
        onSelect={(departure) => {
          const formattedDate = `${departure.year}.${padNumber(departure.month)}.${padNumber(departure.day)}`;
          setDate(formattedDate);
          setCalendarOpen(false);
        }}
      />
    </div>
  );
}
