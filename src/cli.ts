#!/usr/bin/env bun
import { parseArgs } from 'node:util';
import { readFile, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { convertEml, type OutputFormat } from './index';

function usage(): string {
  return `Usage: email-converter <input.eml> -o <output.pdf|output.png>

  -o, --output <path>   Output file (extension determines format: .pdf or .png)
  -h, --help            Show this help
`;
}

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    args: Bun.argv.slice(2),
    allowPositionals: true,
    options: {
      output: { type: 'string', short: 'o' },
      help: { type: 'boolean', short: 'h' },
    },
  });

  if (values.help) {
    process.stdout.write(usage());
    return;
  }

  if (positionals.length === 0) {
    process.stderr.write(usage());
    process.exit(1);
  }

  if (positionals.length > 1) {
    process.stderr.write(`Error: expected one input file, got ${positionals.length}\n`);
    process.exit(1);
  }

  const input = positionals[0]!;
  const output = values.output;
  if (!output) {
    process.stderr.write('Error: --output/-o is required\n');
    process.exit(1);
  }

  const ext = extname(output).toLowerCase();
  let format: OutputFormat;
  if (ext === '.pdf') format = 'pdf';
  else if (ext === '.png') format = 'png';
  else {
    process.stderr.write(`Error: output must end in .pdf or .png (got '${ext || 'no extension'}')\n`);
    process.exit(1);
  }

  const eml = await readFile(input);
  const out = await convertEml(eml, format);
  await writeFile(output, out);
  process.stdout.write(`Wrote ${output} (${out.byteLength} bytes)\n`);
}

main().catch((err) => {
  process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
