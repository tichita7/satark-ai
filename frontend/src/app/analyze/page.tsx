"use client";

import { useRouter } from "next/navigation";
import { AnalyzeWorkspaceView } from "@/components/AnalyzeWorkspaceView";

export default function AnalyzePage() {
  const router = useRouter();
  return <AnalyzeWorkspaceView onNavigate={(href) => router.push(href)} />;
}
