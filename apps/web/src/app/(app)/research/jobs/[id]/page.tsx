import { ResearchJobDetail } from "@/components/research/research-job-detail";

const ResearchJobPage = async ({
  params,
}: {
  readonly params: Promise<{ readonly id: string }>;
}): Promise<React.JSX.Element> => {
  const { id } = await params;
  return <ResearchJobDetail id={id} />;
};

export default ResearchJobPage;
