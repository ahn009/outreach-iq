import {
  addLeadListMemberSchema,
  createLeadListSchema,
  createLeadNoteSchema,
  createTagSchema,
  leadListMemberSchema,
  leadListSchema,
  leadNoteSchema,
  tagSchema,
  type AddLeadListMemberInput,
  type CreateLeadListInput,
  type CreateLeadNoteInput,
  type CreateTagInput,
  type LeadEntityType,
  type LeadList,
  type LeadListMember,
  type LeadNote,
  type Tag,
} from "../../domain/index.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { TaxonomyRepository, TenantScope } from "../lead-contracts.js";
import { normalizeComparableText } from "./lead-normalization.js";

export class PrismaTaxonomyRepository implements TaxonomyRepository {
  public constructor(private readonly client: Prisma.TransactionClient) {}

  public async createTag(input: CreateTagInput): Promise<Tag> {
    const data = createTagSchema.parse(input);
    const tag = await this.client.tag.create({
      data: { ...data, normalizedName: normalizeComparableText(data.name) },
    });
    return tagSchema.parse(tag);
  }

  public async listTags(scope: TenantScope): Promise<readonly Tag[]> {
    const tags = await this.client.tag.findMany({
      orderBy: { name: "asc" },
      where: { ...scope, deletedAt: null },
    });
    return tags.map((tag) => tagSchema.parse(tag));
  }

  public async createList(input: CreateLeadListInput): Promise<LeadList> {
    const data = createLeadListSchema.parse(input);
    const list = await this.client.leadList.create({
      data: { ...data, normalizedName: normalizeComparableText(data.name) },
    });
    return leadListSchema.parse(list);
  }

  public async listLists(scope: TenantScope): Promise<readonly LeadList[]> {
    const lists = await this.client.leadList.findMany({
      orderBy: { name: "asc" },
      where: { ...scope, deletedAt: null },
    });
    return lists.map((list) => leadListSchema.parse(list));
  }

  public async addListMember(
    input: AddLeadListMemberInput,
  ): Promise<LeadListMember> {
    const data = addLeadListMemberSchema.parse(input);
    const member = await this.client.leadListMember.create({ data });
    return leadListMemberSchema.parse(member);
  }

  public async removeListMember(
    scope: TenantScope,
    memberId: string,
  ): Promise<void> {
    await this.client.leadListMember.deleteMany({
      where: { ...scope, id: memberId },
    });
  }

  public async createNote(input: CreateLeadNoteInput): Promise<LeadNote> {
    const data = createLeadNoteSchema.parse(input);
    const note = await this.client.leadNote.create({ data });
    return leadNoteSchema.parse(note);
  }

  public async listNotes(
    scope: TenantScope,
    entityType: LeadEntityType,
    entityId: string,
  ): Promise<readonly LeadNote[]> {
    const notes = await this.client.leadNote.findMany({
      orderBy: { createdAt: "desc" },
      where: {
        ...scope,
        deletedAt: null,
        entityType,
        ...(entityType === "company"
          ? { companyId: entityId }
          : { contactId: entityId }),
      },
    });
    return notes.map((note) => leadNoteSchema.parse(note));
  }
}
