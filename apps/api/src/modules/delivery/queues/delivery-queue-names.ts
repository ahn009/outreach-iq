export const deliveryQueueNames = {
  bounce: "sending-bounce-v1",
  deadLetter: "sending-dead-letter-v1",
  delivery: "sending-delivery-v1",
  reply: "sending-reply-v1",
  retry: "sending-retry-v1",
  tracking: "sending-tracking-v1",
  webhook: "sending-webhook-v1",
} as const;

export type DeliveryQueueName =
  (typeof deliveryQueueNames)[keyof typeof deliveryQueueNames];
