import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { updateData, getData } from '../firebase/database';
import { syncWidgets } from '../firebase/widget';
import { withShortLimit } from '../utils/withTimeLimit';
import { shareBackupJson, downloadBackupJson } from '../services/backupService';
import { ADMIN_UID } from '../constants/admin';
import { realtimeDb } from '../firebase/config';
import {
  Container,
  Paper,
  Typography,
  TextField,
  Button,
  Box,
  Avatar,
  Alert,
  Grid,
  CircularProgress,
} from '@mui/material';
import { Settings as SettingsIcon, Backup as BackupIcon, Share as ShareIcon, Download as DownloadIcon } from '@mui/icons-material';
import ManageSubcategories from '../components/ManageSubcategories';
import RecentlyDeleted from '../components/RecentlyDeleted';
import AppErrors from '../components/AppErrors';

// Only these belong to this page. The account also holds the expenses, which must never be written back from here.
const FIELDS = ['displayName', 'phoneNumber', 'address', 'avatar'];

export default function Profile() {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [userData, setUserData] = useState({
    displayName: '',
    phoneNumber: '',
    address: '',
    avatar: '',
  });
  const [loaded, setLoaded] = useState(false);
  const [manageSubcategoriesOpen, setManageSubcategoriesOpen] = useState(false);
  const [recentlyDeletedOpen, setRecentlyDeletedOpen] = useState(false);
  const [backupSuccess, setBackupSuccess] = useState('');
  const [backupError, setBackupError] = useState('');
  const [shareLoading, setShareLoading] = useState(false);
  const [downloadLoading, setDownloadLoading] = useState(false);

  // Get database URL directly from Firebase config (not from env which may point to wrong project)
  const DATABASE_URL = realtimeDb.app.options.databaseURL;

  // This only hides the section. The database rules let nobody else read all users.
  const isAdmin = currentUser.uid === ADMIN_UID;

  useEffect(() => {
    const loadUserData = async () => {
      try {
        const values = await withShortLimit(Promise.all(FIELDS.map((name) => getData(`users/${currentUser.uid}/${name}`))));
        setUserData(Object.fromEntries(FIELDS.map((name, i) => [name, values[i] ?? ''])));
        setLoaded(true);
      } catch (error) {
        console.error('Error loading user data:', error);
        setError('Could not load your profile. Check your internet and open this page again.');
      }
    };

    loadUserData();
  }, [currentUser]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setUserData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      await withShortLimit(updateData(`users/${currentUser.uid}`, {
        ...userData,
        telegramUserId: null, // no longer used: remove what was saved
        email: currentUser.email,
        updatedAt: new Date().toISOString()
      }));
      setSuccess('Profile updated successfully!');
    } catch (error) {
      setError(error.timedOut ? 'No answer from the database. Check your internet and try again.' : 'Failed to update profile. Please try again.');
      console.error('Error updating profile:', error);
    }
    setLoading(false);
  };

  const handleLogout = async () => {
    try {
      setError('');
      await logout();
      navigate('/login');
    } catch (error) {
      setError('Failed to log out. Please try again.');
    }
  };

  // Share full backup JSON via device share sheet (Admin only)
  const handleShareBackup = async () => {
    if (!isAdmin) return;
    setShareLoading(true);
    setBackupError('');
    setBackupSuccess('');
    try {
      const result = await shareBackupJson(currentUser, DATABASE_URL);
      if (result === 'shared') setBackupSuccess('✅ Backup shared!');
      if (result === 'downloaded') setBackupSuccess('✅ This browser could not share it, so the backup was downloaded.');
    } catch (error) {
      console.error('Share backup error:', error);
      setBackupError(`❌ Share failed: ${error.message}`);
    }
    setShareLoading(false);
  };

  // Download full backup JSON directly (Admin only)
  const handleDownloadBackup = async () => {
    if (!isAdmin) return;
    setDownloadLoading(true);
    setBackupError('');
    setBackupSuccess('');
    try {
      await downloadBackupJson(currentUser, DATABASE_URL);
      setBackupSuccess('✅ Backup JSON downloaded.');
    } catch (error) {
      console.error('Download backup error:', error);
      setBackupError(`❌ Download failed: ${error.message}`);
    }
    setDownloadLoading(false);
  };

  return (
    <Container maxWidth="sm" sx={{ mt: 2, mb: 2, p: 0 }}>
      <Paper sx={{ p: { xs: 2, sm: 4 }, borderRadius: 4, boxShadow: 6, maxWidth: 480, mx: 'auto' }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', mb: 3 }}>
          <Avatar src={userData.avatar} sx={{ width: 90, height: 90, mb: 1 }} />
          <Typography component="h1" variant="h5" fontWeight={700} sx={{ mb: 1 }}>
            Profile Settings
          </Typography>
        </Box>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}
        <Box component="form" onSubmit={handleSubmit}>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Email"
                value={currentUser.email}
                disabled
                variant="outlined"
                sx={{ backgroundColor: 'background.paper', borderRadius: 2 }}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Display Name"
                name="displayName"
                value={userData.displayName}
                onChange={handleChange}
                variant="outlined"
                sx={{ backgroundColor: 'background.paper', borderRadius: 2 }}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Phone Number"
                name="phoneNumber"
                value={userData.phoneNumber}
                onChange={handleChange}
                variant="outlined"
                sx={{ backgroundColor: 'background.paper', borderRadius: 2 }}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Address"
                name="address"
                value={userData.address}
                onChange={handleChange}
                multiline
                rows={3}
                variant="outlined"
                sx={{ backgroundColor: 'background.paper', borderRadius: 2 }}
              />
            </Grid>
            <Grid item xs={12}>
              <Button
                type="submit"
                variant="contained"
                color="primary"
                size="large"
                fullWidth
                disabled={loading || !loaded}
                sx={{ borderRadius: 2, py: 1.5, fontWeight: 600, fontSize: '1rem' }}
              >
                {loading ? 'Saving...' : 'Save Changes'}
              </Button>
            </Grid>
            <Grid item xs={12} sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 2, mt: 1 }}>
              <Button
                variant="outlined"
                color="primary"
                onClick={() => navigate('/change-password')}
                fullWidth
                sx={{ borderRadius: 2, fontWeight: 600 }}
              >
                Change Password
              </Button>
              <Button
                variant="outlined"
                color="primary"
                onClick={() => setManageSubcategoriesOpen(true)}
                fullWidth
                startIcon={<SettingsIcon />}
                sx={{ borderRadius: 2, fontWeight: 600 }}
              >
                Manage Subcategories
              </Button>
              <Button
                variant="outlined"
                color="primary"
                onClick={() => navigate('/widgets')}
                fullWidth
                sx={{ borderRadius: 2, fontWeight: 600 }}
              >
                Phone Widget
              </Button>
              <Button
                variant="outlined"
                color="primary"
                onClick={() => setRecentlyDeletedOpen(true)}
                fullWidth
                sx={{ borderRadius: 2, fontWeight: 600 }}
              >
                Recently Deleted
              </Button>
              <Button
                variant="outlined"
                color="error"
                onClick={handleLogout}
                fullWidth
                sx={{ borderRadius: 2, fontWeight: 600 }}
              >
                Logout
              </Button>
            </Grid>
          </Grid>
        </Box>
      </Paper>

      {/* Admin Backup Section - Only visible to admin */}
      {isAdmin && (
        <Paper sx={{ p: { xs: 2, sm: 4 }, borderRadius: 4, boxShadow: 6, maxWidth: 480, mx: 'auto', mt: 2 }}>
          <Typography variant="h6" fontWeight={600} sx={{ mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
            <BackupIcon color="primary" />
            Admin: Database Backup
          </Typography>
          
          {backupError && <Alert severity="error" sx={{ mb: 2 }}>{backupError}</Alert>}
          {backupSuccess && <Alert severity="success" sx={{ mb: 2 }}>{backupSuccess}</Alert>}
          
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            The whole database (all users) as a JSON file. Keep it private.
          </Typography>
          
          <Box sx={{ display: 'flex', gap: 2 }}>
            <Button
              variant="outlined"
              fullWidth
              startIcon={shareLoading ? <CircularProgress size={20} color="inherit" /> : <ShareIcon />}
              onClick={handleShareBackup}
              disabled={shareLoading || downloadLoading}
              sx={{ borderRadius: 2, fontWeight: 600 }}
            >
              Share
            </Button>
            <Button
              variant="outlined"
              fullWidth
              startIcon={downloadLoading ? <CircularProgress size={20} color="inherit" /> : <DownloadIcon />}
              onClick={handleDownloadBackup}
              disabled={shareLoading || downloadLoading}
              sx={{ borderRadius: 2, fontWeight: 600 }}
            >
              Download
            </Button>
          </Box>
          <AppErrors currentUser={currentUser} databaseUrl={DATABASE_URL} />
        </Paper>
      )}

      <RecentlyDeleted uid={currentUser.uid} open={recentlyDeletedOpen} onClose={() => setRecentlyDeletedOpen(false)} />

      {/* Manage Subcategories Dialog */}
      <ManageSubcategories
        open={manageSubcategoriesOpen}
        onClose={() => { setManageSubcategoriesOpen(false); syncWidgets(currentUser.uid); }}
      />
    </Container>
  );
}