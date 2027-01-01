import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Loader from '../components/Loader';
import { useAuth } from '../contexts/AuthContext';
import { updateData, getData } from '../firebase/database';
import { syncWidgets } from '../firebase/widget';
import { withShortLimit } from '../utils/withTimeLimit';
import { shareBackupJson, downloadBackupJson } from '../services/backupService';
import { ADMIN_UID } from '../constants/admin';
import { realtimeDb } from '../firebase/config';
import {
  Paper,
  Typography,
  TextField,
  Button,
  ButtonBase,
  Box,
  Avatar,
  Alert,
  Grid,
  Switch,
} from '@mui/material';
import { Backup as BackupIcon, Share as ShareIcon, Download as DownloadIcon, ChevronRight as NextIcon, PowerSettingsNew as LogoutIcon } from '@mui/icons-material';
import { ON_CLOTH, cloth, emboss, stitchedEdge } from '../khata';
import { Basket, Book, Boxes, Lock, NoteSheet, Phone } from '../components/Pictures';
import { isBookMode, setBookMode } from '../utils/bookMode';
import Heading from '../components/Heading';
import ManageSubcategories from '../components/ManageSubcategories';
import RecentlyDeleted from '../components/RecentlyDeleted';
import BackupStatus from '../components/BackupStatus';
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
  const [book, setBook] = useState(isBookMode);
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
    <Box sx={{ maxWidth: 480, mx: 'auto' }}>
      <Heading component="h1">Profile Settings</Heading>
      <BackupStatus uid={currentUser.uid} />
      <Paper sx={{ overflow: 'hidden' }}>
        <Box sx={{ ...cloth, position: 'relative', display: 'flex', alignItems: 'center', gap: 2, px: 2, pt: 2.25, pb: '44px', '&::before': emboss('88% 40%', 190), '&::after': stitchedEdge(), '& > *': { position: 'relative' } }}>
          <Avatar src={userData.avatar} sx={{ width: 64, height: 64, bgcolor: 'rgba(255, 249, 243, 0.18)', color: 'inherit', border: '2px solid #EDBE58' }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6" component="div" sx={{ overflowWrap: 'anywhere', lineHeight: 1.25 }}>{userData.displayName || 'Your account'}</Typography>
            <Typography variant="body2" noWrap sx={{ color: ON_CLOTH }}>{currentUser.email}</Typography>
          </Box>
        </Box>
        <Box sx={{ p: { xs: 2, sm: 3 } }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}
        <Box component="form" onSubmit={handleSubmit}>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Display Name"
                name="displayName"
                value={userData.displayName}
                onChange={handleChange}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Phone Number"
                name="phoneNumber"
                value={userData.phoneNumber}
                onChange={handleChange}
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
                sx={{ py: 1.25, fontSize: '1rem' }}
              >
                {loading ? 'Saving...' : 'Save Changes'}
              </Button>
            </Grid>
          </Grid>
        </Box>
        </Box>
      </Paper>

      <Paper component="ul" aria-label="Settings" sx={{ listStyle: 'none', m: 0, mt: 2, p: 0, overflow: 'hidden' }}>
        <Box component="li" sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
          <Box component="label" sx={{ display: 'flex', alignItems: 'center', gap: 1.75, minHeight: 68, pl: 2, pr: 1, cursor: 'pointer' }}>
            <Book size={36} />
            <Box sx={{ flex: 1, py: 1 }}>
              <Typography sx={{ fontWeight: 600, lineHeight: 1.3 }}>Book mode</Typography>
              <Typography variant="body2" color="text.secondary">Home as a katha, one day on each page</Typography>
            </Box>
            <Switch checked={book} onChange={(e) => { setBook(e.target.checked); setBookMode(e.target.checked); if (e.target.checked) navigate('/'); }} inputProps={{ 'aria-label': 'Book mode' }} />
          </Box>
        </Box>
        {[
          ['Overall Notes', NoteSheet, () => navigate('/notes')],
          ['Manage Subcategories', Boxes, () => setManageSubcategoriesOpen(true)],
          ['Recently Deleted', Basket, () => setRecentlyDeletedOpen(true)],
          ['Phone Widget', Phone, () => navigate('/widgets')],
          ['Change Password', Lock, () => navigate('/change-password')],
        ].map(([name, Picture, open]) => (
          <Box component="li" key={name} sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
            <ButtonBase onClick={open} sx={{ width: '100%', minHeight: 60, px: 2, gap: 1.75, justifyContent: 'flex-start', fontSize: '1rem', fontWeight: 600 }}>
              <Picture size={36} />
              <Box component="span" sx={{ flex: 1, textAlign: 'left' }}>{name}</Box>
              <NextIcon color="action" aria-hidden />
            </ButtonBase>
          </Box>
        ))}
        <li>
          <ButtonBase onClick={handleLogout} sx={{ width: '100%', minHeight: 60, px: 2, gap: 1.75, justifyContent: 'flex-start', fontSize: '1rem', fontWeight: 600, color: 'primary.main' }}><LogoutIcon aria-hidden sx={{ width: 36 }} />Logout</ButtonBase>
        </li>
      </Paper>

      {/* Admin Backup Section - Only visible to admin */}
      {isAdmin && (
        <Paper sx={{ p: { xs: 2, sm: 3 }, mt: 2 }}>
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
              startIcon={shareLoading ? <Loader size={20} /> : <ShareIcon />}
              onClick={handleShareBackup}
              disabled={shareLoading || downloadLoading}
            >
              Share
            </Button>
            <Button
              variant="outlined"
              fullWidth
              startIcon={downloadLoading ? <Loader size={20} /> : <DownloadIcon />}
              onClick={handleDownloadBackup}
              disabled={shareLoading || downloadLoading}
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
    </Box>
  );
}