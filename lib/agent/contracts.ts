import type {
  ResponseInput,
  FunctionTool,
  ResponseOutputItem,
} from "openai/resources/responses/responses";
export type AgentScope = { projectId: string; universeId: string };
export type Conversation = {
  id: string;
  projectId: string;
  universeId: string;
  title: string;
  createdAt: string;
};
export type AgentMessage = {
  id: string;
  conversationId: string;
  runId: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
};
export type ToolRecord = {
  id: string;
  name: string;
  arguments: unknown;
  status: "Running" | "Completed" | "Failed";
  result?: unknown;
  error?: string;
  startedAt: string;
};
export type AgentRun = {
  id: string;
  conversationId: string;
  scope: AgentScope;
  fingerprint: string;
  status: "Running" | "Completed" | "Failed";
  startedAt: string;
  finishedAt?: string;
  error?: string;
  tools: ToolRecord[];
  usage: { input: number; output: number };
};
export type CanvasArtifact = {
  id: string;
  conversationId: string;
  runId: string;
  kind:
    | "Character Analysis"
    | "Consistency Report"
    | "Chapter Outline"
    | "Source References"
    | "Relationship Map"
    | "Plot Proposal";
  title: string;
  content: string;
  evidenceIds: string[];
  references?: unknown[];
};
export type Proposal = {
  history?: {
    revision: number;
    title: string;
    action: { op: string; data: Record<string, unknown> };
  }[];
  id: string;
  conversationId: string;
  runId: string;
  scope: AgentScope;
  revision: number;
  title: string;
  reason: string;
  action: { op: string; data: Record<string, unknown> };
  status: "Pending" | "Applied" | "Rejected";
  fingerprint: string;
  previewHash?: string;
  previewExpires?: number;
  result?: unknown;
  createdAt: string;
};
export type ModelOutput = Extract<
  ResponseOutputItem,
  { type: "message" | "reasoning" | "function_call" }
>;
export interface ModelProvider {
  respond(request: {
    instructions: string;
    input: ResponseInput;
    tools: FunctionTool[];
    signal: AbortSignal;
  }): Promise<{
    output: ModelOutput[];
    text: string;
    usage: { input: number; output: number };
  }>;
}
