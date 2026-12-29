import React from 'react';
import { Box, Button, Typography } from '@mui/material';

/** One broken page must not leave a white screen. Nothing that is saved is touched. */
export default class ErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error('This page stopped working:', error);
  }

  componentDidUpdate(previous) {
    // Another page may well work.
    if (this.state.error && previous.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Box role="alert" sx={{ minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', gap: 2, p: 3 }}>
        <Typography variant="h6">This page could not be shown</Typography>
        <Typography color="text.secondary">Your saved data is safe. Check your internet and load the page again.</Typography>
        <Box sx={{ display: 'flex', gap: 1.5 }}>
          <Button variant="contained" onClick={() => window.location.reload()}>Load again</Button>
          <Button variant="outlined" onClick={() => window.location.assign('/')}>Go to Home</Button>
        </Box>
      </Box>
    );
  }
}
