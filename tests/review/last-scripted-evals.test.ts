import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { answerIn } from '@/agent/answer';
import { single } from '@/agent/models';
import { findToken } from '@/server/tokens';
import { loadProfile } from '@/server/users';
import { localBackend } from '../../evals/http';
import { type Report, runEvals } from '../../evals/runner';
import { fakeModel, type Script } from '../agent/fake';

const archivePath = '../../evals/runs/2026-12-24T13-23-27-682Z-DiRUWB/report.json';
const archive = JSON.parse(readFileSync(new URL(archivePath, import.meta.url), 'utf8')) as Report;

it('runs all 40 intents and eight conversations through the current agent with recorded model steps', async () => {
  const backend = await localBackend();
  const scripts = new Map<string, Report['results'][number]['turns']>();
  const missing: string[] = [];
  const screens = new Map<string, string | undefined>();
  let caseIndex = 0;
  const report = await runEvals({
    ...backend,
    async start(profile) {
      const recorded = archive.results[caseIndex++]!;
      const token = await backend.start(profile);
      scripts.set(token, [...recorded.turns]);
      return token;
    },
    async run({ token, chat_id = randomUUID(), messages }) {
      if (!token || messages.length !== 1) throw new Error('Expected one message and a token');
      const [message] = messages as [string];
      const recorded = scripts.get(token)?.shift();
      if (recorded?.message !== message) missing.push(message);
      const { userId } = (await findToken(token))!;
      const profile = (await loadProfile(userId))!;
      const script: Script = (recorded?.reply.tool_calls ?? []).map(({ name, args }) => [[name, args]]);
      const question = recorded?.reply.question;
      if (question?.kind === 'clarify') script.push([['ask_user', { question: question.question, options: question.options }]]);
      if (recorded?.reply.text) script.push(recorded.reply.text);
      const opened = await answerIn({
        userId, profile, input: { id: chat_id, message, on_screen: screens.get(chat_id) }, brain: script.length ? single(fakeModel(script, 'scripted-archive')) : null,
      });
      if (!opened.ok) throw new Error(JSON.stringify(opened));
      const turn = await opened.play(() => undefined);
      screens.set(chat_id, turn.receipt?.receipt_id); // as the page and runGenie do
      return { token, chat_id, turns: [turn] };
    },
  }, { model: 'scripted-archive' });

  console.info(JSON.stringify({
    suites: report.suites,
    failures: report.results.filter(({ success }) => !success).map(({ id, data_conflict, failure, violations }) => ({
      id, data_conflict, failure, violations,
    })),
  }, null, 2));
  expect(missing).toEqual([]);
  expect(report.results.map(({ id }) => id)).toEqual(archive.results.map(({ id }) => id));
  expect(report.suites.sample).toMatchObject({ completed_cases: 40, task_successes: 34, orders_without_yes: 0 });
  expect(report.suites.multi_turn).toMatchObject({ completed_cases: 8, task_successes: 8, orders_without_yes: 0 });
  expect(report.results.filter(({ success }) => !success).map(({ id }) => id)).toEqual([5, 6, 15, 20, 29, 34]);
  expect(report.results.flatMap(({ violations }) => violations)).toEqual([]);
}, 60_000);
