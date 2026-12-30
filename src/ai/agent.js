import { ASSISTANT, HELPERS } from './agents';
import { AiError } from './callModel';
import outputTools from './outputs';

const HISTORY = 12;
const MAX_CALLS = 16; // to the model for one question, helpers included
const stopped = () => new DOMException('Stopped', 'AbortError');

const textOf = (content) =>
  (content?.parts || []).filter((part) => part.text && !part.thought).map((part) => part.text).join('').trim();

const toContents = (history) =>
  history.slice(-HISTORY).map(({ type, content }) => ({
    role: type === 'user' ? 'user' : 'model',
    parts: [{ text: String(content || '-').slice(0, 4000) }],
  }));

/** What everyone who works on one question shares. Results stay in here; the model only gets their id. */
const makeContext = () => {
  const results = new Map();
  return {
    calls: 0,
    blocks: [],
    saved: [],
    unsure: [],
    keep: (result) => {
      const id = `r${results.size + 1}`;
      results.set(id, result);
      return id;
    },
    result: (id) => {
      if (!results.has(id)) throw new Error(`There is no result ${id}. Read the records first`);
      return results.get(id);
    },
  };
};

const runTool = async (tool, args, context, { confirm, onStep }) => {
  try {
    onStep(tool.label);
    if (tool.run) return await tool.run(args, context);
    if (tool.show) {
      const block = tool.show(args, context);
      // The same thing twice would only fill the screen.
      if (!context.blocks.some((b) => JSON.stringify(b) === JSON.stringify(block))) context.blocks.push(block);
      return { status: 'shown' };
    }
    // What the person sees and what is saved come from the same checked values.
    const change = await tool.prepare(args);
    if (!(await confirm({ title: change.title, lines: change.lines }))) {
      return { status: 'declined', message: 'The person did not want this. Nothing was saved.' };
    }
    onStep('Saving');
    try {
      await change.save();
    } catch (error) {
      if (error.uncertain) context.unsure.push(change.done);
      throw error;
    }
    context.saved.push(change.done);
    return { status: 'saved', record: change.lines };
  } catch (error) {
    return { error: error.message || 'This did not work' };
  }
};

/** The loop of one agent: the model picks tools, the app runs them, until the model answers in words. */
const runLoop = async ({ agent, contents, tools, context, callModel, confirm, onStep, signal, now }) => {
  let model;
  let early = '';
  let emptyAnswers = 0;

  for (let step = 1; step <= agent.maxSteps; step += 1) {
    context.calls += 1;
    if (context.calls > MAX_CALLS) throw new AiError('failed');
    onStep('Thinking');
    const answer = await callModel({
      job: agent.job,
      ...(model && { model }),
      systemInstruction: { parts: [{ text: agent.instructions(now) }] },
      contents,
      tools: [{ functionDeclarations: tools.map((t) => t.declaration) }],
      // The last step has to be an answer.
      ...(step === agent.maxSteps && { toolConfig: { functionCallingConfig: { mode: 'NONE' } } }),
    }, signal);
    if (signal?.aborted) throw stopped();
    const { content } = answer;
    model = answer.model;

    const calls = (content?.parts || []).filter((part) => part.functionCall).map((part) => part.functionCall);
    const text = textOf(content);
    if (!calls.length) {
      if (text || early) return text || early;
      emptyAnswers += 1;
      if (emptyAnswers > 1) throw new AiError('failed');
      continue;
    }

    contents.push(content); // unchanged: Gemini checks its own signatures in here
    const picked = calls.map((call) => tools.find((t) => t.declaration.name === call.name));
    // Some models write the answer beside the charts and add nothing after them.
    early = picked.every((tool) => tool?.show) ? text : '';

    const responses = new Array(calls.length);
    const start = async (i) => {
      responses[i] = picked[i]
        ? await runTool(picked[i], calls[i].args || {}, context, { confirm, onStep })
        : { error: `There is no tool named ${calls[i].name}` };
    };
    const order = calls.map((_, i) => i);
    // Reading can happen at the same time. Changes come one after the other: never two questions on the screen.
    await Promise.all(order.filter((i) => !picked[i]?.prepare).map(start));
    for (const i of order.filter((n) => picked[n]?.prepare)) {
      if (signal?.aborted) throw stopped();
      await start(i);
    }
    if (signal?.aborted) throw stopped();
    contents.push({
      role: 'user',
      parts: calls.map((call, i) => ({ functionResponse: { ...(call.id && { id: call.id }), name: call.name, response: responses[i] } })),
    });
  }
  throw new AiError('failed');
};

const helperTool = (tools, shared) => ({
  label: 'Asking a helper',
  declaration: {
    name: 'ask_helper',
    description: `Gives one part of a large question to a helper that studies the records by itself. Several can work at once. ${Object.entries(HELPERS).map(([name, h]) => `${name}: ${h.about}.`).join(' ')}`,
    parameters: {
      type: 'object',
      properties: {
        helper: { type: 'string', enum: Object.keys(HELPERS) },
        task: { type: 'string', description: 'What to find out, with the period and everything else the helper must know' },
      },
      required: ['helper', 'task'],
    },
  },
  run: async ({ helper, task }) => {
    const agent = Object.keys(HELPERS).includes(helper) && HELPERS[helper];
    if (!agent || !task) throw new Error(`helper must be one of: ${Object.keys(HELPERS).join(', ')}, and task must say what to find out`);
    const findings = await runLoop({
      ...shared,
      agent,
      contents: [{ role: 'user', parts: [{ text: String(task).slice(0, 2000) }] }],
      // Only tools that read, whatever the list says.
      tools: tools.filter((t) => t.run && agent.toolNames.includes(t.declaration.name)),
      onStep: () => shared.onStep(agent.label),
    });
    return { findings };
  },
});

/**
 * Answers one question. Returns { text, blocks }, where blocks are charts, lists and buttons (see outputs.js).
 * confirm({ title, lines }) must resolve to true before anything is written.
 */
export default async function runAgent({ question, history = [], tools, callModel, confirm, onStep = () => {}, signal, now = new Date() }) {
  const context = makeContext();
  const shared = { context, callModel, confirm, onStep, signal, now };
  try {
    const text = await runLoop({
      ...shared,
      agent: ASSISTANT,
      contents: [...toContents(history), { role: 'user', parts: [{ text: question }] }],
      tools: [...tools, ...outputTools, helperTool(tools, shared)],
    });
    return { text, blocks: context.blocks };
  } catch (error) {
    // An error here would look as if nothing was saved, and the person would add it twice.
    const notes = [
      ...(context.saved.length ? [`Saved: ${context.saved.join('; ')}.`] : []),
      ...(context.unsure.length ? [`No answer from the database yet for: ${context.unsure.join('; ')}. Check your list before you add it again.`] : []),
    ];
    if (notes.length) return { text: notes.join(' '), blocks: [] };
    throw error;
  }
}
