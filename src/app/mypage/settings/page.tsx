"use client";

import { useRouter } from "next/navigation";
import Header from "@/components/ui/Header";

const PRIVACY_POLICY_URL =
  "https://tulip-homegrown-8f7.notion.site/36de275303578051ae43da64326a72be";

const TERMS_OF_SERVICE_URL =
  "https://tulip-homegrown-8f7.notion.site/423e275303578015b8face3d2c663bf6";

const SECTION_1 = [
  { label: "공지사항" },
  { label: "이용안내" },
];

const SECTION_2 = [
  { label: "이용약관", href: TERMS_OF_SERVICE_URL },
  { label: "개인정보 처리방침", href: PRIVACY_POLICY_URL },
  { label: "피드백 남기기", href: "https://forms.gle/x7gJpfYKPWLxfT7A8" },
  { label: "트리피 메일 문의", href: "mailto:ymsforstudy@gmail.com" },
  { label: "탈퇴하기", href: "/mypage/delete-account" },
];

export default function SettingsPage() {
  const router = useRouter();

  return (
    <div className="relative flex min-h-screen-safe flex-col bg-white">
      <Header title="설정" onBack={() => router.back()} />

      <div className="flex flex-col">
        {SECTION_1.map((item) => (
          <button
            key={item.label}
            type="button"
            className="flex w-full items-center p-4 text-left text-body-m font-medium leading-default text-black"
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-7 h-2 border-t border-gray-30 bg-gray-10" />

      <div className="mt-7 flex flex-col">
        {SECTION_2.map((item) =>
          item.href?.startsWith("mailto:") ? (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                const iframe = document.createElement("iframe");
                iframe.style.display = "none";
                iframe.src = item.href!;
                document.body.appendChild(iframe);
                setTimeout(() => document.body.removeChild(iframe), 1000);
              }}
              className="flex w-full items-center px-4 py-3 text-left text-body-m font-medium leading-default text-gray-70"
            >
              {item.label}
            </button>
          ) : item.href?.startsWith("http") ? (
            <a
              key={item.label}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center px-4 py-3 text-left text-body-m font-medium leading-default text-gray-70"
            >
              {item.label}
            </a>
          ) : item.href ? (
            <button
              key={item.label}
              type="button"
              onClick={() => router.push(item.href!)}
              className="flex w-full items-center px-4 py-3 text-left text-body-m font-medium leading-default text-gray-70"
            >
              {item.label}
            </button>
          ) : (
            <button
              key={item.label}
              type="button"
              className="flex w-full items-center px-4 py-3 text-left text-body-m font-medium leading-default text-gray-70"
            >
              {item.label}
            </button>
          )
        )}
      </div>
    </div>
  );
}
