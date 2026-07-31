export const permissions = [
  "organization.read",
  "organization.update",
  "organization.transfer",
  "workspace.read",
  "workspace.manage",
  "member.read",
  "member.manage",
  "role.read",
  "role.manage",
  "settings.read",
  "settings.manage",
  "leads.read",
  "leads.manage",
  "imports.manage",
  "custom_fields.manage",
  "research.read",
  "research.manage",
  "ai.read",
  "ai.execute",
  "ai.manage",
  "email_drafts.read",
  "email_drafts.generate",
  "email_drafts.review",
  "deliveries.read",
  "deliveries.send",
  "deliveries.manage",
  "delivery_settings.manage",
] as const;

export type Permission = (typeof permissions)[number];

export type SystemRoleKey = "owner" | "admin" | "manager" | "member";

export interface SystemRoleTemplate {
  readonly description: string;
  readonly key: SystemRoleKey;
  readonly name: string;
  readonly permissions: readonly Permission[];
}

export const systemRoleTemplates: readonly SystemRoleTemplate[] = [
  {
    description: "Full organization access, including ownership transfer.",
    key: "owner",
    name: "Owner",
    permissions,
  },
  {
    description: "Organization administration without ownership transfer.",
    key: "admin",
    name: "Admin",
    permissions: permissions.filter(
      (permission) => permission !== "organization.transfer",
    ),
  },
  {
    description: "Operational workspace and membership management.",
    key: "manager",
    name: "Manager",
    permissions: [
      "organization.read",
      "workspace.read",
      "workspace.manage",
      "member.read",
      "settings.read",
      "settings.manage",
      "leads.read",
      "leads.manage",
      "imports.manage",
      "custom_fields.manage",
      "research.read",
      "research.manage",
      "ai.read",
      "ai.execute",
      "email_drafts.read",
      "email_drafts.generate",
      "email_drafts.review",
      "deliveries.read",
      "deliveries.send",
      "deliveries.manage",
    ],
  },
  {
    description: "Standard access to organization and workspace data.",
    key: "member",
    name: "Member",
    permissions: [
      "organization.read",
      "workspace.read",
      "member.read",
      "settings.read",
      "leads.read",
      "research.read",
      "ai.read",
      "email_drafts.read",
      "deliveries.read",
    ],
  },
];
