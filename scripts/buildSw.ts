import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

export interface PrecacheManifestEntry {
    url: string;
    revision: string | null;
}

const STATIC_EXT_ALLOWLIST = new Set([
    '.js',
    '.css',
    '.html',
    '.ico',
    '.apng',
    '.png',
    '.avif',
    '.jpg',
    '.jpeg',
    '.jfif',
    '.pjpeg',
    '.pjp',
    '.gif',
    '.svg',
    '.webp',
    '.json',
    '.webmanifest',
    '.woff',
    '.woff2'
]);

const MAX_PRECACHE_FILE_BYTES = 2 * 1024 * 1024; // 2 MiB (matches Serwist/Workbox default)
const IGNORED_PUBLIC_FILES = new Set(['sw.js', 'sw.js.map']);
const ADDITIONAL_PRECACHE_URLS = ['/~offline', '/', '/about'] as const;

function walkFiles(dir: string): string[] {
    if (!fs.existsSync(dir)) return [];
    const results: string[] = [];
    const stack = [dir];

    while (stack.length > 0) {
        const current = stack.pop()!;
        const entries = fs.readdirSync(current, { withFileTypes: true });
        for (const entry of entries) {
            if (entry.name.startsWith('.')) continue;
            const fullPath = path.join(current, entry.name);
            if (entry.isDirectory()) {
                stack.push(fullPath);
            } else if (entry.isFile()) {
                results.push(fullPath);
            }
        }
    }

    return results.sort();
}

function encodePosixPath(relPath: string): string {
    return relPath.split(path.sep).map(encodeURIComponent).join('/');
}

function hashFile(filePath: string): string {
    const content = fs.readFileSync(filePath);
    return crypto.createHash('sha256').update(content).digest('hex').slice(0, 16);
}

export function resolveBuildRevision(rootDir: string, distDir = '.next'): string {
    const buildIdPath = path.join(rootDir, distDir, 'BUILD_ID');
    if (fs.existsSync(buildIdPath)) {
        const buildId = fs.readFileSync(buildIdPath, 'utf-8').trim();
        if (buildId) return buildId;
    }
    return crypto.randomUUID();
}

export function collectPrecacheManifest(
    rootDir: string,
    options: { distDir?: string; revision?: string } = {}
): PrecacheManifestEntry[] {
    const distDir = options.distDir ?? '.next';
    const revision = options.revision ?? resolveBuildRevision(rootDir, distDir);
    const seen = new Set<string>();
    const entries: PrecacheManifestEntry[] = [];

    const addEntry = (url: string, rev: string | null) => {
        if (seen.has(url)) return;
        seen.add(url);
        entries.push({ url, revision: rev });
    };

    // 1. Next.js content-hashed static build assets -> /_next/static/...
    const nextStaticDir = path.join(rootDir, distDir, 'static');
    for (const filePath of walkFiles(nextStaticDir)) {
        const ext = path.extname(filePath).toLowerCase();
        if (!STATIC_EXT_ALLOWLIST.has(ext)) continue;
        const stat = fs.statSync(filePath);
        if (stat.size > MAX_PRECACHE_FILE_BYTES) continue;

        const rel = encodePosixPath(path.relative(nextStaticDir, filePath));
        addEntry(`/_next/static/${rel}`, null);
    }

    // 2. Public static assets -> /... (content-hashed revision, never precaching sw.js itself)
    const publicDir = path.join(rootDir, 'public');
    for (const filePath of walkFiles(publicDir)) {
        const posixRel = path.relative(publicDir, filePath).split(path.sep).join('/');
        if (IGNORED_PUBLIC_FILES.has(posixRel)) continue;
        const stat = fs.statSync(filePath);
        if (stat.size > MAX_PRECACHE_FILE_BYTES) continue;

        addEntry(`/${encodePosixPath(path.relative(publicDir, filePath))}`, hashFile(filePath));
    }

    // 3. Key navigation shells (offline fallback + core static pages)
    for (const url of ADDITIONAL_PRECACHE_URLS) {
        addEntry(url, revision);
    }

    return entries;
}

export async function buildServiceWorker(rootDir: string = process.cwd()): Promise<{
    outFile: string;
    bytes: number;
    entryCount: number;
}> {
    const swSrc = path.join(rootDir, 'src/app/sw.ts');
    const outFile = path.join(rootDir, 'public/sw.js');

    if (!fs.existsSync(swSrc)) {
        throw new Error(`Service worker source not found at ${swSrc}`);
    }

    const manifestEntries = collectPrecacheManifest(rootDir);

    await esbuild.build({
        entryPoints: [swSrc],
        outfile: outFile,
        bundle: true,
        format: 'esm',
        platform: 'browser',
        target: ['es2020', 'chrome90', 'safari15', 'firefox90'],
        minify: true,
        treeShaking: true,
        sourcemap: false,
        define: {
            'process.env.NODE_ENV': '"production"',
            'self.__SW_MANIFEST': JSON.stringify(manifestEntries)
        }
    });

    const bytes = fs.statSync(outFile).size;
    return {
        outFile,
        bytes,
        entryCount: manifestEntries.length
    };
}

const isDirectRun =
    process.argv[1] !== undefined &&
    import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
    buildServiceWorker()
        .then(({ outFile, bytes, entryCount }) => {
            const relOut = path.relative(process.cwd(), outFile);
            console.log(
                `✓ (sw) Built ${relOut} (${(bytes / 1024).toFixed(2)} KiB, ${entryCount} precache entries)`
            );
        })
        .catch((err) => {
            console.error('✗ (sw) Failed to build service worker:', err);
            process.exit(1);
        });
}
