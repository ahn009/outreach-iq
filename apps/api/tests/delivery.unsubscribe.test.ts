import { createHash } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import { DeliveryStateMachine } from "../src/modules/delivery/delivery-state-machine.js";
import type { SuppressionService } from "../src/modules/delivery/suppression.service.js";
import { UnsubscribeService } from "../src/modules/delivery/unsubscribe.service.js";

describe("one-click unsubscribe service", () => {
  it("creates suppression and cancels an unsent delivery atomically", async () => {
    const token = "a".repeat(43);
    const message = {
      deliveryId: crypto.randomUUID(),
      organizationId: crypto.randomUUID(),
      recipientEmail: "recipient@example.test",
      unsubscribeTokenHash: createHash("sha256")
        .update(token, "utf8")
        .digest("hex"),
      workspaceId: crypto.randomUUID(),
    };
    const delivery = {
      id: message.deliveryId,
      status: "pending",
      version: 1,
    };
    const deliveryRepositories = {
      deliveries: {
        findById: vi.fn().mockResolvedValue(delivery),
        updateProjection: vi
          .fn()
          .mockResolvedValue({ ...delivery, status: "cancelled", version: 2 }),
      },
      events: { append: vi.fn().mockResolvedValue({}) },
      messages: {
        findByDeliveryId: vi.fn().mockResolvedValue(message),
      },
      suppressions: {},
    };
    const repositories = {
      messages: {
        findByUnsubscribeTokenHash: vi.fn().mockResolvedValue(message),
      },
    };
    const unitOfWork = {
      execute: vi.fn(
        (_scope: unknown, work: (repositories: unknown) => Promise<unknown>) =>
          work({
            delivery: deliveryRepositories,
          }),
      ),
    };
    const suppressions = {
      add: vi.fn().mockResolvedValue({ id: crypto.randomUUID() }),
      findActiveWorkspace: vi.fn().mockResolvedValue(null),
    };
    const service = new UnsubscribeService(
      repositories as never,
      unitOfWork as never,
      suppressions as unknown as SuppressionService,
      new DeliveryStateMachine(),
      () => new Date("2026-07-31T00:00:00.000Z"),
    );

    await expect(service.unsubscribe(token)).resolves.toEqual({
      accepted: true,
      changed: true,
    });
    expect(suppressions.add).toHaveBeenCalledOnce();
    expect(
      deliveryRepositories.deliveries.updateProjection,
    ).toHaveBeenCalledWith(
      {
        organizationId: message.organizationId,
        workspaceId: message.workspaceId,
      },
      delivery.id,
      1,
      {
        cancelledAt: new Date("2026-07-31T00:00:00.000Z"),
        status: "cancelled",
      },
    );
    expect(deliveryRepositories.events.append).toHaveBeenCalledOnce();
  });

  it("returns a generic accepted result for invalid tokens", async () => {
    const service = new UnsubscribeService(
      {
        messages: {
          findByUnsubscribeTokenHash: vi.fn().mockResolvedValue(null),
        },
      } as never,
      {} as never,
      {} as never,
      new DeliveryStateMachine(),
    );
    await expect(service.unsubscribe("b".repeat(43))).resolves.toEqual({
      accepted: true,
      changed: false,
    });
  });
});
