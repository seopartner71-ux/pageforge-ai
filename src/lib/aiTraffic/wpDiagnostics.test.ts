import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { generateWpDiagnosticsPhp } from './wpDiagnostics';
import { generateWpPluginPhp } from './wpPluginGenerator';

describe('WordPress temporary diagnostic requests', () => {
  it('executes privacy, expiration and bounds rules in generated PHP', () => {
    const dir = mkdtempSync(join(tmpdir(), 'aitm-diag-'));
    try {
      const fragment = join(dir, 'diagnostics.php');
      writeFileSync(fragment, `<?php\n${generateWpDiagnosticsPhp()}`);
      const result = spawnSync('php', ['src/lib/aiTraffic/wpDiagnostics.test.php', fragment], { encoding: 'utf8' });
      expect(result.error, 'PHP must be available to run these tests').toBeUndefined();
      expect(result.stderr).toBe('');
      expect(result.status, result.stdout).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('generates a syntactically valid complete WordPress plugin', () => {
    const dir = mkdtempSync(join(tmpdir(), 'aitm-plugin-'));
    try {
      const file = join(dir, 'plugin.php');
      writeFileSync(file, generateWpPluginPhp({ ingestUrl: 'https://example.org/ingest', domain: 'example.org', publicToken: 'public-test' }));
      const result = spawnSync('php', ['-l', file], { encoding: 'utf8' });
      expect(result.error).toBeUndefined();
      expect(result.status, result.stderr).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});