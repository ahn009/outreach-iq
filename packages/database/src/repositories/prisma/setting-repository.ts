import {
  createSettingSchema,
  settingSchema,
  type CreateSettingInput,
  type Setting,
} from "../../domain/index.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { RecordNotFoundError } from "../../errors/record-not-found.js";
import type { SettingRepository, SoftDeleteCommand } from "../contracts.js";
import { assertVersionedWrite, toPrismaJson } from "./repository-helpers.js";

export class PrismaSettingRepository implements SettingRepository {
  public constructor(private readonly client: Prisma.TransactionClient) {}

  public async create(input: CreateSettingInput): Promise<Setting> {
    const data = createSettingSchema.parse(input);
    const setting = await this.client.setting.create({
      data: {
        ...data,
        value: toPrismaJson(data.value),
      },
    });

    return settingSchema.parse(setting);
  }

  public async findByKey(
    organizationId: string,
    workspaceId: string | null,
    key: string,
  ): Promise<Setting | null> {
    const setting = await this.client.setting.findFirst({
      where: {
        deletedAt: null,
        key,
        organizationId,
        workspaceId,
      },
    });

    return setting === null ? null : settingSchema.parse(setting);
  }

  public async updateValue(
    id: string,
    expectedVersion: number,
    value: CreateSettingInput["value"],
  ): Promise<Setting> {
    const parsedValue = createSettingSchema.shape.value.parse(value);
    const result = await this.client.setting.updateMany({
      data: {
        value: toPrismaJson(parsedValue),
        version: {
          increment: 1,
        },
      },
      where: {
        deletedAt: null,
        id,
        version: expectedVersion,
      },
    });

    assertVersionedWrite(result.count, "Setting", id);

    const setting = await this.client.setting.findFirst({
      where: {
        deletedAt: null,
        id,
      },
    });

    if (setting === null) {
      throw new RecordNotFoundError("Setting", id);
    }

    return settingSchema.parse(setting);
  }

  public async softDelete(command: SoftDeleteCommand): Promise<void> {
    const result = await this.client.setting.updateMany({
      data: {
        deletedAt: new Date(),
        version: {
          increment: 1,
        },
      },
      where: {
        deletedAt: null,
        id: command.id,
        version: command.expectedVersion,
      },
    });

    assertVersionedWrite(result.count, "Setting", command.id);
  }
}
