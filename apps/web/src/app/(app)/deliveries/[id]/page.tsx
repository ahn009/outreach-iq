import { DeliveryDetail } from "@/components/delivery/delivery-detail";

const DeliveryDetailPage = async ({
  params,
}: {
  readonly params: Promise<{ readonly id: string }>;
}): Promise<React.JSX.Element> => {
  const { id } = await params;
  return <DeliveryDetail deliveryId={id} />;
};

export default DeliveryDetailPage;
