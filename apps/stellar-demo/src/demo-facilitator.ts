// One command for the demo: the reference x402 facilitator and the agent, in one terminal.
//
//   CARD_LINK='https://…/hold#C…' bun run --cwd apps/stellar-demo demo:facilitator
//   API_URL=https://<the API> to prepare the card's payments on the deployed API.
//
// It starts `facilitator.ts`, waits until it listens, then runs `agent.ts` with FACILITATOR_URL
// pointing at it, so the sample provider's payments are verified and settled by `@x402/stellar`.
// Each line is marked with who wrote it, and the facilitator stops when the agent does.

const PORT = process.env.FACILITATOR_PORT ?? "4021";
if (!process.env.CARD_LINK) {
  console.error("Set CARD_LINK to the link of an agent card that may pay Data API.");
  process.exit(1);
}

const here = new URL(".", import.meta.url).pathname;

/** Print a child's output a line at a time, each line marked with who wrote it. */
async function pipe(
  stream: ReadableStream<Uint8Array>,
  mark: string,
  seen?: (line: string) => void,
) {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const chunk of stream) {
    rest += decoder.decode(chunk, { stream: true });
    const lines = rest.split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      console.log(`${mark} ${line}`);
      seen?.(line);
    }
  }
  if (rest.trim()) console.log(`${mark} ${rest}`);
}

const facilitator = Bun.spawn(["bun", `${here}facilitator.ts`], {
  env: { ...process.env, PORT },
  stdout: "pipe",
  stderr: "pipe",
});
const listening = new Promise<void>((resolve) => {
  void pipe(
    facilitator.stdout,
    "[facilitator]",
    (l) => l.includes("http://localhost") && resolve(),
  );
  void pipe(facilitator.stderr, "[facilitator]");
});
const late = setTimeout(() => {
  console.error("The facilitator did not start within 30 s.");
  facilitator.kill();
  process.exit(1);
}, 30_000);
await listening;
clearTimeout(late);

const agent = Bun.spawn(["bun", `${here}agent.ts`], {
  env: { ...process.env, FACILITATOR_URL: `http://localhost:${PORT}` },
  stdout: "pipe",
  stderr: "pipe",
});
await Promise.all([pipe(agent.stdout, "[agent]      "), pipe(agent.stderr, "[agent]      ")]);
const code = await agent.exited;
facilitator.kill();
process.exit(code);
