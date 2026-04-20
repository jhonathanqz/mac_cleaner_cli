import { homedir } from "os";
import { join } from "path";
import { readdir, stat, lstat, realpath } from "fs/promises";
import { statfs } from "fs";
import { promisify } from "util";

const statfsAsync = promisify(statfs);

export const HOME = homedir();

export const PATHS = {
  userCaches: join(HOME, "Library", "Caches"),
  systemCaches: "/Library/Caches",
  userLogs: join(HOME, "Library", "Logs"),
  systemLogs: "/var/log",
  tmp: "/tmp",
  varFolders: "/private/var/folders",
  trash: join(HOME, ".Trash"),
  downloads: join(HOME, "Downloads"),
  documents: join(HOME, "Documents"),

  chromeCacheDefault: join(
    HOME,
    "Library",
    "Caches",
    "Google",
    "Chrome",
    "Default",
    "Cache"
  ),
  chromeCache: join(HOME, "Library", "Caches", "Google", "Chrome"),
  safariCache: join(HOME, "Library", "Caches", "com.apple.Safari"),
  firefoxProfiles: join(HOME, "Library", "Caches", "Firefox", "Profiles"),
  arcCache: join(HOME, "Library", "Caches", "company.thebrowser.Browser"),

  npmCache: join(HOME, ".npm", "_cacache"),
  yarnCache: join(HOME, "Library", "Caches", "Yarn"),
  pnpmCache: join(HOME, "Library", "pnpm", "store"),
  pipCache: join(HOME, ".cache", "pip"),
  xcodeDerivedData: join(HOME, "Library", "Developer", "Xcode", "DerivedData"),
  xcodeArchives: join(HOME, "Library", "Developer", "Xcode", "Archives"),
  xcodeSimulators: join(
    HOME,
    "Library",
    "Developer",
    "CoreSimulator",
    "Devices"
  ),
  cocoapodsCache: join(HOME, "Library", "Caches", "CocoaPods"),
  gradleCache: join(HOME, ".gradle", "caches"),
  cargoCache: join(HOME, ".cargo", "registry"),

  iosBackups: join(
    HOME,
    "Library",
    "Application Support",
    "MobileSync",
    "Backup"
  ),

  mailDownloads: join(
    HOME,
    "Library",
    "Containers",
    "com.apple.mail",
    "Data",
    "Library",
    "Mail Downloads"
  ),

  applications: "/Applications",
};

export function expandPath(path: string): string {
  if (path.startsWith("~")) {
    return path.replace("~", HOME);
  }
  return path;
}

export function isSystemPath(path: string): boolean {
  const systemPaths = [
    "/System",
    "/usr",
    "/bin",
    "/sbin",
    "/private/var/db",
    "/private/var/root",
  ];
  return systemPaths.some((p) => path.startsWith(p));
}

/**
 * Detecta discos externos montados no macOS
 * Retorna um array de caminhos para volumes externos em /Volumes
 * 
 * Esta função detecta automaticamente todos os volumes montados em /Volumes
 * que não sejam volumes do sistema (disco interno). Exemplos de volumes detectados:
 * - /Volumes/KINGSTON
 * - /Volumes/SSD
 * - Qualquer outro volume externo montado
 * 
 * Os volumes do sistema (Macintosh HD, System, Recovery, etc.) são ignorados.
 */
export async function getExternalVolumes(): Promise<string[]> {
  const volumes: string[] = [];
  const volumesPath = "/Volumes";

  try {
    const entries = await readdir(volumesPath, { withFileTypes: true });

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith(".")) continue;

      const volumePath = join(volumesPath, entry.name);

      try {
        // Ignora volumes do sistema conhecidos (disco interno)
        // Lista mais completa de possíveis nomes do disco interno
        const systemVolumes = [
          "Macintosh HD",
          "Macintosh HD - Data",
          "System",
          "Recovery",
          "macOS",
          "macOS Base System",
        ];

        // Verifica se é um volume do sistema (case-insensitive)
        const isSystemVolume = systemVolumes.some(
          (sysVol) => sysVol.toLowerCase() === entry.name.toLowerCase()
        );

        if (isSystemVolume) continue;

        // Verifica se o volume existe e é acessível como diretório
        const stats = await stat(volumePath);
        if (!stats.isDirectory()) continue;

        // Verifica se é um link simbólico que aponta para o disco raiz
        try {
          const linkStats = await lstat(volumePath);
          if (linkStats.isSymbolicLink()) {
            try {
              const resolvedPath = await realpath(volumePath);
              // Se apontar para o disco raiz (/), é provavelmente o disco interno
              if (resolvedPath === "/") continue;
            } catch {
              // Se não conseguir resolver, assume que é volume externo válido
            }
          }
        } catch {
          // Se não conseguir verificar link, assume que é volume válido
        }

        // Adiciona o volume à lista
        // Todos os volumes restantes em /Volumes são considerados externos
        // Exemplos: KINGSTON, SSD, e qualquer outro volume externo
        volumes.push(volumePath);
      } catch (error) {
        // Ignora volumes inacessíveis (sem permissão), mas continua verificando outros
        // Isso é comum em alguns volumes protegidos
        continue;
      }
    }
  } catch (error) {
    // Se não conseguir ler /Volumes (muito raro), retorna array vazio
    return [];
  }

  return volumes;
}

/**
 * Expande caminhos de busca incluindo discos externos se configurado
 */
export async function expandSearchPaths(
  basePaths: string[],
  includeExternalVolumes = false
): Promise<string[]> {
  const expandedPaths = [...basePaths];

  if (includeExternalVolumes) {
    const externalVolumes = await getExternalVolumes();
    expandedPaths.push(...externalVolumes);
  }

  return expandedPaths;
}

/**
 * Informações de espaço em disco de um volume
 */
export interface VolumeInfo {
  path: string;
  name: string;
  total: number;
  used: number;
  available: number;
  percentage: number;
}

/**
 * Obtém informações de espaço em disco de um volume
 */
export async function getVolumeInfo(volumePath: string): Promise<VolumeInfo | null> {
  try {
    const stats = await statfsAsync(volumePath);
    
    // statfs retorna blocos, precisamos converter para bytes
    const blockSize = stats.bsize || 512;
    const total = stats.blocks * blockSize;
    const available = stats.bavail * blockSize;
    const used = total - (stats.bfree * blockSize);
    const percentage = total > 0 ? Math.round((used / total) * 100) : 0;

    const name = volumePath.split("/").pop() || volumePath;

    return {
      path: volumePath,
      name,
      total,
      used,
      available,
      percentage,
    };
  } catch {
    return null;
  }
}

/**
 * Obtém informações de espaço em disco de todos os volumes (interno e externos)
 */
export async function getAllVolumesInfo(): Promise<VolumeInfo[]> {
  const volumes: VolumeInfo[] = [];

  // Volume interno (disco raiz)
  const rootInfo = await getVolumeInfo("/");
  if (rootInfo) {
    rootInfo.name = "Macintosh HD";
    volumes.push(rootInfo);
  }

  // Volumes externos
  const externalVolumes = await getExternalVolumes();
  for (const volumePath of externalVolumes) {
    const info = await getVolumeInfo(volumePath);
    if (info) {
      volumes.push(info);
    }
  }

  return volumes;
}

/**
 * Determina em qual volume um caminho está localizado
 */
export function getVolumeForPath(path: string): string {
  // Se o caminho começa com /Volumes/, extrai o nome do volume
  if (path.startsWith("/Volumes/")) {
    const parts = path.split("/");
    if (parts.length >= 3) {
      return `/Volumes/${parts[2]}`;
    }
  }
  // Caso contrário, está no disco interno
  return "/";
}

/**
 * Informações de espaço liberável por volume
 */
export interface VolumeCleanableInfo {
  volumePath: string;
  volumeName: string;
  totalSize: number;
  itemCount: number;
}

/**
 * Agrupa resultados do scan por volume
 */
export function groupScanResultsByVolume(
  results: Array<{ items: Array<{ path: string; size: number }> }>
): Map<string, VolumeCleanableInfo> {
  const volumeMap = new Map<string, VolumeCleanableInfo>();

  for (const result of results) {
    for (const item of result.items) {
      const volumePath = getVolumeForPath(item.path);
      
      if (!volumeMap.has(volumePath)) {
        // Determina o nome do volume
        let volumeName = "Macintosh HD";
        if (volumePath.startsWith("/Volumes/")) {
          volumeName = volumePath.split("/").pop() || volumePath;
        }
        
        volumeMap.set(volumePath, {
          volumePath,
          volumeName,
          totalSize: 0,
          itemCount: 0,
        });
      }

      const volumeInfo = volumeMap.get(volumePath)!;
      volumeInfo.totalSize += item.size;
      volumeInfo.itemCount += 1;
    }
  }

  return volumeMap;
}
