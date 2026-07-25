import {
  createSessionSchema,
  sessionSchema,
  type CreateSessionInput,
  type Session,
} from "../../domain/index.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { RecordNotFoundError } from "../../errors/record-not-found.js";
import type { SessionRepository } from "../contracts.js";

export class PrismaSessionRepository implements SessionRepository {
  public constructor(private readonly client: Prisma.TransactionClient) {}

  public async create(input: CreateSessionInput): Promise<Session> {
    const data = createSessionSchema.parse(input);
    const session = await this.client.session.create({ data });

    return sessionSchema.parse(session);
  }

  public async findActiveByToken(
    token: string,
    now: Date = new Date(),
  ): Promise<Session | null> {
    const session = await this.client.session.findFirst({
      where: {
        expiresAt: {
          gt: now,
        },
        token,
        user: {
          deletedAt: null,
        },
      },
    });

    return session === null ? null : sessionSchema.parse(session);
  }

  public async revoke(id: string): Promise<void> {
    const result = await this.client.session.deleteMany({
      where: {
        id,
      },
    });

    if (result.count === 0) {
      throw new RecordNotFoundError("Session", id);
    }
  }

  public async deleteExpired(before: Date): Promise<number> {
    const result = await this.client.session.deleteMany({
      where: {
        expiresAt: {
          lte: before,
        },
      },
    });

    return result.count;
  }
}
