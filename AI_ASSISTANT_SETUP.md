# The AI assistant (Subbarao)

The person asks in plain words. The model picks the tools it needs, the app runs them, and the model answers.
Anything that adds or changes a record is shown first and saved only after a tap on Save. No tool can delete.

- `netlify/functions/ai.mjs`: the only place that talks to Gemini. It holds the key and answers signed-in users only.
  It also decides which model does which job, and which one follows when a model is busy or retired.
- `src/ai/agents.js`: who does the work. The assistant talks with the person. Helpers study one part of a large question, only read, and report back. To add a helper, add it to `HELPERS`.
- `src/ai/tools.js`: the tools for records. To teach the assistant something new, add a tool here; nothing else has to change.
- `src/ai/outputs.js`: the ways to show an answer: numbers, charts, lists and follow-up buttons.
- `src/ai/agent.js`: the loop that all agents share.
- `src/components/AIAssistant.js` and `AssistantBlocks.js`: the chat, and how it draws the outputs.

No record is in the prompt. The model asks for totals or for at most 25 records at a time. The full result stays in the
app under a `result_id`, and charts and lists are drawn from there, so the model cannot make up a figure in them.
One question uses at most 16 calls to a model, helpers included. Each person has 100 calls a day, counted in Netlify Blobs.

## AI key

1. Make a key at https://aistudio.google.com/apikey
2. In Netlify, open Project configuration, Environment variables, and add it as `GEMINI_API_KEY`.
3. Deploy again. `/api/ai` then says `{"ready":true}`, and `/api/ai?models` lists the models the key can use.

Never put `REACT_APP_` in front of the name: such values are built into the public site.
On Netlify plans with the AI Gateway, Netlify provides a key by itself when none is set.

For local work, run `netlify dev` instead of `npm start`.
