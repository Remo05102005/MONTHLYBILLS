import React, { useState } from 'react';
import { Link as RouterLink, Navigate, useLocation } from 'react-router-dom';
import { Alert, Avatar, Box, Button, IconButton, InputAdornment, Link, Paper, TextField, Typography } from '@mui/material';
import { Visibility, VisibilityOff } from '@mui/icons-material';
import { useAuth } from '../../contexts/AuthContext';

/** The frame around signing in, creating an account and resetting the password. */
export default function AuthPage({ title, intro, error, children }) {
  return (
    <Box
      component="main"
      sx={{
        minHeight: '100vh', px: 2, py: 3, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        background: 'linear-gradient(135deg, #1976d2 0%, #42a5f5 100%)',
      }}
    >
      <Paper elevation={6} sx={{ width: '100%', maxWidth: 440, px: { xs: 2.5, sm: 4 }, py: 3, borderRadius: 4 }}>
        <Avatar aria-hidden sx={{ bgcolor: 'primary.main', width: 56, height: 56, mx: 'auto', mb: 1 }}>CM</Avatar>
        <Typography component="h1" variant="h5" align="center">{title}</Typography>
        {intro && <Typography color="text.secondary" align="center" sx={{ mt: 0.5 }}>{intro}</Typography>}
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        <Box sx={{ mt: 1 }}>{children}</Box>
      </Paper>
      <Typography variant="body2" align="center" sx={{ mt: 2, color: 'white' }}>
        Made By Revanth Venkat Pasupuleti
      </Typography>
    </Box>
  );
}

export const EmailField = ({ onChange, ...props }) => (
  <TextField
    margin="normal"
    required
    fullWidth
    id="email"
    name="email"
    label="Email"
    type="email"
    autoComplete="email"
    onChange={(e) => onChange(e.target.value)}
    {...props}
  />
);

export function PasswordField({ onChange, id = 'password', label = 'Password', ...props }) {
  const [shown, setShown] = useState(false);
  return (
    <TextField
      margin="normal"
      required
      fullWidth
      id={id}
      name={id}
      label={label}
      type={shown ? 'text' : 'password'}
      onChange={(e) => onChange(e.target.value)}
      InputProps={{
        endAdornment: (
          <InputAdornment position="end">
            <IconButton aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)} edge="end">
              {shown ? <VisibilityOff /> : <Visibility />}
            </IconButton>
          </InputAdornment>
        ),
      }}
      {...props}
    />
  );
}

export const SubmitButton = (props) => (
  <Button type="submit" fullWidth size="large" variant="contained" sx={{ mt: 2, py: 1.25 }} {...props} />
);

/** A link to another of these pages, with room for a thumb. */
export const AuthLink = (props) => (
  <Link component={RouterLink} underline="hover" sx={{ display: 'block', textAlign: 'center', py: 1.25, fontWeight: 500 }} {...props} />
);

/**
 * What these pages hand to each other: the page the person wanted (`from`) and the email they typed.
 * `home` leads there for someone who is signed in already.
 */
export function useAuthPage() {
  const { currentUser } = useAuth();
  const { from, email } = useLocation().state || {};
  const target = from?.pathname ? { pathname: from.pathname, search: from.search, hash: from.hash } : { pathname: '/' };
  return { from, email: email || '', target, home: currentUser ? <Navigate to={target} replace /> : null };
}
