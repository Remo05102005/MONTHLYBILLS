# The AI assistant (Subbarao)

The person asks in plain words. The model picks the tools it needs, the app runs them, and the model answers.
Anything that adds or changes a record is shown first and saved only after a tap on Save. No tool can delete.

- `netlify/functions/ai.mjs`: the only place that talks to Gemini. It holds the key and answers signed-in users only.
- `src/ai/tools.js`: the tools. To teach the assistant something new, add a tool here; nothing else has to change.
- `src/ai/agent.js`: the loop between the model and the tools.
- `src/components/AIAssistant.js`: the chat.

## AI key

1. Make a key at https://aistudio.google.com/apikey
2. In Netlify, open Project configuration, Environment variables, and add it as `GEMINI_API_KEY`.
3. Deploy again. `/api/ai` then says `{"ready":true}`.

Never put `REACT_APP_` in front of the name: such values are built into the public site.
On Netlify plans with the AI Gateway, Netlify provides a key by itself when none is set.

For local work, run `netlify dev` instead of `npm start`.
