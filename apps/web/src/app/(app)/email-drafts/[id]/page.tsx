import { EmailDraftDetail } from "@/components/ai/email-draft-detail";

const EmailDraftDetailPage = async ({
  params,
}: {
  readonly params: Promise<{ readonly id: string }>;
}): Promise<React.JSX.Element> => {
  const { id } = await params;
  return <EmailDraftDetail draftId={id} />;
};

export default EmailDraftDetailPage;
