import { ResearchRecordViewer } from "@/components/research/research-record-viewer";

const SourcePage = async ({
  params,
}: {
  readonly params: Promise<{ readonly id: string }>;
}): Promise<React.JSX.Element> => {
  const { id } = await params;
  return <ResearchRecordViewer id={id} kind="source" />;
};

export default SourcePage;
