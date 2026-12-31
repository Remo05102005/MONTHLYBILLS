import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Alert, Box, Button, Card, Checkbox, Chip, InputAdornment, List, ListItem, ListItemButton, ListItemText,
  Skeleton, Snackbar, TextField, Typography,
} from '@mui/material';
import { Search as SearchIcon } from '@mui/icons-material';
import { addTodoAsync, cleanupSubscription, deleteTodoAsync, fetchTodos, updateTodoAsync } from '../store/todoSlice';
import { auth } from '../firebase/config';
import useSaving from '../hooks/useSaving';
import { DISPLAY, FOIL, ON_CLOTH, foil, margin } from '../khata';
import Empty from '../components/Empty';
import Cover from '../components/Cover';
import TodoDialog from '../components/TodoDialog';
import WaitingNote from '../components/WaitingNote';
import { categoryLabel, dueOf, dueText, splitTodos } from '../utils/todoList';

const PAGE = 20;
const SEARCH_FROM = 8; // a shorter list is seen at a glance

const TodoRow = memo(({ todo, onToggle, onOpen }) => {
  const due = dueOf(todo);
  const isLate = due && !todo.completed && due < new Date();
  const title = todo.title || 'No title';
  return (
    <ListItem disablePadding divider>
      <Checkbox
        checked={!!todo.completed} onChange={() => onToggle(todo)} sx={{ p: 1.5 }}
        inputProps={{ 'aria-label': `${title}: done` }}
      />
      <ListItemButton onClick={() => onOpen(todo)} sx={{ pl: 2.25, minWidth: 0 }}>
        <ListItemText
          primary={title}
          primaryTypographyProps={{
            sx: { overflowWrap: 'anywhere', ...(todo.completed && { textDecoration: 'line-through', color: 'text.secondary' }) },
          }}
          secondary={(due || todo.category || todo.description) ? (
            <>
              {due && (
                <Box component="span" sx={{ color: isLate ? 'error.main' : undefined, fontWeight: isLate ? 600 : undefined }}>
                  {isLate ? 'Late: ' : ''}{dueText(due)}
                </Box>
              )}
              {due && todo.category ? ' · ' : ''}
              {todo.category ? categoryLabel(todo.category) : ''}
              {todo.description && (
                <Box
                  component="span"
                  sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' }}
                >
                  {todo.description}
                </Box>
              )}
            </>
          ) : null}
        />
      </ListItemButton>
    </ListItem>
  );
});

const TodoList = () => {
  const dispatch = useDispatch();
  const { todos, loaded } = useSelector((state) => state.todos);
  const { save, waiting } = useSaving();

  const [newTitle, setNewTitle] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [openId, setOpenId] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [doneLimit, setDoneLimit] = useState(PAGE);
  const [message, setMessage] = useState(null); // { text, isError, undo }

  useEffect(() => {
    if (auth.currentUser) dispatch(fetchTodos());
    return () => { dispatch(cleanupSubscription()); };
  }, [dispatch]);

  const usedCategories = useMemo(() => [...new Set(todos.map((t) => t.category).filter(Boolean))].sort(), [todos]);
  // The chosen category can go away with its last task
  const activeCategory = usedCategories.includes(category) ? category : '';
  const { open, done } = useMemo(
    () => splitTodos(todos, { search, category: activeCategory }),
    [todos, search, activeCategory],
  );
  const lateCount = todos.filter((t) => !t.completed && dueOf(t) && dueOf(t) < new Date()).length;
  const openCount = todos.filter((t) => !t.completed).length;
  const doneCount = loaded ? todos.length - openCount : 0;
  const isFiltered = !!(search.trim() || activeCategory);
  const openTodo = todos.find((t) => t.id === openId);

  const change = useCallback((id, changes, failed) => save(
    dispatch(updateTodoAsync({ id, todo: { ...changes, updatedAt: new Date().toISOString() } })).unwrap(),
    () => setMessage({ text: failed, isError: true }),
  ), [dispatch, save]);

  const handleToggle = useCallback((todo) => {
    const completed = !todo.completed;
    change(todo.id, { completed }, 'Not changed. Please try again.');
    setMessage(completed
      ? { text: 'Done', undo: () => { change(todo.id, { completed: false }, 'Not changed. Please try again.'); setMessage(null); } }
      : null);
  }, [change]);

  const handleOpen = useCallback((todo) => setOpenId(todo.id), []);

  const handleAdd = (e) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    const now = new Date().toISOString();
    setNewTitle('');
    setSearch('');
    setCategory('');
    save(
      dispatch(addTodoAsync({ title, completed: false, createdAt: now, updatedAt: now })).unwrap(),
      () => {
        setNewTitle((typed) => typed || title);
        setMessage({ text: 'Not added. Please try again.', isError: true });
      },
    );
  };

  const handleSave = (changes) => {
    setOpenId(null);
    change(openTodo.id, changes, 'Not saved. Please try again.');
  };

  const handleDelete = () => {
    setOpenId(null);
    save(
      dispatch(deleteTodoAsync(openTodo.id)).unwrap(),
      () => setMessage({ text: 'Not deleted. Please try again.', isError: true }),
    );
  };

  const rows = (list, count, showMore) => (
    <Card>
      <List disablePadding sx={{ backgroundImage: margin(48) }}>
        {list.slice(0, count).map((t) => <TodoRow key={t.id} todo={t} onToggle={handleToggle} onOpen={handleOpen} />)}
      </List>
      {list.length > count && <Button fullWidth onClick={showMore}>Show more ({list.length - count})</Button>}
    </Card>
  );

  return (
    <Box sx={{ maxWidth: 640, mx: 'auto' }}>
      <Cover
        lotus={['88% 40%', 190]}
        cover={(
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr auto', alignItems: 'center', columnGap: 2, rowGap: 1, px: 3, pt: 2.25, pb: 1.75, minHeight: 92 }}>
            <Box>
              <Typography variant="h5" component="h1">To-do</Typography>
              {loaded && openCount > 0 && (
                <Typography variant="body2" sx={{ color: ON_CLOTH }}>
                  {openCount} to do
                  {lateCount > 0 && <Box component="span" sx={{ color: '#FFD48A', fontWeight: 600 }}> · {lateCount} late</Box>}
                </Typography>
              )}
            </Box>
            {loaded && openCount > 0 && <Box aria-hidden sx={{ fontFamily: DISPLAY, ...foil, fontSize: '3.5rem', lineHeight: 1 }}>{openCount}</Box>}
            {doneCount > 0 && (
              <Box sx={{ gridColumn: '1 / -1' }}>
                <Box aria-hidden sx={{ height: 8, borderRadius: '4px', bgcolor: 'rgba(255, 233, 190, 0.25)', overflow: 'hidden' }}>
                  <Box sx={{ height: 8, borderRadius: '4px', bgcolor: FOIL, transition: 'width 320ms ease', width: `${(doneCount / todos.length) * 100}%` }} />
                </Box>
                <Typography variant="body2" sx={{ mt: 0.5, color: ON_CLOTH }}>{doneCount} of {todos.length} done</Typography>
              </Box>
            )}
          </Box>
        )}
      >
        <Box component="form" onSubmit={handleAdd} sx={{ display: 'flex', gap: 1, p: 1.5 }}>
          <TextField
            fullWidth placeholder="Add a task" value={newTitle} onChange={(e) => setNewTitle(e.target.value)}
            inputProps={{ 'aria-label': 'Add a task', enterKeyHint: 'done' }} autoComplete="off"
          />
          <Button type="submit" variant="contained" disabled={!newTitle.trim()}>Add</Button>
        </Box>
      </Cover>
      <WaitingNote show={waiting} />

      {todos.length >= SEARCH_FROM && (
        <TextField
          fullWidth size="small" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)}
          inputProps={{ 'aria-label': 'Search tasks' }} sx={{ mb: 2 }}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
        />
      )}
      {usedCategories.length > 1 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
          {['', ...usedCategories].map((c) => (
            <Chip
              key={c} label={c ? categoryLabel(c) : 'All'} color={c === activeCategory ? 'primary' : 'default'}
              variant={c === activeCategory ? 'filled' : 'outlined'} aria-pressed={c === activeCategory} onClick={() => setCategory(c)}
            />
          ))}
        </Box>
      )}

      {!loaded ? (
        <Card sx={{ p: 2 }} aria-label="Loading">
          {[1, 2, 3].map((i) => <Skeleton key={i} height={44} />)}
        </Card>
      ) : open.length > 0 ? rows(open, limit, () => setLimit((n) => n + PAGE)) : (
        <Empty title={isFiltered ? 'No open task found.' : todos.length ? 'All done.' : 'No tasks yet. Write the first one above.'} />
      )}

      {done.length > 0 && (
        <Box sx={{ mt: 2 }}>
          <Button onClick={() => setShowDone((v) => !v)} aria-expanded={showDone} sx={{ mb: 1 }}>
            {showDone ? 'Hide' : 'Show'} done ({done.length})
          </Button>
          {showDone && rows(done, doneLimit, () => setDoneLimit((n) => n + PAGE))}
        </Box>
      )}

      {openTodo && (
        <TodoDialog key={openTodo.id} todo={openTodo} onSave={handleSave} onDelete={handleDelete} onClose={() => setOpenId(null)} />
      )}

      <Snackbar open={!!message} autoHideDuration={5000} onClose={(e, reason) => reason !== 'clickaway' && setMessage(null)}>
        <Alert
          severity={message?.isError ? 'error' : 'success'} variant="filled" sx={{ width: '100%' }}
          onClose={message?.undo ? undefined : () => setMessage(null)}
          action={message?.undo && <Button color="inherit" size="small" onClick={message.undo}>Undo</Button>}
        >
          {message?.text}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default TodoList;
