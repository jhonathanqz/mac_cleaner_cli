import { describe, it, expect } from 'vitest';
import { FlutterBuildScanner } from './flutter-build.js';

describe('FlutterBuildScanner', () => {
  const scanner = new FlutterBuildScanner();

  it('should have correct category', () => {
    expect(scanner.category.id).toBe('flutter-build');
    expect(scanner.category.name).toBe('Flutter Build');
    expect(scanner.category.group).toBe('Development');
    expect(scanner.category.safetyLevel).toBe('moderate');
  });

  it('should clean empty items array', async () => {
    const result = await scanner.clean([]);

    expect(result.category.id).toBe('flutter-build');
    expect(result.cleanedItems).toBe(0);
  });

  it('should clean with dry run', async () => {
    const result = await scanner.clean([], true);

    expect(result.category.id).toBe('flutter-build');
  });
});

