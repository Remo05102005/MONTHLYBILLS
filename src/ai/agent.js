import { ASSISTANT, HELPERS } from './agents';
import { AiError } from './callModel';
import outputTools from './outputs';

const HISTORY = 12;
const MAX_CALLS = 40; // to the model for one question, helpers included
const KEPT_BACK = 5; // of these, so that the assistant can still answer when helpers used up the rest
const stopped = () => new DOMException('Stopped', 'AbortError');

const textOf = (content) =>
  (content?.parts || []).filter((part) => part.text && !part.thought).map((part) => part.text).join('').trim();

// "I'm looking into it" is not an answer. The words are only a hint: the model itself is asked whether it is done.
const PROMISE = new RegExp([
  String.raw`\b(let me|let['’]s|i['’]?ll|i will|i['’]?m|i am|we['’]?ll|going to)\b(?! know)[^.?!\n]{0,50}\b(look|check|find|search|see|analy[sz]|compar|review|calculat|add(ing)? up|go(ing)? (through|over)|pull|dig|get|fetch|gather|prepar|work|stud|put|show|draw)`,
  String.raw`\b((one|just a) (moment|second|minute|sec)|please wait|hold on|working on it)\b`,
  String.raw`chust(a|u)|choost|okk?a nimisham|చూస్త|వెతుకు|ఒక్క నిమిషం`,
  String.raw`(\.\.\.|…|:)$`,
].join('|'), 'i');
const soundsUnfinished = (text) => text.length < 600 && PROMISE.test(text);
const DONE = /^\W*done\W*$/i;
const CHECK = `(From the app, not from the person) You stopped, and the person has only your last message. If it fully answers the question, or asks for something you really need, reply with the single word DONE. If not, go on now: use your tools and then write the complete answer.`;
const LAST = 'This is the last step. You cannot look up more. Write the complete answer now from what you have found, and say what is missing.';

const longer = (a, b) => (a.length > b.length ? a : b);

const withPhoto = (photo, text) => [...(photo ? [{ inlineData: { mimeType: photo.mimeType, data: photo.data } }] : []), { text }];

// Only the newest photo goes along, so that "and what else is on it?" works without sending every photo each time.
const toContents = (history, hasPhoto) => {
  const recent = history.slice(-HISTORY);
  const newest = hasPhoto ? -1 : recent.reduce((found, m, i) => (m.photo ? i : found), -1);
  return recent.map(({ type, content, photo }, i) => ({
    role: type === 'user' ? 'user' : 'model',
    parts: withPhoto(i === newest && photo, String(content || '-').slice(0, 4000)),
  }));
};

/** What everyone who works on one question shares. Results stay in here; the model only gets their id. */
const makeContext = () => {
  const results = new Map();
  let steps = 0;
  return {
    nextStep: () => { steps += 1; return steps; },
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

// What a step says about itself is only decoration: a strange argument must not stop the work.
const tell = (describe, value) => {
  try {
    return String(describe?.(value) || '').slice(0, 120);
  } catch (error) {
    return '';
  }
};

/** Runs one tool, and tells the person what is being done and what came out: onStep({ id, label, detail, found, state }). */
const runTool = async (tool, args, context, { confirm, onStep }) => {
  const step = { id: context.nextStep(), label: tool.label, detail: tell(tool.about, args) };
  const report = (state, more) => onStep({ ...step, ...more, state });
  report('doing');
  const answer = await applyTool(tool, args, context, { confirm, onSaving: () => report('doing', { label: 'Saving' }) });
  if (answer.error) report('failed');
  else if (answer.status === 'declined') report('failed', { found: 'not saved' });
  else report('done', { found: answer.status === 'saved' ? 'saved' : tell(tool.found, answer) });
  return answer;
};

const applyTool = async (tool, args, context, { confirm, onSaving }) => {
  try {
    if (tool.run) return await tool.run(args, context);
    if (tool.show) {
      const block = tool.show(args, context);
      // The same thing twice would only fill the screen.
      if (!context.blocks.some((b) => JSON.stringify(b) === JSON.stringify(block))) context.blocks.push(block);
      return { status: 'shown', message: 'The person sees it. If you have not written the answer in words yet, write it now, in full.' };
    }
    // What the person sees and what is saved come from the same checked values.
    const change = await tool.prepare(args);
    if (!(await confirm({ title: change.title, lines: change.lines }))) {
      return { status: 'declined', message: 'The person did not want this. Nothing was saved.' };
    }
    onSaving();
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
  let worked = false; // a tool was used
  let held = ''; // an answer that may be only a promise
  let checks = 0;

  for (let step = 1; step <= agent.maxSteps; step += 1) {
    if (context.calls >= (agent === ASSISTANT ? MAX_CALLS : MAX_CALLS - KEPT_BACK)) throw new AiError('failed');
    context.calls += 1;
    const last = step === agent.maxSteps || context.calls === MAX_CALLS;
    const request = {
      job: agent.job,
      ...(model && { model }),
      systemInstruction: { parts: [{ text: `${agent.instructions(now)}${last ? `\n\n${LAST}` : ''}` }] },
      contents,
      tools: [{ functionDeclarations: tools.map((t) => t.declaration) }],
      // The last step has to be an answer.
      ...(last && { toolConfig: { functionCallingConfig: { mode: 'NONE' } } }),
    };
    let answer;
    try {
      answer = await callModel(request, signal);
    } catch (error) {
      // Only the question whether it was done got no reply. The answer itself is there.
      if (held && !signal?.aborted && !soundsUnfinished(held)) return held;
      throw error;
    }
    if (signal?.aborted) throw stopped();
    const { content } = answer;
    model = answer.model;

    const calls = (content?.parts || []).filter((part) => part.functionCall).map((part) => part.functionCall);
    const text = textOf(content);
    if (!calls.length) {
      if (held && DONE.test(text)) return held;
      const words = longer(early, text);
      const unfinished = soundsUnfinished(words) || /TOOL_CALL|FUNCTION_CALL/.test(answer.finishReason);
      // Without any look at the records, a few words can be a promise in any language.
      const doubtful = unfinished || (!worked && !checks && words.length < 280 && !words.endsWith('?'));
      if (words && doubtful && !last && checks < 3) {
        checks += 1;
        held = words;
        early = '';
        contents.push(content?.parts?.length ? content : { role: 'model', parts: [{ text: words }] }, { role: 'user', parts: [{ text: CHECK }] });
        continue;
      }
      if (words && unfinished && (!worked || checks >= 3)) throw new AiError('unfinished');
      if (words) return answer.finishReason === 'MAX_TOKENS' ? `${words}…\n\n(This answer became too long and was cut. Ask me to go on.)` : words;
      emptyAnswers += 1;
      if (emptyAnswers > 2 || last) throw new AiError('failed');
      continue;
    }

    if (held) {
      onStep({ id: context.nextStep(), label: held.slice(0, 240), state: 'said' });
      held = '';
    }
    worked = true;
    contents.push(content); // unchanged: Gemini checks its own signatures in here
    const picked = calls.map((call) => tools.find((t) => t.declaration.name === call.name));
    // Some models write the answer beside the charts, and after them nothing or only a closing line.
    const answered = picked.every((tool) => tool?.show);
    const isAnswer = answered && !soundsUnfinished(text);
    if (!answered) early = '';
    else if (isAnswer) early = longer(early, text);
    if (text && !isAnswer) onStep({ id: context.nextStep(), label: text.slice(0, 240), state: 'said' });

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
  label: 'Studying this more closely',
  about: ({ helper }) => HELPERS[helper]?.label,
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
      tools: tools.filter((t) => t.run),
      // What a helper says is for the assistant. What it looks at is worth seeing.
      onStep: (step) => step.state !== 'said' && shared.onStep(step),
    });
    return { findings };
  },
});

/**
 * Answers one question. photo, if there is one, is { mimeType, data } (see utils/photo.js). Returns { text, blocks }, where blocks are charts, lists and buttons (see outputs.js).
 * onStep(step) is called when a step begins and again, with the same id, when it ends.
 * confirm({ title, lines }) must resolve to true before anything is written.
 */
export default async function runAgent({ question, photo, history = [], tools, callModel, confirm, onStep = () => {}, signal, now = new Date() }) {
  const context = makeContext();
  const shared = { context, callModel, confirm, onStep, signal, now };
  try {
    const text = await runLoop({
      ...shared,
      agent: ASSISTANT,
      contents: [...toContents(history, Boolean(photo)), { role: 'user', parts: withPhoto(photo, question) }],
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
