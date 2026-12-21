"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AnalysisResultsView } from "@/components/AnalysisResultsView";

function AnalysisResultsRouteInner() {
  const searchParams = useSearchParams();
  const fixtureParam = searchParams.get("fixture") || searchParams.get("outcome");
  const historyIdParam = searchParams.get("historyId");
  return (
    <AnalysisResultsView
      fixtureParam={fixtureParam}
      historyIdParam={historyIdParam}
    />
  );
}

export default function AnalysisResultsPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-12 font-body text-body-md text-on-surface-variant">
          Loading analysis report...
        </div>
      }
    >
      <AnalysisResultsRouteInner />
    </Suspense>
  );
}
