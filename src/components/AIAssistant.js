import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle,
  IconButton, List, ListItem, ListItemButton, ListItemText, Paper, Snackbar, TextField, Tooltip, Typography,
  useMediaQuery, useTheme,
} from '@mui/material';
import {
  AddCommentOutlined as NewChatIcon, ArrowBack as BackIcon, Close as CloseIcon, DeleteOutline as DeleteIcon,
  History as HistoryIcon, Send as SendIcon, Stop as StopIcon,
} from '@mui/icons-material';
import { endOfMonth, format, startOfMonth } from 'date-fns';
import AssistantBlocks, { nextQuestions } from './AssistantBlocks';
import AssistantEdit, { editsOf } from './AssistantEdit';
import AssistantText from './AssistantText';
import AttachButton, { Attachment, AttachmentPreview } from './AttachButton';
import { LiveSteps, PastSteps, withStep } from './AssistantSteps';
import Munim from './Munim';
import { DISPLAY, GROUND, ON_CLOTH, flourish, table, cloth, page as paper, stitchedEdge } from '../khata';
import runAgent from '../ai/agent';
import callModel from '../ai/callModel';
import makeTools from '../ai/tools';
import { useAuth } from '../contexts/AuthContext';
import { createChatSession, deleteChatSession, getChatSession, getChatSessions, saveConversation } from '../firebase/sessions';
import { refreshTransactionsByMonth } from '../store/transactionSlice';
import { isPicture } from '../utils/attachment';
import { withShortLimit } from '../utils/withTimeLimit';

const EXAMPLES = ['Explain my spending this month in detail', 'Compare this month with last month', 'Add ₹50 for milk today'];

const FILE_QUESTION = 'Add what is in this';

const dateText = (value) => {
  const date = new Date(value);
  return value && !isNaN(date) ? format(date, 'd MMM yyyy') : '';
};

const Bubble = ({ message }) => {
  const mine = message.type === 'user';
  return (
    <Box sx={{ display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start', gap: 1, mb: 1.75 }}>
      {!mine && <Munim size={32} sx={{ mt: 0.25 }} />}
      <Paper
        elevation={0}
        role={message.failed && !mine ? 'alert' : undefined}
        sx={{
          px: 1.75,
          py: 1.25,
          minWidth: 0,
          maxWidth: mine ? '85%' : 'calc(100% - 40px)',
          // His words are on paper, yours on a slip of cloth.
          ...(mine ? { borderRadius: '10px 10px 2px 10px', ...cloth, boxShadow: '0 6px 14px -8px rgba(80, 20, 16, 0.6)' }
            : { ...paper, backgroundImage: 'none', borderRadius: '2px 10px 10px 10px', color: message.failed ? 'error.main' : 'text.primary' }),
        }}
      >
        {message.file && <Box sx={{ mb: 1 }}><Attachment file={message.file} sx={{ maxWidth: '100%', maxHeight: 200 }} /></Box>}
        <Typography component="div" sx={{ fontSize: '0.9375rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.55 }}>
          {mine ? message.content : <AssistantText text={message.content} fresh={message.fresh} />}
        </Typography>
      </Paper>
    </Box>
  );
};

// After a no it asks what to change. The answer is written in the message box, like everything else.
const ConfirmCard = ({ change, onAnswer, onReject }) => {
  const [values, setValues] = useState(null); // what is in the form; null while the card only shows the details
  const [problem, setProblem] = useState('');
  const [checking, setChecking] = useState(false);
  const open = useRef(true);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);
  const { fields = [], position } = change;

  const save = async () => {
    const edits = values ? editsOf(fields, values) : {};
    if (Object.keys(edits).length) {
      setChecking(true);
      setProblem('');
      try {
        await change.revise(edits);
      } catch (error) {
        if (open.current) { setProblem(error.message); setChecking(false); }
        return;
      }
      if (!open.current) return; // stopped in the meantime
    }
    onAnswer(true);
  };

  return (
    <Paper elevation={0} sx={{ ...paper, p: 2, mb: 1.5, maxWidth: 420, borderTop: '4px double', borderTopColor: 'primary.main' }} role="group" aria-label={change.title}>
      <Typography variant="h6" component="h3" sx={{ mb: 1, fontSize: '1.125rem' }}>
        {change.title}{position?.of > 1 && ` (${position.number} of ${position.of})`}
      </Typography>
      {values && <AssistantEdit fields={fields} values={values} onChange={setValues} disabled={checking} />}
      {problem && <Typography role="alert" variant="body2" color="error" sx={{ mt: 1 }}>{problem}</Typography>}
      {!values && change.lines.map(({ label, value, was }) => (
        <Box key={label} sx={{ display: 'flex', gap: 2, justifyContent: 'space-between', py: 0.25 }}>
          <Typography variant="body2" color="text.secondary">{label}</Typography>
          <Typography variant="body2" sx={{ textAlign: 'right', overflowWrap: 'anywhere', minWidth: 0 }}>
            {was && <Box component="s" sx={{ color: 'text.secondary', mr: 1 }}>{was}</Box>}
            {value}
          </Typography>
        </Box>
      ))}
      {change.rejected && <Typography variant="body2" role="status" sx={{ mt: 1.5, fontWeight: 600 }}>What should I change? Write it below.</Typography>}
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', mt: 1.5 }}>
        {values
          ? <Button disabled={checking} onClick={() => { setValues(null); setProblem(''); }}>Back</Button>
          : (
            <>
              {fields.length > 0 && <Button sx={{ mr: 'auto' }} onClick={() => setValues(Object.fromEntries(fields.map((f) => [f.name, f.value])))}>Edit</Button>}
              {change.rejected
                ? <Button onClick={() => onAnswer(false)}>Leave it out</Button>
                : <Button onClick={onReject}>Not right</Button>}
            </>
          )}
        <Button variant="contained" disabled={checking} onClick={save}>Save</Button>
      </Box>
    </Paper>
  );
};

const SubbaraoChat = ({ selectedMonth, isOpen, onClose }) => {
  const fullScreen = useMediaQuery(useTheme().breakpoints.down('sm'));
  const dispatch = useDispatch();
  const { currentUser } = useAuth();
  const uid = currentUser?.uid;

  const [messages, setMessages] = useState([]); // { type, content, file, blocks, failed, steps, seconds, fresh }
  const [input, setInput] = useState('');
  const [file, setFile] = useState(null); // goes with the next message; never stored
  const [steps, setSteps] = useState(null); // what it has done and is doing for this question; null when idle
  const [change, setChange] = useState(null); // see confirm in src/ai/agent.js, and rejected
  const [queued, setQueued] = useState([]); // written while it works, and not read by it yet
  const [followUp, setFollowUp] = useState(null); // written too late for the last answer
  const [sessions, setSessions] = useState([]);
  const [older, setOlder] = useState(null); // where the next past chats begin
  const [showHistory, setShowHistory] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [notice, setNotice] = useState(null);
  const running = useRef(null); // { controller, said, queue }
  // The chat in the database: its id, once it has one, and its last save. One save waits for the one before, also when
  // that one takes longer than anybody waits for it: two at once would give two messages the same number.
  const stored = useRef({ id: null, saved: Promise.resolve() });
  const cards = useRef(0);
  const field = useRef(null);
  const bottom = useRef(null);
  const lastQuestion = useRef(null);

  const month = useRef(selectedMonth);
  useEffect(() => { month.current = selectedMonth; }, [selectedMonth]);

  const tools = useMemo(() => uid && makeTools({
    uid,
    // The list behind the chat shows the new record right away.
    onChange: () => {
      const shown = month.current;
      if (shown) dispatch(refreshTransactionsByMonth({ startDate: startOfMonth(shown), endDate: endOfMonth(shown) }));
    },
  }), [uid, dispatch]);

  const stop = useCallback(() => running.current?.controller.abort(), []);
  useEffect(() => stop, [stop]);

  useEffect(() => {
    if (!isOpen) return;
    // An answer with charts can be longer than the screen: show it from its start.
    const answered = !steps && !change && messages[messages.length - 1]?.blocks;
    if (answered) lastQuestion.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    else bottom.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [messages, steps, change, queued, isOpen]);

  // Resolves with yes, no or { change: what should be different }, and with no when they stop.
  const confirm = (signal) => (asked) => new Promise((resolve) => {
    const answer = (reply) => {
      signal.removeEventListener('abort', refuse);
      setChange(null);
      resolve(reply);
    };
    const refuse = () => answer(false);
    if (signal.aborted) { resolve(false); return; }
    signal.addEventListener('abort', refuse);
    cards.current += 1;
    setChange({ ...asked, id: cards.current, answer });
  });

  const reject = () => {
    setChange((shown) => shown && { ...shown, rejected: true });
    field.current?.focus();
  };

  /** What the person writes while it works: about the record on the screen, or a new direction. */
  const steer = (text) => {
    const work = running.current;
    if (change) {
      work.said.push(text);
      setMessages((all) => [...all, { type: 'user', content: text }]);
      change.answer({ change: text });
    } else {
      work.queue.push(text);
      setQueued([...work.queue]);
    }
    setInput('');
  };

  const send = () => {
    const text = input.trim();
    if (text && running.current) steer(text);
    else ask(text, file);
  };

  const ask = async (text, attached = null) => {
    const typedText = text.trim();
    // The stored chat has only the sign and the name: the file itself is not kept.
    const sign = attached && (isPicture(attached) ? '📎' : `📎 ${attached.name}:`);
    const question = attached ? `${sign} ${typedText || FILE_QUESTION}` : typedText;
    if (!question || running.current || !uid) return;
    const controller = new AbortController();
    const work = { controller, said: [question], queue: [] };
    running.current = work;
    const words = {
      waiting: () => work.queue.length > 0,
      take: () => {
        const taken = work.queue.splice(0);
        if (taken.length) {
          work.said.push(...taken);
          setQueued([]);
          setMessages((all) => [...all, ...taken.map((content) => ({ type: 'user', content }))]);
        }
        return taken;
      },
    };
    const first = messages.length;
    const history = messages.filter((m) => !m.failed);
    setMessages((all) => [...all, { type: 'user', content: question, file: attached }]);
    setInput('');
    if (attached) setFile(null);
    let done = [];
    const began = Date.now();
    const onStep = (step) => { done = withStep(done, step); setSteps(done); };
    setSteps(done);

    let answer;
    try {
      answer = await runAgent({
        question, file: attached, history, tools, callModel, confirm: confirm(controller.signal), onStep, signal: controller.signal, words,
      });
      setMessages((all) => [...all, {
        type: 'ai', content: answer.text, blocks: answer.blocks, steps: done, seconds: Math.round((Date.now() - began) / 1000), fresh: true,
      }]);
    } catch (error) {
      const stopped = controller.signal.aborted;
      if (!stopped) console.error('The assistant failed:', error);
      const content = stopped ? 'Stopped.' : error.name === 'AiError' ? error.message : 'That did not work. Please try again.';
      // The question leaves the history with its failed answer.
      setMessages((all) => [...all.map((m, i) => (i < first ? m : { ...m, failed: true })), { type: 'ai', content, failed: true }]);
      if (!stopped) {
        setInput((typed) => typed || [typedText, ...work.said.slice(1)].filter(Boolean).join('\n'));
        if (attached) setFile((other) => other || attached);
      }
    }

    if (answer) {
      // The answer is on the screen already. A chat that could not be stored is no reason to show an error.
      try {
        const chat = stored.current;
        const { text: content, blocks } = answer;
        chat.saved = chat.saved.catch(() => {}).then(async () => {
          if (!chat.id) chat.id = await createChatSession(uid);
          await saveConversation(uid, chat.id, work.said.join('\n'), content, null, blocks.length ? { blocks } : null);
        });
        // Without internet the database never answers. The next question must not wait for that.
        await withShortLimit(chat.saved, 8);
      } catch (error) {
        console.error('This chat was not stored:', error);
      }
    }
    const unread = work.queue.join('\n');
    running.current = null;
    setQueued([]);
    setSteps(null);
    if (!unread) return;
    // Nothing that the person wrote is lost: it is the next question, or back in the message box.
    if (answer && !controller.signal.aborted) setFollowUp(unread);
    else setInput((typed) => [typed, unread].filter(Boolean).join('\n'));
  };

  // In an effect, so that it is asked with the last answer in the history.
  useEffect(() => {
    if (!followUp) return;
    setFollowUp(null);
    ask(followUp);
  }, [followUp]); // eslint-disable-line react-hooks/exhaustive-deps

  const newChat = () => {
    setFile(null);
    setMessages([]);
    stored.current = { id: null, saved: Promise.resolve() };
    setShowHistory(false);
  };

  const openHistory = async () => {
    setShowHistory(true);
    await loadSessions();
  };

  const loadSessions = async (before = null) => {
    try {
      const page = await withShortLimit(getChatSessions(uid, before));
      setSessions((all) => (before ? [...all, ...page.chats] : page.chats));
      setOlder(page.older);
    } catch (error) {
      console.error('The past chats were not loaded:', error);
      setNotice({ severity: 'error', text: 'The past chats could not be loaded. Please try again.' });
    }
  };

  const openSession = async (id) => {
    const session = await withShortLimit(getChatSession(uid, id)).catch(() => null);
    if (!session) {
      setNotice({ severity: 'error', text: 'This chat could not be opened. Please try again.' });
      return;
    }
    setMessages(session.conversations.filter(Boolean).flatMap((c) => [
      { type: 'user', content: c.query },
      { type: 'ai', content: c.response, blocks: c.blocks },
    ]));
    stored.current = { id, saved: Promise.resolve() };
    setShowHistory(false);
  };

  const removeSession = async () => {
    const { id } = toDelete;
    setToDelete(null);
    try {
      await withShortLimit(deleteChatSession(uid, id));
      setSessions((all) => all.filter((s) => s.id !== id));
      if (id === stored.current.id) newChat();
    } catch (error) {
      setNotice({ severity: 'error', text: error.timedOut ? 'No answer from the database. Look again later whether the chat is gone.' : 'The chat was not deleted. Please try again.' });
    }
  };

  const busy = Boolean(steps);
  // The answer is on the screen a moment before the chat is stored.
  const answerShown = messages[messages.length - 1]?.type === 'ai';
  const next = nextQuestions(messages[messages.length - 1]?.blocks);

  return (
    <>
      <Dialog
        open={Boolean(isOpen)}
        onClose={onClose}
        fullScreen={fullScreen}
        fullWidth
        maxWidth="sm"
        PaperProps={{ sx: { height: fullScreen ? '100%' : '80vh' } }}
      >
        <DialogTitle component="div" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, position: 'relative', pb: '32px', px: 1, pt: 'max(8px, env(safe-area-inset-top))', ...cloth, '&::after': stitchedEdge(), '& .MuiIconButton-root': { color: 'inherit' }, '& .MuiIconButton-root.Mui-disabled': { color: 'inherit', opacity: 0.45 } }}>
          {showHistory && <IconButton onClick={() => setShowHistory(false)} aria-label="Back to the chat"><BackIcon /></IconButton>}
          {!showHistory && <Munim size={42} sx={{ ml: 0.5, mr: 1 }} />}
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography component="h2" variant="h6" sx={{ lineHeight: 1.2 }}>{showHistory ? 'Past chats' : 'Subbarao'}</Typography>
            {!showHistory && <Typography variant="body2" noWrap sx={{ color: ON_CLOTH }}>{busy ? 'Looking through your book' : 'Keeper of your book'}</Typography>}
          </Box>
          {!showHistory && (
            <>
              <Tooltip title="New chat"><span>
                <IconButton onClick={newChat} disabled={busy || !messages.length} aria-label="New chat"><NewChatIcon /></IconButton>
              </span></Tooltip>
              <Tooltip title="Past chats"><span>
                <IconButton onClick={openHistory} disabled={busy} aria-label="Past chats"><HistoryIcon /></IconButton>
              </span></Tooltip>
            </>
          )}
          <IconButton onClick={onClose} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>

        <DialogContent sx={{ '&&': { p: 2 }, bgcolor: GROUND, backgroundImage: table }}>
          {showHistory ? (<>
            {sessions.length > 0 && (
              <List disablePadding sx={{ ...paper, mb: 1 }}>
                {sessions.map((s) => (
                  <ListItem
                    key={s.id}
                    divider
                    disablePadding
                    secondaryAction={<IconButton edge="end" onClick={() => setToDelete(s)} aria-label={`Delete the chat ${s.title}`}><DeleteIcon /></IconButton>}
                  >
                    <ListItemButton onClick={() => openSession(s.id)} sx={{ borderRadius: 2 }}>
                      <ListItemText primary={s.title} secondary={dateText(s.updatedAt || s.createdAt)} primaryTypographyProps={{ noWrap: true }} />
                    </ListItemButton>
                  </ListItem>
                ))}
              </List>
            )}
            {older && <Button fullWidth onClick={() => loadSessions(older)}>Show older chats</Button>}
            {!sessions.length && !older && (
              <Typography color="text.secondary" align="center" sx={{ py: 6 }}>No past chats yet</Typography>
            )}
          </>) : (
            <>
              {!messages.length && (
                <Box sx={{ ...paper, textAlign: 'center', px: 2, pt: 3, pb: 2.5, maxWidth: 440, mx: 'auto' }}>
                  <Munim size={104} sx={{ mx: 'auto', mb: 1.5 }} />
                  <Typography component="p" sx={{ fontFamily: DISPLAY, fontSize: '2rem', lineHeight: 1.2, mb: 1, display: 'flex', alignItems: 'center', '&::before': { ...flourish, table, ml: 0, mr: 1.5, transform: 'scaleX(-1)' }, '&::after': flourish }}>Namaste!</Typography>
                  <Typography color="text.secondary" sx={{ mb: 3 }}>
                    Ask about your money, tell me what to add, or send a photo or file of a bill.
                  </Typography>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, maxWidth: 340, mx: 'auto' }}>
                    {EXAMPLES.map((example) => (
                      <Button key={example} variant="outlined" sx={{ minHeight: 48, fontWeight: 500, color: 'text.primary' }} onClick={() => ask(example)}>{example}</Button>
                    ))}
                  </Box>
                </Box>
              )}
              {messages.map((message, i) => (
                <div key={i} ref={message.type === 'user' ? lastQuestion : undefined}>
                  <Bubble message={message} />
                  <AssistantBlocks blocks={message.blocks} />
                  <PastSteps steps={message.steps} seconds={message.seconds} />
                </div>
              ))}
              {!busy && next.length > 0 && (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
                  {next.map((question) => <Button key={question} size="small" variant="outlined" sx={{ textTransform: 'none' }} onClick={() => ask(question)}>{question}</Button>)}
                </Box>
              )}
              {busy && !answerShown && <LiveSteps steps={steps} waiting={Boolean(change)} />}
              {change && <ConfirmCard key={change.id} change={change} onAnswer={change.answer} onReject={reject} />}
              {queued.map((content, i) => <Bubble key={i} message={{ type: 'user', content }} />)}
              <div ref={bottom} />
            </>
          )}
        </DialogContent>

        {!showHistory && file && <AttachmentPreview file={file} onRemove={() => setFile(null)} />}
        {!showHistory && (
          <Box
            component="form"
            onSubmit={(e) => { e.preventDefault(); send(); }}
            sx={{ display: 'flex', alignItems: 'flex-end', gap: 1, p: 1.5, borderTop: '1px solid', borderColor: 'divider', pb: 'max(12px, env(safe-area-inset-bottom))' }}
          >
            <AttachButton
              disabled={busy}
              onFile={(picked) => { setFile(picked); setNotice(null); }}
              onError={(text) => setNotice({ severity: 'error', text })}
            />
            <TextField
              fullWidth
              multiline
              maxRows={4}
              size="small"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                // Not while a word is still being composed, as with Telugu keyboards.
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); }
              }}
              inputRef={field}
              placeholder={change ? 'What should I change?' : busy ? 'Add or change something' : 'Ask or add something'}
              inputProps={{ 'aria-label': 'Your message', maxLength: 2000 }}
              sx={{ '& .MuiInputBase-input': { fontSize: 16 } }}
            />
            {busy && <IconButton onClick={stop} aria-label="Stop"><StopIcon /></IconButton>}
            {(!busy || input.trim()) && <IconButton type="submit" color="primary" disabled={!input.trim() && !file} aria-label="Send"><SendIcon /></IconButton>}
          </Box>
        )}
      </Dialog>

      <Dialog open={Boolean(toDelete)} onClose={() => setToDelete(null)}>
        <DialogTitle>Delete this chat?</DialogTitle>
        <DialogContent><DialogContentText>Only the chat is deleted. Your expenses stay.</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setToDelete(null)}>Cancel</Button>
          <Button color="error" onClick={removeSession}>Delete</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(notice)} autoHideDuration={4000} onClose={() => setNotice(null)}>
        <Alert severity={notice?.severity || 'info'} onClose={() => setNotice(null)}>{notice?.text}</Alert>
      </Snackbar>
    </>
  );
};

export default SubbaraoChat;
