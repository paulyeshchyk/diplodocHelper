import { describe, expect, it } from '@jest/globals';
import { mdcopierModule } from './mdcopier.module.ts';

describe('mdcopier.module', () => {
  it('should have correct metadata', () => {
    expect(mdcopierModule.name).toBe('mdcopier');
    expect(mdcopierModule.phase).toBe('pre');
    expect(mdcopierModule.defaultOrder).toBe(10);
    const flags = mdcopierModule.args.map(a => a.flag);
    expect(flags).toContain('--config');
  });

  it('should lazy-load ModuleImpl', async () => {
    const impl = await mdcopierModule.load();
    expect(typeof impl.run).toBe('function');
  });

  it('should not throw when config is missing', async () => {
    const impl = await mdcopierModule.load();
    await expect(
      impl.run({
        docsDir: '/tmp/__no_such_docs__',
        docsProjectRoot: '/tmp/__no_such_root__',
        dryRun: true,
        uiMode: 'console',
      }),
    ).resolves.toBeUndefined();
  });
});
