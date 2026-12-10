import {
  createContentReader,
  createEmailService,
  createEmailTemplateReader,
  createMemoryEmailSender,
  createMemoryRepositories,
  type EmailClock,
  type EmailLogEntry,
  type EmailSender,
  type Repositories,
} from "../src/index";
import { seedContent } from "../src/seed/seed";

export const readersOf = (repositories: Repositories) => ({
  templates: createEmailTemplateReader(repositories),
  content: createContentReader(repositories),
});

const now = "2026-12-10T09:00:00.000Z";

export async function setup(
  options: {
    wrap?: (r: Repositories) => Repositories;
    connection?: string | undefined;
    createSender?: (connection: string) => EmailSender;
  } = {},
) {
  const memory = createMemoryRepositories();
  await seedContent(memory, now);
  const sender = createMemoryEmailSender();
  const waits: number[] = [];
  const logs: EmailLogEntry[] = [];
  const clock: EmailClock = {
    wait: (ms) => {
      waits.push(ms);
      return Promise.resolve();
    },
  };
  const service = createEmailService({
    ...readersOf((options.wrap ?? ((r) => r))(memory)),
    clock,
    connection: () =>
      "connection" in options ? options.connection : "endpoint=test",
    createSender: options.createSender ?? (() => sender),
    log: (entry) => logs.push(entry),
  });
  return { service, sender, waits, logs, memory };
}
