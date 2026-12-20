import { readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const readOption = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const source = resolve(root, readOption('--source') ?? process.env.RAG_API_REFERENCE_SOURCE ?? '../rag-lab/docs/decisions/api-reference.md');
const destination = resolve(root, readOption('--destination') ?? process.env.RAG_API_REFERENCE_DESTINATION ?? 'api-reference.md');
const startMarker = '<!-- frontend-only-notes:start -->';
const endMarker = '<!-- frontend-only-notes:end -->';

if (source === destination) throw new Error('Source and destination must be different files.');
const canonical = (await readFile(source, 'utf8')).replace(/\s+$/, '');
let notes = '';
try {
  const existing = await readFile(destination, 'utf8');
  const start = existing.indexOf(startMarker);
  const end = existing.indexOf(endMarker);
  if (start >= 0 && end > start) notes = existing.slice(start + startMarker.length, end).trim();
  else {
    const legacyStart = existing.indexOf('### Configuration and frontend coordination');
    if (legacyStart >= 0) notes = existing.slice(legacyStart).trim();
  }
} catch (error) {
  if (error?.code !== 'ENOENT') throw error;
}
const output = `${canonical}\n\n${startMarker}\n${notes}\n${endMarker}\n`;
const temporary = `${destination}.tmp-${process.pid}`;
await writeFile(temporary, output, 'utf8');
await rename(temporary, destination);
console.log(`Synchronized API reference: ${source} -> ${destination}`);
