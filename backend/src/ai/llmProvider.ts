import { AppError } from "../middleware/errorHandler";

export interface StructuredAssessmentInput {
  sanitizedPromptContext: string;
  retrievedAdvisories: readonly string[];
  resultLanguage: "en" | "hi";
}

export interface StructuredAssessmentOutput {
  riskLevel: "high" | "caution" | "none" | "insufficient";
  scamCategory: string | null;
  summary: string;
  warningSigns: string[];
  recommendedActions: string[];
}

export interface LlmProvider {
  readonly providerName: string;
  generateStructuredAssessment(
    input: StructuredAssessmentInput,
  ): Promise<StructuredAssessmentOutput>;
}

export class NotConfiguredLlmProvider implements LlmProvider {
  public readonly providerName = "unconfigured";

  async generateStructuredAssessment(): Promise<StructuredAssessmentOutput> {
    throw new AppError(
      "LLM provider is not configured in this phase.",
      501,
      "LLM_PROVIDER_NOT_CONFIGURED",
    );
  }
}
