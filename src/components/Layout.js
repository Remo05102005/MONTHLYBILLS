import React, { Suspense, useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  AppBar,
  Box,
  CircularProgress,
  Drawer,
  IconButton,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  Avatar,
  useMediaQuery,
} from '@mui/material';
import {
  Menu as MenuIcon,
  Home as HomeIcon,
  Person as PersonIcon,
  CheckCircle as TodoIcon,
  MonitorWeight as WeightIcon,
  Widgets as WidgetsIcon,
} from '@mui/icons-material';
import { useAuth } from '../contexts/AuthContext';
import { getData } from '../firebase/database';
import ErrorBoundary from './ErrorBoundary';

const drawerWidth = 240;

const Layout = ({ children }) => {
  const isPhone = useMediaQuery((theme) => theme.breakpoints.down('sm'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profile, setProfile] = useState({ displayName: '', avatar: '' });
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (currentUser) {
      Promise.all(['displayName', 'avatar'].map((name) => getData(`users/${currentUser.uid}/${name}`)))
        .then(([displayName, avatar]) => setProfile({ displayName: displayName || '', avatar: avatar || '' }))
        .catch(() => {}); // offline: the menu works without a name and picture
    }
  }, [currentUser]);

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  const menuItems = [
    { text: 'Home', icon: <HomeIcon />, path: '/' },
    { text: 'Todo', icon: <TodoIcon />, path: '/todo' },
    { text: 'Weight', icon: <WeightIcon />, path: '/weight' },
    { text: 'Widgets', icon: <WidgetsIcon />, path: '/widgets' },
    { text: 'Profile', icon: <PersonIcon />, path: '/profile' },
  ];

  const drawer = (
    <Box sx={{ mt: 2 }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', mb: 2 }}>
        <Avatar
          sx={{ width: 80, height: 80, mb: 1 }}
          alt={profile.displayName || 'User'}
          src={profile.avatar}
        />
        <Typography variant="h6">{profile.displayName || 'User'}</Typography>
      </Box>
      <List>
        {menuItems.map((item) => (
          <ListItem
            button
            key={item.text}
            onClick={() => {
              navigate(item.path);
              setMobileOpen(false);
            }}
            selected={location.pathname === item.path}
          >
            <ListItemIcon>{item.icon}</ListItemIcon>
            <ListItemText primary={item.text} />
          </ListItem>
        ))}
      </List>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex' }}>
      <AppBar
        position="fixed"
        sx={{
          width: { sm: `calc(100% - ${drawerWidth}px)` },
          ml: { sm: `${drawerWidth}px` },
        }}
      >
        <Toolbar>
          <IconButton
            color="inherit"
            aria-label="open drawer"
            edge="start"
            onClick={handleDrawerToggle}
            sx={{ mr: 2, display: { sm: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          <Typography variant="h6" noWrap component="div" sx={{ flexGrow: 1 }}>
            COMMON MAN
          </Typography>
          <IconButton color="inherit" onClick={() => navigate('/profile')}>
            <Avatar src={profile.avatar} alt={profile.displayName || 'User'} />
          </IconButton>
        </Toolbar>
      </AppBar>
      <Box
        component="nav"
        sx={{ width: { sm: drawerWidth }, flexShrink: { sm: 0 } }}
      >
        {/* Only the one that fits the screen: drawing both made every start slower */}
        {isPhone ? (
          <Drawer
            variant="temporary"
            open={mobileOpen}
            onClose={handleDrawerToggle}
            sx={{ '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth } }}
          >
            {drawer}
          </Drawer>
        ) : (
          <Drawer
            variant="permanent"
            sx={{ '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth } }}
            open
          >
            {drawer}
          </Drawer>
        )}
      </Box>
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minWidth: 0, // without it, wide content widens the whole page on a small phone
          p: 3,
          width: { sm: `calc(100% - ${drawerWidth}px)` },
          mt: 8,
        }}
      >
        {/* Only the page waits for its files. If the whole layout did, the closing menu would stop halfway and its
            invisible backdrop would stay over the page and catch every tap. */}
        <Suspense fallback={<Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress aria-label="Loading" /></Box>}>
          {/* The menu stays when a page breaks, so that the other pages can be opened */}
          <ErrorBoundary resetKey={location.pathname}>{children}</ErrorBoundary>
        </Suspense>
      </Box>
    </Box>
  );
};

export default Layout;