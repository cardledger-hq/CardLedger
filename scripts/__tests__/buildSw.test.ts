// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { collectPrecacheManifest, resolveBuildRevision } from '../buildSw';

const tempDirs: string[] = [];

function createTempRoot(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cardledger-sw-test-'));
    tempDirs.push(dir);
    return dir;
}

afterEach(() => {
    while (tempDirs.length > 0) {
        const dir = tempDirs.pop()!;
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

describe('scripts/buildSw', () => {
    it('reads revision from .next/BUILD_ID when available', () => {
        const root = createTempRoot();
        fs.mkdirSync(path.join(root, '.next'), { recursive: true });
        fs.writeFileSync(path.join(root, '.next/BUILD_ID'), 'build-abc-123\n');

        expect(resolveBuildRevision(root)).toBe('build-abc-123');
    });

    it('collects static chunks, public assets, and shell routes while excluding sw.js and source maps', () => {
        const root = createTempRoot();
        fs.mkdirSync(path.join(root, '.next/static/chunks'), { recursive: true });
        fs.mkdirSync(path.join(root, 'public/images'), { recursive: true });
        fs.writeFileSync(path.join(root, '.next/BUILD_ID'), 'rev-42');

        fs.writeFileSync(path.join(root, '.next/static/chunks/app-123.js'), 'console.log(1);');
        fs.writeFileSync(path.join(root, '.next/static/chunks/app-123.js.map'), '{}');
        fs.writeFileSync(path.join(root, 'public/images/card-placeholder.avif'), 'avif-bytes');
        fs.writeFileSync(path.join(root, 'public/sw.js'), '// generated sw');
        fs.writeFileSync(path.join(root, 'public/sw.js.map'), '{}');
        fs.writeFileSync(path.join(root, 'public/.DS_Store'), 'junk');

        const manifest = collectPrecacheManifest(root);
        const byUrl = new Map(manifest.map((entry) => [entry.url, entry.revision]));

        expect(byUrl.get('/_next/static/chunks/app-123.js')).toBeNull();
        expect(byUrl.has('/_next/static/chunks/app-123.js.map')).toBe(false);

        const placeholderRev = byUrl.get('/images/card-placeholder.avif');
        expect(typeof placeholderRev).toBe('string');
        expect(placeholderRev).toHaveLength(16);

        expect(byUrl.has('/sw.js')).toBe(false);
        expect(byUrl.has('/sw.js.map')).toBe(false);
        expect(byUrl.has('/.DS_Store')).toBe(false);

        expect(byUrl.get('/~offline')).toBe('rev-42');
        expect(byUrl.get('/')).toBe('rev-42');
        expect(byUrl.get('/about')).toBe('rev-42');
    });
});
