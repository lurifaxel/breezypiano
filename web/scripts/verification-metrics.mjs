export function parseDockerStats(container, stats) {
  const cpuDelta = stats.cpu_stats.cpu_usage.total_usage - stats.precpu_stats.cpu_usage.total_usage;
  const systemDelta = stats.cpu_stats.system_cpu_usage - stats.precpu_stats.system_cpu_usage;
  const onlineCpus = stats.cpu_stats.online_cpus ?? stats.cpu_stats.cpu_usage.percpu_usage?.length ?? 1;
  const cache = stats.memory_stats.stats?.inactive_file ?? stats.memory_stats.stats?.cache ?? 0;
  return {
    container,
    memoryMiB: Math.max(0, stats.memory_stats.usage - cache) / 1048576,
    cpuPercent: systemDelta > 0 ? Math.max(0, cpuDelta / systemDelta * onlineCpus * 100) : 0,
  };
}

export function recordDockerStats(metrics, samples) {
  if (!samples.length) return;
  metrics.sampleCount += 1;
  metrics.containerNames = [...new Set([...metrics.containerNames, ...samples.map(({ container }) => container)])];
  metrics.peakContainerCount = Math.max(metrics.peakContainerCount, samples.length);
  metrics.peakMemoryMiB = Math.max(metrics.peakMemoryMiB, samples.reduce((sum, sample) => sum + sample.memoryMiB, 0));
  metrics.peakCpuPercent = Math.max(metrics.peakCpuPercent, samples.reduce((sum, sample) => sum + sample.cpuPercent, 0));
}
