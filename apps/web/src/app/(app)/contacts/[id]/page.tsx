import { LeadDetail } from "@/components/leads/lead-detail";

const ContactDetailPage = async ({
  params,
}: {
  readonly params: Promise<{ readonly id: string }>;
}): Promise<React.JSX.Element> => {
  const { id } = await params;
  return <LeadDetail id={id} mode="contact" />;
};

export default ContactDetailPage;
