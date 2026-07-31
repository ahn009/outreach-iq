import {
  connectDatabase,
  createDatabaseClient,
  createFoundationRepositories,
  disconnectDatabase,
  readDatabaseEnvironment,
  type FoundationRepositories,
  type PrismaClient,
} from "../../src/index.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (testDatabaseUrl === undefined || testDatabaseUrl.length === 0) {
  throw new Error(
    "TEST_DATABASE_URL is required for database integration tests.",
  );
}

export const databaseClient: PrismaClient = createDatabaseClient(
  readDatabaseEnvironment({
    ...process.env,
    DATABASE_URL: testDatabaseUrl,
    DATABASE_POOL_MAX: "5",
  }),
);

export const repositories: FoundationRepositories =
  createFoundationRepositories(databaseClient);

export const connectTestDatabase = async (): Promise<void> => {
  await connectDatabase(databaseClient);
};

export const disconnectTestDatabase = async (): Promise<void> => {
  await disconnectDatabase(databaseClient);
};

export const resetTestDatabase = async (): Promise<void> => {
  await databaseClient.$transaction([
    databaseClient.deliveryWebhookEvent.deleteMany(),
    databaseClient.deliveryOutboxEvent.deleteMany(),
    databaseClient.deliveryAttempt.deleteMany(),
    databaseClient.deliveryEvent.deleteMany(),
    databaseClient.deliveryMessage.deleteMany(),
    databaseClient.delivery.deleteMany(),
    databaseClient.deliveryOAuthState.deleteMany(),
    databaseClient.workspaceSuppression.deleteMany(),
    databaseClient.globalSuppression.deleteMany(),
    databaseClient.deliveryComplianceProfile.deleteMany(),
    databaseClient.senderIdentity.deleteMany(),
    databaseClient.emailDraftLifecycleEvent.deleteMany(),
    databaseClient.emailDraftVersionPrompt.deleteMany(),
    databaseClient.emailDraftVersionEvidence.deleteMany(),
    databaseClient.emailDraftVersionArtifact.deleteMany(),
    databaseClient.emailDraftVersion.deleteMany(),
    databaseClient.emailDraft.deleteMany(),
    databaseClient.aiArtifactReview.deleteMany(),
    databaseClient.aiArtifactDependency.deleteMany(),
    databaseClient.aiArtifactEvidence.deleteMany(),
    databaseClient.aiArtifact.deleteMany(),
    databaseClient.aiExecutionMemory.deleteMany(),
    databaseClient.aiExecutionEvent.deleteMany(),
    databaseClient.aiExecutionEvidence.deleteMany(),
    databaseClient.aiExecution.deleteMany(),
    databaseClient.aiModelRoute.deleteMany(),
    databaseClient.aiPromptVersion.deleteMany(),
    databaseClient.aiPrompt.deleteMany(),
    databaseClient.researchEvidence.deleteMany(),
    databaseClient.researchFact.deleteMany(),
    databaseClient.sourceMetadata.deleteMany(),
    databaseClient.researchSnapshot.deleteMany(),
    databaseClient.researchError.deleteMany(),
    databaseClient.researchAttempt.deleteMany(),
    databaseClient.researchProfile.deleteMany(),
    databaseClient.researchSource.deleteMany(),
    databaseClient.researchJob.deleteMany(),
    databaseClient.importError.deleteMany(),
    databaseClient.importRow.deleteMany(),
    databaseClient.importJob.deleteMany(),
    databaseClient.contactCustomValue.deleteMany(),
    databaseClient.companyCustomValue.deleteMany(),
    databaseClient.customField.deleteMany(),
    databaseClient.leadNote.deleteMany(),
    databaseClient.leadListMember.deleteMany(),
    databaseClient.leadList.deleteMany(),
    databaseClient.contactTag.deleteMany(),
    databaseClient.companyTag.deleteMany(),
    databaseClient.tag.deleteMany(),
    databaseClient.contact.deleteMany(),
    databaseClient.company.deleteMany(),
    databaseClient.columnMapping.deleteMany(),
    databaseClient.duplicateRuleSet.deleteMany(),
    databaseClient.authenticationRateLimit.deleteMany(),
    databaseClient.verification.deleteMany(),
    databaseClient.auditLog.deleteMany(),
    databaseClient.session.deleteMany(),
    databaseClient.setting.deleteMany(),
    databaseClient.membership.deleteMany(),
    databaseClient.workspace.deleteMany(),
    databaseClient.role.deleteMany(),
    databaseClient.organization.deleteMany(),
    databaseClient.user.deleteMany(),
  ]);
};
