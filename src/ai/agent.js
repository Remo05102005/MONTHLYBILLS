import { ASSISTANT, HELPERS } from './agents';
import { AiError } from './callModel';
import outputTools from './outputs';
import planTool, { openParts } from './plan';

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
const stillOpen = (parts) => `\nStill open in your plan: ${parts.join('; ')}. Do these now, or mark them with plan_work as done or skipped if they are.`;
const LAST = 'This is the last step. You cannot look up more. Write the complete answer now from what you have found, and say what is missing.';

// The person can write while the assistant works: { waiting(), take() }. It reads their words before its next step.
const SILENCE = { waiting: () => false, take: () => [] };
const STEER = '(From the app) The person wrote this while you were still working, and has not seen an answer yet. Follow it: where it differs from what they asked before, it counts, and otherwise do both. Charts and lists that you have shown were taken away again, so show those that still fit once more. If you have a plan, bring it up to date with plan_work.';
const NOT_SHOWN = { status: 'not_shown', message: 'Nothing was saved and the person was not asked about this one, because they wrote something new first. Follow their words, and propose this again if it still fits.' };

const longer = (a, b) => (a.length > b.length ? a : b);

const withFile = (file, text) => [...(file ? [{ inlineData: { mimeType: file.mimeType, data: file.data } }] : []), { text }];

// Only the newest file goes along, so that "and what else is on it?" works without sending every file each time.
const toContents = (history, hasFile) => {
  const recent = history.slice(-HISTORY);
  const newest = hasFile ? -1 : recent.reduce((found, m, i) => (m.file ? i : found), -1);
  return recent.reduce((all, { type, content, file }, i) => {
    const role = type === 'user' ? 'user' : 'model';
    const parts = withFile(i === newest && file, String(content || '-').slice(0, 4000));
    // What the person added while the assistant worked belongs to the same question.
    if (all.length && all[all.length - 1].role === role) all[all.length - 1].parts.push(...parts);
    else all.push({ role, parts });
    return all;
  }, []);
};

/** What everyone who works on one question shares. Results stay in here; the model only gets their id. */
const makeContext = (words) => {
  const results = new Map();
  let steps = 0;
  return {
    nextStep: () => { steps += 1; return steps; },
    words,
    calls: 0,
    blocks: [],
    plan: [],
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

/** The arguments with the person's edits: { amount: 60 }, or { 'records.1.amount': 60 } inside a list. */
const withEdits = (args, edits) => {
  const edited = JSON.parse(JSON.stringify(args)); // older phones have no structuredClone
  Object.entries(edits).forEach(([path, value]) => {
    const keys = path.split('.');
    const last = keys.pop();
    keys.reduce((node, key) => node[key], edited)[last] = value;
  });
  return edited;
};

/** Runs one tool, and tells the person what is being done and what came out: onStep({ id, label, detail, found, state }). */
const runTool = async (tool, args, context, { confirm, onStep, position }) => {
  if (tool.plan) {
    const answer = await applyTool(tool, args, context, {});
    // Always the same id: the list on the screen changes in its place.
    if (!answer.error) onStep({ id: 'plan', label: tool.label, state: 'plan', parts: context.plan });
    return answer;
  }
  const step = { id: context.nextStep(), label: tool.label, detail: tell(tool.about, args) };
  const report = (state, more) => onStep({ ...step, ...more, state });
  report('doing');
  const answer = await applyTool(tool, args, context, { confirm, position, onSaving: () => report('doing', { label: 'Saving' }) });
  if (answer.error) report('failed');
  else if (answer.status === 'declined') report('failed', { found: 'not saved' });
  else if (answer.status === 'change_wanted') report('failed', { found: 'you want it different' });
  else if (answer.status === 'not_shown') report('failed', { found: 'waits for what you wrote' });
  else report('done', { found: answer.status === 'saved' ? 'saved' : tell(tool.found, answer) });
  return answer;
};

const applyTool = async (tool, args, context, { confirm, onSaving, position }) => {
  try {
    if (tool.run) return await tool.run(args, context);
    if (tool.show) {
      const block = tool.show(args, context);
      // The same thing twice would only fill the screen.
      if (!context.blocks.some((b) => JSON.stringify(b) === JSON.stringify(block))) context.blocks.push(block);
      return { status: 'shown', message: 'The person sees it. If you have not written the answer in words yet, write it now, in full.' };
    }
    // What the person sees and what is saved come from the same checked values.
    let change = await tool.prepare(args);
    let edited = null;
    // The person's own corrections go through the same checks. A wrong one throws, and the card says why.
    const revise = async (edits) => {
      const revised = await tool.prepare(withEdits(args, edits));
      change = revised;
      edited = edits;
    };
    if (context.words.waiting()) return NOT_SHOWN;
    const reply = await confirm({ title: change.title, lines: change.lines, fields: change.fields, revise, position });
    if (reply?.change) {
      return {
        status: 'change_wanted',
        their_words: reply.change,
        message: 'Nothing was saved. The person wants this to be different, see their_words. Work that in, keep what they did not mention, and call the tool again so that they see the new version. Ask only if you cannot tell what they want. If they no longer want it, leave it.',
      };
    }
    // Only a clear yes saves.
    if (reply !== true) {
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
    return { status: 'saved', record: change.lines, ...(edited && { edited_by_the_person: edited }) };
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
    const { words } = context;
    if (agent !== ASSISTANT && words.waiting()) throw new Error('Not finished, because the person wrote something new');
    const added = agent === ASSISTANT ? words.take() : [];
    if (added.length) {
      // An answer that was being checked is out of date.
      if (held) contents.splice(-2);
      held = '';
      early = '';
      context.blocks.length = 0;
      contents.push({ role: 'user', parts: [...added.map((text) => ({ text })), { text: STEER }] });
    }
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
    // Written without knowing what the person has just added: think again, with their words.
    if (words.waiting() && !last) continue;

    const calls = (content?.parts || []).filter((part) => part.functionCall).map((part) => part.functionCall);
    const text = textOf(content);
    if (!calls.length) {
      if (held && DONE.test(text)) return held;
      const reply = longer(early, text);
      const unfinished = soundsUnfinished(reply) || /TOOL_CALL|FUNCTION_CALL/.test(answer.finishReason);
      const open = agent === ASSISTANT ? openParts(context.plan) : [];
      // Without any look at the records, a few words can be a promise in any language.
      const doubtful = unfinished || open.length > 0 || (!worked && !checks && reply.length < 280 && !reply.endsWith('?'));
      if (reply && doubtful && !last && checks < 3) {
        checks += 1;
        held = reply;
        early = '';
        contents.push(content?.parts?.length ? content : { role: 'model', parts: [{ text: reply }] }, { role: 'user', parts: [{ text: open.length ? CHECK + stillOpen(open) : CHECK }] });
        continue;
      }
      if (reply && unfinished && (!worked || checks >= 3)) throw new AiError('unfinished');
      if (reply) return answer.finishReason === 'MAX_TOKENS' ? `${reply}…\n\n(This answer became too long and was cut. Ask me to go on.)` : reply;
      emptyAnswers += 1;
      if (emptyAnswers > 2 || last) throw new AiError('failed');
      continue;
    }

    const picked = calls.map((call) => tools.find((t) => t.declaration.name === call.name));
    const isClosing = (tool, i) => tool?.plan && !openParts(calls[i].args?.steps).length;
    // Only the plan was ticked off: the answer from before is still the answer.
    if (held && picked.every(isClosing) && !soundsUnfinished(held)) {
      early = held;
      held = '';
    }
    if (held) {
      onStep({ id: context.nextStep(), label: held.slice(0, 240), state: 'said' });
      held = '';
    }
    worked = true;
    contents.push(content); // unchanged: Gemini checks its own signatures in here
    // Some models write the answer beside the charts, and after them nothing or only a closing line.
    const answered = picked.every((tool, i) => tool?.show || isClosing(tool, i));
    const isAnswer = answered && !soundsUnfinished(text);
    if (!answered) early = '';
    else if (isAnswer) early = longer(early, text);
    if (text && !isAnswer) onStep({ id: context.nextStep(), label: text.slice(0, 240), state: 'said' });

    const responses = new Array(calls.length);
    const changes = calls.map((_, i) => i).filter((i) => picked[i]?.prepare);
    const start = async (i) => {
      responses[i] = picked[i]
        ? await runTool(picked[i], calls[i].args || {}, context, { confirm, onStep, position: { number: changes.indexOf(i) + 1, of: changes.length } })
        : { error: `There is no tool named ${calls[i].name}` };
    };
    const order = calls.map((_, i) => i);
    // Reading can happen at the same time. Changes come one after the other: never two questions on the screen.
    await Promise.all(order.filter((i) => !picked[i]?.prepare).map(start));
    for (const i of changes) {
      if (signal?.aborted) throw stopped();
      // Their words about one change may be about the next one too.
      if (responses.some((r) => r?.status === 'change_wanted')) responses[i] = NOT_SHOWN;
      else await start(i);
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
 * Answers one question. file, if there is one, is { mimeType, data } (see utils/attachment.js). Returns { text, blocks }, where blocks are charts, lists and buttons (see outputs.js).
 * onStep(step) is called when a step begins and again, with the same id, when it ends.
 * confirm({ title, lines, fields, revise, position }) must resolve to true before anything is written.
 * { change: 'their words' } asks for a new version.
 * After edits on the card, revise(edits) has to succeed first; then the edited values are what is saved.
 * words gives what the person writes in the meantime, see SILENCE. What is not taken when this ends was not read.
 */
export default async function runAgent({ question, file, history = [], tools, callModel, confirm, onStep = () => {}, signal, words = SILENCE, now = new Date() }) {
  const context = makeContext(words);
  const shared = { context, callModel, confirm, onStep, signal, now };
  try {
    const text = await runLoop({
      ...shared,
      agent: ASSISTANT,
      contents: [...toContents(history, Boolean(file)), { role: 'user', parts: withFile(file, question) }],
      tools: [...tools, ...outputTools, planTool, helperTool(tools, shared)],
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
