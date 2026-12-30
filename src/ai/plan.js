// A task with several parts gets a plan. The person sees it as a checklist, and runLoop in agent.js
// does not take an answer as the last one while a part is still open.

const STATES = ['open', 'done', 'skipped'];
const listOf = (steps) => (Array.isArray(steps) ? steps : []);

/** The parts that nobody has finished yet. */
export const openParts = (steps) => listOf(steps).filter((s) => !['done', 'skipped'].includes(s?.state)).map((s) => String(s?.task || '').slice(0, 200));

const planTool = {
  plan: true,
  label: 'Planning the work',
  declaration: {
    name: 'plan_work',
    description: 'Your checklist for a task with several parts or steps. The person sees it. Call it first with every part they asked for, and again with the whole list when parts are finished, together with your next calls. Not for a simple question or a single record.',
    parameters: {
      type: 'object',
      properties: {
        steps: {
          type: 'array',
          description: 'Every part, 2 to 12',
          items: {
            type: 'object',
            properties: {
              task: { type: 'string', description: 'A few plain words, in the language of the person' },
              state: { type: 'string', enum: STATES, description: 'done: finished and checked. skipped: not possible, or the person did not want it' },
            },
            required: ['task', 'state'],
          },
        },
      },
      required: ['steps'],
    },
  },
  run: async ({ steps }, context) => {
    const plan = listOf(steps).slice(0, 12)
      .map((s) => ({ task: String(s?.task || '').trim().slice(0, 120), state: STATES.includes(s?.state) ? s.state : 'open' }))
      .filter((s) => s.task);
    if (!plan.length) throw new Error('steps must list the parts, each with a task and a state');
    context.plan = plan;
    const open = openParts(plan);
    return { status: 'noted', open, message: open.length ? 'Go on with the open parts now.' : 'Now write the complete answer.' };
  },
};

export default planTool;
