import React, { Suspense, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate, useLocation } from 'react-router-dom';
import { AppBar, Avatar, Badge, Box, ButtonBase, Fab, IconButton, Typography, useMediaQuery } from '@mui/material';
import {
  Add as AddIcon,
  Home as HomeIcon,
  Person as PersonIcon,
  CheckCircle as TodoIcon,
  StickyNote2 as NotesIcon,
  MonitorWeight as WeightIcon,
  Widgets as WidgetsIcon,
} from '@mui/icons-material';
import Loader from './Loader';
import Munim from './Munim';
import { useAuth } from '../contexts/AuthContext';
import { getData } from '../firebase/database';
import { useBackupInfo } from '../hooks/useBackup';
import { BORDER, DEEP_RED, DISPLAY, EASE, FOIL, cloth, foil, ON_CLOTH, stitchedEdge, stitches, valance } from '../khata';
import ErrorBoundary from './ErrorBoundary';

const SPINE = 232; // the width of the menu on a computer
const TOP = 78;
const TABS = 68;
const SAFE_BOTTOM = 'env(safe-area-inset-bottom, 0px)';

const places = [
  { text: 'Home', Icon: HomeIcon, path: '/' },
  { text: 'To-do', Icon: TodoIcon, path: '/todo' },
  { text: 'Weight', Icon: WeightIcon, path: '/weight' },
  { text: 'Assistant', Icon: Munim, path: '/subbarao/timeline' },
  { text: 'Overall notes', Icon: NotesIcon, path: '/notes', onlyWide: true }, // on a phone it is on Home and in the profile
  { text: 'Widgets', Icon: WidgetsIcon, path: '/widgets', onlyWide: true }, // on a phone it is in the profile
  { text: 'Profile', Icon: PersonIcon, path: '/profile', onlyWide: true }, // and that is the picture at the top
];

const Name = ({ size }) => <Typography component="div" noWrap sx={{ fontFamily: DISPLAY, fontSize: size, lineHeight: 1.2, letterSpacing: '0.03em', ...foil }}>COMMON MAN</Typography>;

const placeOf = (path) => { const at = places.findIndex((place) => place.path === path); return at < 0 ? places.length : at; };

const Layout = ({ children }) => {
  const isPhone = useMediaQuery((theme) => theme.breakpoints.down('sm'), { noSsr: true });
  const [profile, setProfile] = useState({ displayName: '', avatar: '' });
  const { currentUser } = useAuth();
  const { on, isNew } = useBackupInfo(currentUser?.uid);
  const hasNews = !!(on || isNew); // about the backup, in the profile
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const open = useSelector((state) => state.todos.todos.reduce((n, todo) => n + (todo.completed ? 0 : 1), 0));

  useEffect(() => {
    if (currentUser) {
      Promise.all(['displayName', 'avatar'].map((name) => getData(`users/${currentUser.uid}/${name}`)))
        .then(([displayName, avatar]) => setProfile({ displayName: displayName || '', avatar: avatar || '' }))
        .catch(() => {}); // offline: the menu works without a name and picture
    }
  }, [currentUser]);

  // A new page comes in from the side where it lies in the menu, like a leaf of the book. Only the main part moves, on
  // the graphics chip, and the page can be used meanwhile.
  const main = useRef(null);
  const before = useRef(pathname);
  useLayoutEffect(() => {
    if (before.current === pathname) return;
    const side = placeOf(pathname) > placeOf(before.current) ? 1 : -1;
    before.current = pathname;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    main.current?.animate?.([{ opacity: 0, transform: `translateX(${28 * side}px)` }, { opacity: 1, transform: 'none' }], { duration: 300, easing: EASE });
  }, [pathname]);

  // Home has the form, and opens it when it is asked to (see its `add`). So one tap adds an entry from every page.
  // On Home the form opens at once. Going there first would draw the whole page twice more.
  const add = () => (pathname === '/' ? window.dispatchEvent(new Event('add-entry')) : navigate('/', { state: { add: true } }));
  const here = (path) => (pathname === path ? 'page' : undefined);
  const iconOf = ({ Icon, path }) => (path === '/todo'
    ? <Badge badgeContent={open} max={99} sx={{ '& .MuiBadge-badge': { bgcolor: '#FFF3D2', color: DEEP_RED, height: 17, minWidth: 17, px: 0.5, fontSize: 10.5, fontWeight: 700 } }}><Icon /></Badge>
    : <Badge variant="dot" color="warning" invisible={!hasNews || path !== '/profile'}><Icon /></Badge>);

  const addButton = (sx) => <Fab color="primary" onClick={add} aria-label="Add an entry" sx={{ zIndex: 'appBar', ...sx }}><AddIcon sx={{ fontSize: 30 }} /></Fab>;

  return (
    <Box sx={{ display: 'flex' }}>
      {isPhone ? (
        <>
          <AppBar position="fixed" sx={{ pt: 'env(safe-area-inset-top, 0px)', boxShadow: '0 6px 14px -8px rgba(60, 4, 10, 0.55)', '&::after': stitchedEdge(), '&::before': valance }}>
            <Box sx={{ height: TOP, pb: `${BORDER}px`, pl: 1.75, pr: 0.75, display: 'flex', alignItems: 'center', gap: 1.25 }}>
              <Loader still size={36} />
              <Box sx={{ flex: 1, minWidth: 0 }}><Name size="1.375rem" /></Box>
              <IconButton color="inherit" onClick={() => navigate('/profile')} aria-label={hasNews ? 'Profile, with a notice' : 'Profile'} aria-current={here('/profile')}>
                <Badge variant="dot" overlap="circular" invisible={!hasNews} sx={{ '& .MuiBadge-badge': { bgcolor: '#FFF3D2', width: 11, height: 11, borderRadius: '50%', border: `2px solid ${DEEP_RED}` } }}>
                <Avatar src={profile.avatar} alt="" sx={{ width: 34, height: 34, bgcolor: 'rgba(255, 249, 243, 0.18)', color: 'inherit', border: `1.5px solid ${FOIL}` }} />
                </Badge>
              </IconButton>
            </Box>
          </AppBar>
          <Box
            component="nav"
            aria-label="Pages"
            sx={{
              position: 'fixed', zIndex: 'appBar', left: 0, right: 0, bottom: 0, pb: SAFE_BOTTOM, display: 'grid', gridTemplateColumns: '1fr 1fr 76px 1fr 1fr',
              ...cloth, borderTop: `2px solid ${FOIL}`, boxShadow: `inset 0 3px 0 ${DEEP_RED}, inset 0 4px 0 rgba(237, 190, 88, 0.7), 0 -10px 22px -10px rgba(80, 20, 16, 0.6)`,
              // The keyboard needs the room. Not in half of a split screen: there the bar is the only way to the other pages.
              '@media (max-height: 460px)': { 'body:has(input:focus, textarea:focus) &': { display: 'none' } },
            }}
          >
            {places.filter((place) => !place.onlyWide).map((place, i) => (
              <ButtonBase
                key={place.path}
                onClick={() => navigate(place.path)}
                aria-current={here(place.path)}
                sx={{
                  gridColumn: i < 2 ? i + 1 : i + 2, gridRow: 1, height: TABS, flexDirection: 'column', gap: 0.25, color: ON_CLOTH, fontSize: '0.75rem', fontWeight: 500, transition: `color 200ms, transform 220ms ${EASE}`, '&:active': { transform: 'scale(0.92)' },
                  '& svg': { width: 48, height: 28, p: '3px 0', boxSizing: 'border-box', borderRadius: '14px' },
                  '&[aria-current]': { color: '#FFE9BE', fontWeight: 700, '& svg': { color: DEEP_RED, backgroundImage: 'linear-gradient(180deg, #FFF0C4, #EDBE58 60%, #D79A2B)', boxShadow: '0 1px 3px rgba(40, 0, 4, 0.6)', animation: `grow-right 260ms ${EASE}` } },
                }}
              >
                {iconOf(place)}
                {place.text}
              </ButtonBase>
            ))}
            {addButton({ gridColumn: 3, gridRow: 1, justifySelf: 'center', mt: '-18px', width: 60, height: 60 })}
          </Box>
        </>
      ) : (
        <>
          {/* The spine of the book */}
          <Box component="nav" aria-label="Pages" sx={{ position: 'fixed', top: 0, bottom: 0, left: 0, width: SPINE, overflowY: 'auto', ...cloth }}>
            <Box sx={{ px: 2.5, pt: 3, pb: 1.5 }}>
              <Loader still size={56} sx={{ mb: 1.5 }} />
              <Name size="1.5rem" />
              <Typography variant="body2" noWrap sx={{ color: ON_CLOTH, mt: 0.25 }}>{profile.displayName || 'Daily accounts'}</Typography>
            </Box>
            <Box aria-hidden sx={{ ...stitches(), mb: 2 }} />
            {places.map((place) => (
              <ButtonBase
                key={place.path}
                onClick={() => navigate(place.path)}
                aria-current={here(place.path)}
                sx={{
                  display: 'flex', width: `calc(100% - 16px)`, ml: 2, px: 2, height: 48, justifyContent: 'flex-start', gap: 1.5, borderRadius: '8px 0 0 8px', fontSize: '1rem', fontWeight: 500,
                  '& svg': { width: 26, height: 26 },
                  '&:hover': { bgcolor: 'rgba(255, 249, 243, 0.10)' },
                  // A page that sticks out of the book
                  '&[aria-current]': { bgcolor: 'background.default', color: 'primary.main', fontWeight: 700 },
                }}
              >
                {iconOf(place)}
                {place.text}
              </ButtonBase>
            ))}
          </Box>
          {addButton({ position: 'fixed', right: 28, bottom: 28, width: 64, height: 64 })}
        </>
      )}
      <Box
        component="main"
        ref={main}
        sx={{
          flexGrow: 1,
          minWidth: 0, // without it, wide content widens the whole page on a small phone
          ml: { sm: `${SPINE}px` },
          px: { xs: 1.75, sm: 4 },
          pt: { xs: `calc(${TOP + 28}px + env(safe-area-inset-top, 0px))`, sm: 4 },
          pb: { xs: `calc(${TABS + 40}px + ${SAFE_BOTTOM})`, sm: 13 },
        }}
      >
        {/* Only the page waits for its files. If the whole layout did, the menu would go away meanwhile. */}
        <Suspense fallback={<Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><Loader aria-label="Loading" /></Box>}>
          {/* The menu stays when a page breaks, so that the other pages can be opened */}
          <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>
        </Suspense>
      </Box>
    </Box>
  );
};

export default Layout;
