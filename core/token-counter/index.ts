/**
 * Very rough token estimate (~4 characters per token for English/code).
 * Real tokenizers differ per model; swap this out once the counting strategy is decided.
 */
export function estimateTokens(characters: number): number {
  return Math.ceil(characters / 4);
}
