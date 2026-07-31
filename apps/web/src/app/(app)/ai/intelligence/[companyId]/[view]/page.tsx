import { notFound } from "next/navigation";

import {
  BusinessIntelligenceArtifact,
  type IntelligenceView,
} from "@/components/ai/business-intelligence-artifact";

const supportedViews = new Set<string>([
  "company-profile",
  "pain-points",
  "opportunities",
  "offers",
  "strategy",
  "persona",
  "communication-style",
]);

const IntelligenceArtifactPage = async ({
  params,
}: {
  readonly params: Promise<{
    readonly companyId: string;
    readonly view: string;
  }>;
}): Promise<React.JSX.Element> => {
  const { companyId, view } = await params;
  if (!supportedViews.has(view)) notFound();
  return (
    <BusinessIntelligenceArtifact
      companyId={companyId}
      view={view as IntelligenceView}
    />
  );
};

export default IntelligenceArtifactPage;
