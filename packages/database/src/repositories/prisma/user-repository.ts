import {
  createUserSchema,
  userSchema,
  type CreateUserInput,
  type User,
} from "../../domain/index.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { SoftDeleteCommand, UserRepository } from "../contracts.js";
import { assertVersionedWrite } from "./repository-helpers.js";

export class PrismaUserRepository implements UserRepository {
  public constructor(private readonly client: Prisma.TransactionClient) {}

  public async create(input: CreateUserInput): Promise<User> {
    const data = createUserSchema.parse(input);
    const user = await this.client.user.create({ data });

    return userSchema.parse(user);
  }

  public async findByEmail(email: string): Promise<User | null> {
    const user = await this.client.user.findFirst({
      where: {
        deletedAt: null,
        email: email.trim().toLowerCase(),
      },
    });

    return user === null ? null : userSchema.parse(user);
  }

  public async findById(id: string): Promise<User | null> {
    const user = await this.client.user.findFirst({
      where: {
        deletedAt: null,
        id,
      },
    });

    return user === null ? null : userSchema.parse(user);
  }

  public async softDelete(command: SoftDeleteCommand): Promise<void> {
    const result = await this.client.user.updateMany({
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

    assertVersionedWrite(result.count, "User", command.id);
  }
}
