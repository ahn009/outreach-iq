import { LeadDetail } from "@/components/leads/lead-detail";

const CompanyDetailPage = async ({
  params,
}: {
  readonly params: Promise<{ readonly id: string }>;
}): Promise<React.JSX.Element> => {
  const { id } = await params;
  return <LeadDetail id={id} mode="company" />;
};

export default CompanyDetailPage;
