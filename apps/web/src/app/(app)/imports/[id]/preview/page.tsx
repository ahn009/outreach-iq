import { ImportReport } from "@/components/leads/import-report";

const ImportPreviewPage = async ({
  params,
}: {
  readonly params: Promise<{ readonly id: string }>;
}) => {
  const { id } = await params;
  return <ImportReport id={id} />;
};

export default ImportPreviewPage;
