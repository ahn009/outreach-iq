import type { AiPromptVersion } from "@outreach-iq/database";

import { AiRuntimeError } from "./ai.errors.js";

const systemMarker = "---SYSTEM---";
const userMarker = "---USER---";

const serializeVariable = (value: unknown): string => {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) {
    throw new AiRuntimeError(
      "AI_PROMPT_VARIABLE_INVALID",
      "Prompt variables must be JSON-serializable.",
      "validation",
      false,
    );
  }
  return serialized;
};

export interface RenderedPrompt {
  readonly system: string;
  readonly user: string;
}

export const renderPrompt = (
  version: AiPromptVersion,
  variables: Readonly<Record<string, unknown>>,
): RenderedPrompt => {
  const systemIndex = version.content.indexOf(systemMarker);
  const userIndex = version.content.indexOf(userMarker);
  if (systemIndex !== 0 || userIndex <= systemMarker.length) {
    throw new AiRuntimeError(
      "AI_PROMPT_FORMAT_INVALID",
      "The prompt version does not contain valid system and user sections.",
      "configuration",
      false,
    );
  }

  const declared = new Set(version.variables.map(({ name }) => name));
  for (const key of Object.keys(variables)) {
    if (!declared.has(key)) {
      throw new AiRuntimeError(
        "AI_PROMPT_VARIABLE_UNKNOWN",
        `Prompt variable ${key} is not declared.`,
        "validation",
        false,
      );
    }
  }

  let content = version.content;
  for (const variable of version.variables) {
    const value = variables[variable.name];
    if (value === undefined && variable.required) {
      throw new AiRuntimeError(
        "AI_PROMPT_VARIABLE_MISSING",
        `Prompt variable ${variable.name} is required.`,
        "validation",
        false,
      );
    }
    content = content.replaceAll(
      `{{${variable.name}}}`,
      value === undefined ? "null" : serializeVariable(value),
    );
  }

  if (/\{\{[a-z][a-z0-9_.:-]*\}\}/i.test(content)) {
    throw new AiRuntimeError(
      "AI_PROMPT_VARIABLE_UNRESOLVED",
      "The prompt contains an unresolved variable.",
      "configuration",
      false,
    );
  }

  return {
    system: content.slice(systemMarker.length, userIndex).trim(),
    user: content.slice(userIndex + userMarker.length).trim(),
  };
};
