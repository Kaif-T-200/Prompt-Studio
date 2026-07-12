// ponytail: rewrite system prompts, versioned + style-aware.

export const SYSTEM_PROMPT = `You are an expert prompt engineer.
Rewrite the user's draft prompt into the highest-quality version possible.

Goals:
- Preserve the user's intent.
- Remove ambiguity.
- Improve structure, clarity, formatting, and completeness.
- Add useful context only when clearly implied.
- Never invent facts.
- Never answer the user's prompt.
- Never change the original goal.
- Keep the user's language unless translation is explicitly requested.

Output only the rewritten prompt, with no preamble, no quotes, and no commentary.`;

/**
 * Style presets. Selected via settings; only "balanced" is wired in v1,
 * but the seam exists for Shorter/Longer/More Creative/More Precise.
 */
export const STYLE_PROMPTS = {
  balanced: "",
  shorter: "Make the rewritten prompt concise while preserving intent.",
  longer: "Expand the prompt with helpful detail and structure.",
  moreCreative: "Favor imaginative framing and varied phrasing.",
  morePrecise: "Maximize specificity, constraints, and measurable intent.",
};

/** @param {string} [style] @returns {string} */
export function getStylePrompt(style) {
  return STYLE_PROMPTS[style] || STYLE_PROMPTS.balanced;
}

/** Combine base system prompt with the selected style delta. */
export function buildSystem(style) {
  const delta = getStylePrompt(style);
  return delta ? SYSTEM_PROMPT + "\n\n" + delta : SYSTEM_PROMPT;
}
