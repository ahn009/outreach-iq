import { z } from "zod";

import { membershipSchema } from "./membership.js";
import { organizationSchema } from "./organization.js";
import { roleSchema } from "./role.js";
import { userSchema } from "./user.js";
import { workspaceSchema } from "./workspace.js";

export const tenantContextSchema = z.object({
  membership: membershipSchema,
  organization: organizationSchema,
  role: roleSchema,
  user: userSchema,
  workspace: workspaceSchema,
});

export type TenantContext = z.output<typeof tenantContextSchema>;
