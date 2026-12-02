import { redirect } from "next/navigation";

// 1.x 국내 지역 선택 화면. 2.0은 /setup?tripId=...으로 통합 (docs/flow-v2.md §5)
export default async function LegacyEditRegionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // 11 상세의 수정 아이콘과 같게 저장 후 상세로 돌아간다 (docs/flow-v2.md §5)
  redirect(`/setup?tripId=${id}&from=${encodeURIComponent(`/travels/${id}`)}`);
}
