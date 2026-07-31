import {
  createAiRepositories,
  createFoundationRepositories,
  createEmailDraftRepositories,
  createLeadRepositories,
  createResearchRepositories,
  PrismaAiUnitOfWork,
  PrismaEmailDraftUnitOfWork,
  type PrismaClient,
} from "@outreach-iq/database";
import { Router, type RequestHandler } from "express";

import {
  environment as defaultEnvironment,
  type ServerEnvironment,
} from "../../config/environment.js";
import { ResearchSummaryAgent } from "./agents/research-summary.agent.js";
import { AgentRegistry } from "./agent-registry.js";
import { AgentRuntime } from "./agent-runtime.js";
import { AiAuditService } from "./ai-audit.service.js";
import { AiController } from "./ai.controller.js";
import { createAiExecutionRateLimit } from "./ai-rate-limit.middleware.js";
import { createAiRouter } from "./ai.routes.js";
import { AiService } from "./ai.service.js";
import { CancellationRegistry } from "./cancellation-registry.js";
import { createBusinessIntelligenceAgents } from "./business-intelligence/agents/index.js";
import { BusinessIntelligenceContextService } from "./business-intelligence/intelligence-context.service.js";
import { businessIntelligencePrompts } from "./business-intelligence/prompts/index.js";
import { BusinessIntelligenceService } from "./business-intelligence/business-intelligence.service.js";
import { BusinessIntelligenceController } from "./business-intelligence/business-intelligence.controller.js";
import { createBusinessIntelligenceRouter } from "./business-intelligence/business-intelligence.routes.js";
import { EvidenceContextService } from "./evidence-context.service.js";
import { createEmailIntelligenceAgents } from "./email-intelligence/agents/index.js";
import { EmailDraftController } from "./email-intelligence/email-draft.controller.js";
import { EmailDraftGenerationService } from "./email-intelligence/email-draft-generation.service.js";
import { createEmailDraftRouter } from "./email-intelligence/email-draft.routes.js";
import { EmailDraftService } from "./email-intelligence/email-draft.service.js";
import { EmailIntelligenceContextService } from "./email-intelligence/email-intelligence-context.service.js";
import { emailIntelligencePrompts } from "./email-intelligence/prompts/index.js";
import { ExecutionMemory } from "./execution-memory.js";
import { ModelRouter, type ModelRouteDefinition } from "./model-router.js";
import { PromptRegistry } from "./prompt-registry.js";
import { researchSummaryPrompt } from "./prompts/research-summary.prompt.js";
import { OpenAiProvider } from "./providers/openai.provider.js";
import { ProviderRegistry } from "./providers/provider-registry.js";

export interface AiModuleAuthentication {
  readonly authenticate: RequestHandler;
  readonly trustedRequest: RequestHandler;
}

const defaultModelRoutes: readonly ModelRouteDefinition[] = [
  {
    agentName: "research-summary",
    cachedInputCostPerMillion: 0.25,
    enabled: true,
    inputCostPerMillion: 2.5,
    isDefault: true,
    maxOutputTokens: 2_048,
    model: "gpt-5.6-terra",
    outputCostPerMillion: 15,
    provider: "openai",
    reasoningEffort: "low",
    routeKey: "research-summary.standard",
  },
  {
    agentName: "research-summary",
    cachedInputCostPerMillion: 0.5,
    enabled: true,
    inputCostPerMillion: 5,
    isDefault: false,
    maxOutputTokens: 2_048,
    model: "gpt-5.6-sol",
    outputCostPerMillion: 30,
    provider: "openai",
    reasoningEffort: "medium",
    routeKey: "research-summary.premium",
  },
  {
    agentName: "research-summary",
    cachedInputCostPerMillion: 0.1,
    enabled: true,
    inputCostPerMillion: 1,
    isDefault: false,
    maxOutputTokens: 2_048,
    model: "gpt-5.6-luna",
    outputCostPerMillion: 6,
    provider: "openai",
    reasoningEffort: "low",
    routeKey: "research-summary.economy",
  },
  ...[
    "company-profile",
    "pain-point-analysis",
    "opportunity-detection",
    "offer-matching",
    "outreach-strategy",
    "contact-persona",
    "communication-style",
  ].map((agentName): ModelRouteDefinition => ({
    agentName,
    cachedInputCostPerMillion: 0.25,
    enabled: true,
    inputCostPerMillion: 2.5,
    isDefault: true,
    maxOutputTokens: 4_096,
    model: "gpt-5.6-terra",
    outputCostPerMillion: 15,
    provider: "openai",
    reasoningEffort: "low",
    routeKey: `${agentName}.standard`,
  })),
  ...[
    "email-planning",
    "subject-line",
    "opening-line",
    "email-writer",
    "cta-generator",
    "fact-verification",
    "deliverability-review",
    "quality-review",
  ].map((agentName): ModelRouteDefinition => ({
    agentName,
    cachedInputCostPerMillion: 0.25,
    enabled: true,
    inputCostPerMillion: 2.5,
    isDefault: true,
    maxOutputTokens: 4_096,
    model: "gpt-5.6-terra",
    outputCostPerMillion: 15,
    provider: "openai",
    reasoningEffort: "low",
    routeKey: `${agentName}.standard`,
  })),
];

export const createAiModule = (
  client: PrismaClient,
  authentication: AiModuleAuthentication,
  environment: ServerEnvironment = defaultEnvironment,
): Router => {
  const aiRepositories = createAiRepositories(client);
  const emailDraftRepositories = createEmailDraftRepositories(client);
  const researchRepositories = createResearchRepositories(client);
  const leadRepositories = createLeadRepositories(client);
  const foundationRepositories = createFoundationRepositories(client);
  const promptRegistry = new PromptRegistry(aiRepositories.prompts);
  promptRegistry.register(researchSummaryPrompt);
  businessIntelligencePrompts.forEach((prompt) =>
    promptRegistry.register(prompt),
  );
  emailIntelligencePrompts.forEach((prompt) => promptRegistry.register(prompt));
  const modelRouter = new ModelRouter(
    aiRepositories.modelRoutes,
    defaultModelRoutes,
  );
  const providerRegistry = new ProviderRegistry();
  providerRegistry.register(new OpenAiProvider(environment.OPENAI_API_KEY));
  const agentRegistry = new AgentRegistry();
  agentRegistry.register(
    new ResearchSummaryAgent(
      new EvidenceContextService(
        researchRepositories.records,
        leadRepositories.companies,
      ),
    ),
  );
  const intelligenceContext = new BusinessIntelligenceContextService(
    new EvidenceContextService(
      researchRepositories.records,
      leadRepositories.companies,
    ),
    leadRepositories.contacts,
  );
  createBusinessIntelligenceAgents(intelligenceContext).forEach((agent) =>
    agentRegistry.register(agent),
  );
  const emailContext = new EmailIntelligenceContextService(
    aiRepositories.artifacts,
    aiRepositories.artifactReviews,
  );
  createEmailIntelligenceAgents(emailContext).forEach((agent) =>
    agentRegistry.register(agent),
  );
  agentRegistry.validate();
  const memory = new ExecutionMemory(
    aiRepositories.memory,
    environment.AI_MEMORY_TTL_SECONDS * 1_000,
  );
  const unitOfWork = new PrismaAiUnitOfWork(client);
  const emailDraftUnitOfWork = new PrismaEmailDraftUnitOfWork(client);
  const runtime = new AgentRuntime(
    agentRegistry,
    promptRegistry,
    modelRouter,
    providerRegistry,
    aiRepositories,
    unitOfWork,
    new CancellationRegistry(),
    memory,
    environment.AI_SAFETY_IDENTIFIER_SECRET,
  );
  const audit = new AiAuditService(foundationRepositories.auditLogs);
  const service = new AiService(
    agentRegistry,
    promptRegistry,
    modelRouter,
    providerRegistry,
    runtime,
    aiRepositories,
    memory,
    audit,
    { executionEnabled: environment.AI_EXECUTION_ENABLED },
  );
  const sharedDependencies = {
    ...authentication,
    executionRateLimit: createAiExecutionRateLimit(
      environment.AI_EXECUTION_RATE_LIMIT_MAX,
      environment.AI_EXECUTION_RATE_LIMIT_WINDOW_SECONDS * 1_000,
    ),
  };
  const router = Router();
  router.use(
    createAiRouter({
      ...sharedDependencies,
      controller: new AiController(service),
    }),
  );
  router.use(
    createBusinessIntelligenceRouter({
      ...sharedDependencies,
      controller: new BusinessIntelligenceController(
        new BusinessIntelligenceService(
          runtime,
          promptRegistry,
          modelRouter,
          aiRepositories,
          unitOfWork,
          audit,
          { executionEnabled: environment.AI_EXECUTION_ENABLED },
        ),
      ),
    }),
  );
  const draftService = new EmailDraftService(
    emailDraftRepositories,
    aiRepositories.artifacts,
    aiRepositories.artifactReviews,
    emailDraftUnitOfWork,
    audit,
  );
  router.use(
    createEmailDraftRouter({
      ...sharedDependencies,
      controller: new EmailDraftController(
        new EmailDraftGenerationService(
          runtime,
          promptRegistry,
          modelRouter,
          emailContext,
          emailDraftRepositories,
          emailDraftUnitOfWork,
          audit,
          { executionEnabled: environment.AI_EXECUTION_ENABLED },
        ),
        draftService,
      ),
    }),
  );
  return router;
};
