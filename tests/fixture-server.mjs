import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { root, runTestSite, stageTestSite } from './test-site.mjs';

const port = process.argv[2];
const project = await stageTestSite('site');

const catalogueDir = join(project, 'src', 'lib', 'catalogue');
await cp(join(root, 'tests', 'fixtures', 'catalogue-records.ts'), join(catalogueDir, 'fixture-records.ts'));
await cp(join(root, 'tests', 'fixtures', 'fixture-document.pdf'), join(project, 'public', 'fixture-document.pdf'));
await writeFile(join(catalogueDir, 'repository.ts'), [
  "import { createInMemoryCatalogue } from './in-memory';",
  "import { fixtureProperties } from './fixture-records';",
  'export const publicCatalogue = createInMemoryCatalogue(fixtureProperties);',
].join('\n'));

const layoutPath = join(project, 'src', 'app', 'layout.tsx');
const layout = await readFile(layoutPath, 'utf8');
await writeFile(layoutPath, layout.replace('<SiteHeader />', '<p style={{ padding: 8, textAlign: "center", background: "#ffe8a8", color: "#252720" }}>TEST FIXTURES ONLY · SYNTHETIC INVENTORY</p><SiteHeader />'));

const child = runTestSite(project, port);
child.on('exit', (code) => { process.exitCode = code ?? 0; });
