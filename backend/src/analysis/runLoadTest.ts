import { runLocalLoadAndConcurrencyTest } from "./loadTestRunner";

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const parseNum = (prefix: string): number | undefined => {
    const val = argv.find((a) => a.startsWith(prefix))?.slice(prefix.length).trim();
    if (!val) return undefined;
    const n = Number(val);
    return Number.isInteger(n) && n > 0 ? n : undefined;
  };

  const summary = await runLocalLoadAndConcurrencyTest({
    totalSustainedRequests: parseNum("--requests="),
    sustainedConcurrency: parseNum("--concurrency="),
    maxConcurrent: parseNum("--max-concurrent="),
    rateLimitMaxRequests: parseNum("--rate-limit="),
  });

  console.log(JSON.stringify(summary, null, 2));
}

if (require.main === module) {
  main().catch((err) => {
    console.error(
      JSON.stringify({
        level: "error",
        message: err instanceof Error ? err.message : "Load test failed",
      }),
    );
    process.exit(1);
  });
}
