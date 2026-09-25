import { appendFile, readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function renderVerificationSummary(report) {
  if (!report) return '# Verification summary\n\nReport unavailable.\n';

  const duration = (stage) => {
    if (!stage.startedAt || !stage.finishedAt) return 'incomplete';
    return `${((Date.parse(stage.finishedAt) - Date.parse(stage.startedAt)) / 1000).toFixed(1)} s`;
  };
  const result = report.assertionsPassed ? 'PASS' : 'FAIL';
  const stages = (report.stages ?? []).map((stage) => {
    const name = (stage.command ?? 'unknown').replace(/^npm run /, '');
    const status = stage.exitCode === 0 ? 'passed' : stage.exitCode == null ? 'incomplete' : `failed (${stage.exitCode})`;
    return `| ${name.replaceAll('|', '\\|')} | ${duration(stage)} | ${stage.cached ? 'cached' : status} |`;
  });
  const resources = report.supabase?.resources ?? {};
  const metric = (value, suffix) => Number.isFinite(value) ? `${value.toFixed(1)}${suffix}` : 'unavailable';

  return [
    '# Verification summary',
    '',
    `- Result: **${result}**`,
    `- Total time: ${metric(report.elapsedSeconds, ' s')}`,
    `- Supabase: ${report.supabase?.projectId ?? 'unavailable'} (${report.supabase?.testMode ?? 'mode unavailable'})`,
    '',
    '| Stage | Time | Status |',
    '| --- | ---: | --- |',
    ...(stages.length ? stages : ['| No stages recorded | unavailable | unavailable |']),
    '',
    '## Supabase resources',
    '',
    `- Peak memory: ${metric(resources.peakMemoryMiB, ' MiB')}`,
    `- Peak CPU: ${metric(resources.peakCpuPercent, '%')}`,
    `- Peak containers: ${Number.isFinite(resources.peakContainerCount) ? resources.peakContainerCount : 'unavailable'}`,
    `- Samples: ${Number.isFinite(resources.sampleCount) ? resources.sampleCount : 0}`,
    '',
  ].join('\n');
}

async function findLatestReport(artifactRoot) {
  const reports = [];
  for (const entry of await readdir(artifactRoot, { withFileTypes: true }).catch(() => [])) {
    if (!entry.isDirectory() || !entry.name.startsWith('verify-')) continue;
    const path = resolve(artifactRoot, entry.name, 'report.json');
    try {
      const report = JSON.parse(await readFile(path, 'utf8'));
      reports.push({ path, report });
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  return reports.sort((a, b) => Date.parse(b.report.startedAt) - Date.parse(a.report.startedAt))[0];
}

async function main() {
  const artifactRoot = resolve('artifacts');
  const latest = await findLatestReport(artifactRoot);
  const markdown = renderVerificationSummary(latest?.report);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, markdown);
  else process.stdout.write(markdown);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
