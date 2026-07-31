import { AiExecutionDetail } from "@/components/ai/ai-execution-detail";

const AiExecutionPage = async ({
  params,
}: {
  readonly params: Promise<{ readonly id: string }>;
}): Promise<React.JSX.Element> => {
  const { id } = await params;
  return <AiExecutionDetail id={id} />;
};

export default AiExecutionPage;
