import { BaseScanner } from "./base-scanner.js";
import {
  CATEGORIES,
  type ScanResult,
  type ScannerOptions,
  type CleanableItem,
} from "../types.js";
import { PATHS, exists, SIZE_THRESHOLDS } from "../utils/index.js";
import { loadConfig } from "../utils/config.js";
import { expandSearchPaths } from "../utils/paths.js";
import { readdir, stat } from "fs/promises";
import { join } from "path";

export class LargeFilesScanner extends BaseScanner {
  category = CATEGORIES["large-files"];

  async scan(options?: ScannerOptions): Promise<ScanResult> {
    const minSize = options?.minSize ?? SIZE_THRESHOLDS.LARGE_FILE;
    const items: CleanableItem[] = [];

    const baseSearchPaths = [PATHS.downloads, PATHS.documents];

    // Carrega configuração para verificar se deve incluir discos externos
    const config = await loadConfig();
    const includeExternalVolumes = config.includeExternalVolumes ?? false;

    // Expande os caminhos de busca incluindo discos externos se configurado
    const searchPaths = await expandSearchPaths(
      baseSearchPaths,
      includeExternalVolumes
    );

    for (const searchPath of searchPaths) {
      if (await exists(searchPath)) {
        const found = await this.findLargeFiles(searchPath, minSize, 3);
        items.push(...found);
      }
    }

    items.sort((a, b) => b.size - a.size);

    return this.createResult(items);
  }

  private async findLargeFiles(
    dirPath: string,
    minSize: number,
    maxDepth: number,
    currentDepth = 0
  ): Promise<CleanableItem[]> {
    const items: CleanableItem[] = [];

    if (currentDepth > maxDepth) return items;

    try {
      const entries = await readdir(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        if (entry.name.startsWith(".")) continue;

        const fullPath = join(dirPath, entry.name);

        try {
          if (entry.isFile()) {
            const stats = await stat(fullPath);
            if (stats.size >= minSize) {
              items.push({
                path: fullPath,
                size: stats.size,
                name: entry.name,
                isDirectory: false,
                modifiedAt: stats.mtime,
              });
            }
          } else if (entry.isDirectory()) {
            const subItems = await this.findLargeFiles(
              fullPath,
              minSize,
              maxDepth,
              currentDepth + 1
            );
            items.push(...subItems);
          }
        } catch {
          continue;
        }
      }
    } catch {
      // Ignore errors
    }

    return items;
  }
}
