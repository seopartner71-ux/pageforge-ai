import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const functionsRoot = join(process.cwd(), 'supabase', 'functions');
const sources = readdirSync(functionsRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(join(functionsRoot, entry.name, 'index.ts')))
  .map((entry) => ({
    name: entry.name,
    source: readFileSync(join(functionsRoot, entry.name, 'index.ts'), 'utf8'),
  }));

describe('OpenRouter model availability regression', () => {
  it('does not call model ids retired from the live OpenRouter catalog', () => {
    const retired = [
      'google/gemini-2.5-flash',
      'google/gemini-2.5-pro',
      'google/gemini-2.0-flash-001',
      'anthropic/claude-3.5-haiku',
      'anthropic/claude-sonnet-4',
    ];
    const stale = sources.flatMap(({ name, source }) =>
      retired
        .filter((model) => source.includes(`"${model}"`) || source.includes(`'${model}'`))
        .map((model) => `${name}: ${model}`),
    );
    expect(stale).toEqual([]);
  });

  it('keeps an available fallback for internal-link AI generation', () => {
    const source = sources.find(({ name }) => name === 'internal-link-insights')?.source ?? '';
    expect(source).toContain('callAI("google/gemini-3.5-flash")');
    expect(source).toContain('callAI("openai/gpt-4o-mini")');
  });
});
