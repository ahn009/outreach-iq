import { randomInt } from "node:crypto";

import type { DeliveryScheduleMode } from "@outreach-iq/database";
import { DateTime, IANAZone } from "luxon";

import { ApplicationError } from "../../shared/errors/application-error.js";

const MAX_SCHEDULE_DAYS = 365;
const MAX_RANDOM_DELAY_SECONDS = 3_600;

export interface BusinessHoursPolicy {
  readonly endHour: number;
  readonly startHour: number;
  readonly weekdays: readonly number[];
}

export interface RandomDelayPolicy {
  readonly maximumSeconds: number;
  readonly minimumSeconds: number;
}

export interface DeliveryScheduleRequest {
  readonly businessHours?: BusinessHoursPolicy;
  readonly mode: DeliveryScheduleMode;
  readonly randomDelay?: RandomDelayPolicy;
  readonly requestedFor?: Date;
  readonly timezone: string;
}

export interface ResolvedDeliverySchedule {
  readonly mode: DeliveryScheduleMode;
  readonly policy: {
    readonly businessHours: BusinessHoursPolicy | null;
    readonly randomDelaySeconds: number;
    readonly requestedFor: string | null;
  };
  readonly scheduledFor: Date;
  readonly timezone: string;
}

export type RandomInteger = (minimum: number, maximum: number) => number;

const defaultRandomInteger: RandomInteger = (minimum, maximum) =>
  randomInt(minimum, maximum);

const assertBusinessHours = (policy: BusinessHoursPolicy): void => {
  const weekdays = new Set(policy.weekdays);
  const valid =
    Number.isInteger(policy.startHour) &&
    policy.startHour >= 0 &&
    policy.startHour <= 23 &&
    Number.isInteger(policy.endHour) &&
    policy.endHour >= 1 &&
    policy.endHour <= 24 &&
    policy.endHour > policy.startHour &&
    weekdays.size > 0 &&
    weekdays.size === policy.weekdays.length &&
    [...weekdays].every((weekday) => weekday >= 1 && weekday <= 7);
  if (!valid) {
    throw new ApplicationError(
      "DELIVERY_BUSINESS_HOURS_INVALID",
      "Business hours must use unique ISO weekdays and a valid start/end hour.",
      422,
    );
  }
};

const isInsideBusinessHours = (
  candidate: DateTime<boolean>,
  policy: BusinessHoursPolicy,
): boolean =>
  policy.weekdays.includes(candidate.weekday) &&
  candidate.hour >= policy.startHour &&
  candidate.hour < policy.endHour;

const nextBusinessInstant = (
  candidate: DateTime<boolean>,
  policy: BusinessHoursPolicy,
): DateTime<boolean> => {
  if (isInsideBusinessHours(candidate, policy)) {
    return candidate;
  }
  for (let offset = 0; offset <= 8; offset += 1) {
    const day = candidate.plus({ days: offset }).startOf("day");
    if (!policy.weekdays.includes(day.weekday)) {
      continue;
    }
    const opening = day.set({ hour: policy.startHour });
    if (opening >= candidate) {
      return opening;
    }
  }
  throw new ApplicationError(
    "DELIVERY_SCHEDULE_UNRESOLVABLE",
    "A business-hours schedule could not be resolved.",
    422,
  );
};

export class DeliveryScheduler {
  public constructor(
    private readonly now: () => Date = () => new Date(),
    private readonly randomInteger: RandomInteger = defaultRandomInteger,
  ) {}

  public resolve(request: DeliveryScheduleRequest): ResolvedDeliverySchedule {
    if (!IANAZone.isValidZone(request.timezone)) {
      throw new ApplicationError(
        "DELIVERY_TIMEZONE_INVALID",
        "A valid IANA timezone is required.",
        422,
      );
    }
    const now = DateTime.fromJSDate(this.now(), { zone: "utc" });
    const requested =
      request.requestedFor === undefined
        ? now
        : DateTime.fromJSDate(request.requestedFor, { zone: "utc" });
    if (!requested.isValid) {
      throw new ApplicationError(
        "DELIVERY_SCHEDULE_INVALID",
        "The requested delivery time is invalid.",
        422,
      );
    }
    if (request.mode !== "immediate" && requested < now.minus({ seconds: 1 })) {
      throw new ApplicationError(
        "DELIVERY_SCHEDULE_IN_PAST",
        "Scheduled delivery time must not be in the past.",
        422,
      );
    }
    if (requested > now.plus({ days: MAX_SCHEDULE_DAYS })) {
      throw new ApplicationError(
        "DELIVERY_SCHEDULE_TOO_FAR",
        `Deliveries cannot be scheduled more than ${MAX_SCHEDULE_DAYS} days ahead.`,
        422,
      );
    }

    const randomDelaySeconds = this.resolveRandomDelay(request.randomDelay);
    let candidate: DateTime<boolean> =
      request.mode === "immediate" ? now : requested;
    candidate = candidate.plus({ seconds: randomDelaySeconds });

    let businessHours: BusinessHoursPolicy | null = null;
    if (request.mode === "business_hours") {
      if (request.businessHours === undefined) {
        throw new ApplicationError(
          "DELIVERY_BUSINESS_HOURS_REQUIRED",
          "Business-hours scheduling requires a business-hours policy.",
          422,
        );
      }
      assertBusinessHours(request.businessHours);
      businessHours = request.businessHours;
      candidate = nextBusinessInstant(
        candidate.setZone(request.timezone),
        request.businessHours,
      ).toUTC();
    }

    return {
      mode: request.mode,
      policy: {
        businessHours,
        randomDelaySeconds,
        requestedFor: request.requestedFor?.toISOString() ?? null,
      },
      scheduledFor: candidate.toJSDate(),
      timezone: request.timezone,
    };
  }

  private resolveRandomDelay(policy: RandomDelayPolicy | undefined): number {
    if (policy === undefined) {
      return 0;
    }
    if (
      !Number.isInteger(policy.minimumSeconds) ||
      !Number.isInteger(policy.maximumSeconds) ||
      policy.minimumSeconds < 0 ||
      policy.maximumSeconds < policy.minimumSeconds ||
      policy.maximumSeconds > MAX_RANDOM_DELAY_SECONDS
    ) {
      throw new ApplicationError(
        "DELIVERY_RANDOM_DELAY_INVALID",
        `Random delay must be between 0 and ${MAX_RANDOM_DELAY_SECONDS} seconds.`,
        422,
      );
    }
    return this.randomInteger(policy.minimumSeconds, policy.maximumSeconds + 1);
  }
}
