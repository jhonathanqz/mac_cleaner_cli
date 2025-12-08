import { BaseScanner } from '../scanners/base-scanner.js';
import { CATEGORIES, type ScanResult, type ScannerOptions, type CleanableItem } from '../types.js';
import { exists, getSize } from '../utils/index.js';
import { readdir, stat, access } from 'fs/promises';
import { join } from 'path';
import { homedir } from 'os';

const DEFAULT_SEARCH_PATHS = [
  join(homedir(), 'Projects'),
  join(homedir(), 'Developer'),
  join(homedir(), 'Code'),
  join(homedir(), 'dev'),
  join(homedir(), 'workspace'),
  join(homedir(), 'repos'),
  join(homedir(), 'Documents'),
];

export class FlutterBuildScanner extends BaseScanner {
  category = CATEGORIES['flutter-build'];

  async scan(_options?: ScannerOptions): Promise<ScanResult> {
    const items: CleanableItem[] = [];

    for (const searchPath of DEFAULT_SEARCH_PATHS) {
      if (await exists(searchPath)) {
        const found = await this.findFlutterBuildDirs(searchPath, 4);
        items.push(...found);
      }
    }

    items.sort((a, b) => b.size - a.size);

    return this.createResult(items);
  }

  private async findFlutterBuildDirs(
    dir: string,
    maxDepth: number,
    currentDepth = 0
  ): Promise<CleanableItem[]> {
    const items: CleanableItem[] = [];

    if (currentDepth > maxDepth) return items;

    try {
      const entries = await readdir(dir, { withFileTypes: true });

      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        if (entry.name.startsWith('.')) continue;

        const fullPath = join(dir, entry.name);

        // Check if this is a Flutter project (has pubspec.yaml)
        const pubspecPath = join(fullPath, 'pubspec.yaml');
        try {
          await access(pubspecPath);
          // This is a Flutter project, check for build/ directory
          const buildPath = join(fullPath, 'build');
          if (await exists(buildPath)) {
            const size = await getSize(buildPath);
            if (size > 0) {
              const stats = await stat(buildPath);
              items.push({
                path: buildPath,
                size,
                name: `${this.getProjectName(fullPath)}/build`,
                isDirectory: true,
                modifiedAt: stats.mtime,
              });
            }
          }
        } catch {
          // Not a Flutter project or no pubspec.yaml, continue searching
        }

        // Continue searching in subdirectories
        const subItems = await this.findFlutterBuildDirs(fullPath, maxDepth, currentDepth + 1);
        items.push(...subItems);
      }
    } catch {
      // Ignore permission errors
    }

    return items;
  }

  private getProjectName(projectPath: string): string {
    const parts = projectPath.split('/');
    return parts[parts.length - 1] || projectPath;
  }
}

