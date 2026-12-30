import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Card, IconButton, Skeleton, Snackbar, Tab, Tabs, Typography } from '@mui/material';
import { Tune as SettingsIcon } from '@mui/icons-material';
import { format } from 'date-fns';
import { useAuth } from '../contexts/AuthContext';
import {
  addWeightToDB, deleteWeightFromDB, saveSettings, subscribeToDaily, subscribeToMeasurements, subscribeToSettings,
  subscribeToWeights, updateWeightInDB,
} from '../firebase/weight';
import useSaving from '../hooks/useSaving';
import WaitingNote from '../components/WaitingNote';
import WeightToday from '../components/WeightToday';
import WeightHabits from '../components/WeightHabits';
import WeightTrend from '../components/WeightTrend';
import WeightMeasurements from '../components/WeightMeasurements';
import WeightJourney from '../components/WeightJourney';
import WeightCoach from '../components/WeightCoach';
import WeightBadges from '../components/WeightBadges';
import WeightWhatIf from '../components/WeightWhatIf';
import WeightHistory from '../components/WeightHistory';
import WeightEntryDialog from '../components/WeightEntryDialog';
import WeightSettingsDialog from '../components/WeightSettingsDialog';
import { GoalPathChart, MeasurementChart, StepsChart, WeeklyChangeChart } from '../components/WeightCharts';
import { computeJourney, readWeights } from '../utils/weightAnalytics';

const toBmi = (weight, height) => weight / (height / 100) ** 2;
const bmiLabel = (bmi) => (bmi < 18.5 ? 'underweight' : bmi < 25 ? 'normal' : bmi < 30 ? 'overweight' : 'obese');
const healthyRange = (height, gender) => {
  const squared = (height / 100) ** 2;
  return { min: (gender === 'female' ? 18 : 18.5) * squared, max: 24.9 * squared };
};
const numberOrNull = (value) => (Number(value) > 0 ? Number(value) : null);

const Weight = () => {
  const uid = useAuth().currentUser?.uid;
  const { save, waiting } = useSaving();

  const [weights, setWeights] = useState(null); // null until they have arrived
  const [settings, setSettings] = useState(null);
  const [measurements, setMeasurements] = useState([]);
  const [daily, setDaily] = useState({});
  const [tab, setTab] = useState(0);
  const [showMore, setShowMore] = useState(false);
  const [entry, setEntry] = useState(null); // the weigh-in in the form: 'new' or a stored one
  const [showSettings, setShowSettings] = useState(false);
  const [message, setMessage] = useState(null); // { text, isError }

  useEffect(() => {
    if (!uid) return undefined;
    const stops = [
      subscribeToWeights(uid, (data) => setWeights(readWeights(data))),
      subscribeToSettings(uid, setSettings),
      subscribeToMeasurements(uid, setMeasurements),
      subscribeToDaily(uid, setDaily),
    ];
    return () => stops.forEach((stop) => stop());
  }, [uid]);

  const isLoaded = !!weights && !!settings;
  const latest = weights?.[0];
  const height = numberOrNull(settings?.height);
  const gender = settings?.gender || 'male';
  const bmi = latest && height ? toBmi(latest.weight, height) : null;
  const idealRange = useMemo(() => (height ? healthyRange(height, gender) : null), [height, gender]);
  // Without a goal of their own, someone overweight gets the top of the healthy range as the goal
  const target = numberOrNull(settings?.targetWeight) || (bmi >= 25 ? idealRange.max : null);
  const startWeight = numberOrNull(settings?.startWeight);
  const { startDate, goalDate } = settings || {};
  const journey = useMemo(
    () => computeJourney(weights, { startWeight, startDate, targetWeight: target, goalDate }),
    [weights, startWeight, startDate, target, goalDate],
  );

  const showDone = (text) => setMessage({ text });
  const showError = (text) => setMessage({ text, isError: true });

  const handleLog = (weight, onRefused) => {
    const now = new Date().toISOString();
    save(addWeightToDB(uid, { date: format(new Date(), 'yyyy-MM-dd'), weight, createdAt: now, updatedAt: now }), () => {
      onRefused();
      showError('Not saved. Please try again.');
    });
  };

  const handleSaveEntry = (values) => {
    const now = new Date().toISOString();
    setEntry(null);
    save(
      entry === 'new' ? addWeightToDB(uid, { ...values, createdAt: now, updatedAt: now })
        : updateWeightInDB(uid, entry.id, { ...values, updatedAt: now }),
      () => showError('Not saved. Please try again.'),
    );
  };

  const handleDeleteEntry = () => {
    setEntry(null);
    save(deleteWeightFromDB(uid, entry.id), () => showError('Not deleted. Please try again.'));
  };

  const handleSaveSettings = (changes) => {
    setShowSettings(false);
    if (Object.keys(changes).length) save(saveSettings(uid, changes), () => showError('Not saved. Please try again.'));
  };

  return (
    <Box sx={{ maxWidth: 640, mx: 'auto', pb: 8 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="h5" component="h1">Weight</Typography>
        <IconButton onClick={() => setShowSettings(true)} disabled={!settings} aria-label="Goal and details"><SettingsIcon /></IconButton>
      </Box>
      <Tabs value={tab} onChange={(e, value) => setTab(value)} variant="fullWidth" sx={{ mb: 2, '& .MuiTab-root': { minWidth: 0, px: 1 } }}>
        <Tab label="Today" />
        <Tab label="Progress" />
        <Tab label="History" />
      </Tabs>
      <WaitingNote show={waiting} />

      {!isLoaded && <Card sx={{ p: 2 }} aria-label="Loading">{[1, 2, 3].map((i) => <Skeleton key={i} height={56} />)}</Card>}

      {isLoaded && tab === 0 && (
        <>
          <WeightToday
            latest={latest} previous={weights[1]} bmi={bmi && { value: bmi, label: bmiLabel(bmi) }} journey={journey}
            onLog={handleLog} onEdit={() => setEntry(latest)} onOtherDay={() => setEntry('new')} onSetGoal={() => setShowSettings(true)}
          />
          <WeightHabits uid={uid} daily={daily} />
        </>
      )}

      {isLoaded && tab === 1 && (
        <>
          {!latest && <Typography color="text.secondary" align="center" sx={{ py: 4 }}>Your chart starts with your first weight.</Typography>}
          <WeightTrend
            weights={weights} journey={journey} measurements={measurements} daily={daily} height={height} gender={gender}
            idealRange={idealRange} onDone={showDone} onError={showError}
          />
          <WeeklyChangeChart journey={journey} />
          <WeightMeasurements uid={uid} measurements={measurements} />
          {latest && (
            <Button fullWidth variant="outlined" onClick={() => setShowMore((v) => !v)} aria-expanded={showMore} sx={{ mb: 2 }}>
              {showMore ? 'Show less' : 'Show more: all numbers, coach, badges'}
            </Button>
          )}
          {latest && showMore && (
            <>
              <WeightJourney journey={journey} />
              <WeightCoach weights={weights} journey={journey} daily={daily} measurements={measurements} height={height} gender={gender} />
              <GoalPathChart weights={weights} journey={journey} />
              <WeightWhatIf journey={journey} />
              <StepsChart daily={daily} />
              <MeasurementChart measurements={measurements} />
              <WeightBadges journey={journey} measurements={measurements} />
            </>
          )}
        </>
      )}

      {isLoaded && tab === 2 && <WeightHistory weights={weights} onOpen={setEntry} onAdd={() => setEntry('new')} />}

      {entry && (
        <WeightEntryDialog
          entry={entry === 'new' ? null : entry} onSave={handleSaveEntry} onDelete={handleDeleteEntry} onClose={() => setEntry(null)}
        />
      )}
      {showSettings && <WeightSettingsDialog settings={settings} onSave={handleSaveSettings} onClose={() => setShowSettings(false)} />}

      <Snackbar open={!!message} autoHideDuration={5000} onClose={(e, reason) => reason !== 'clickaway' && setMessage(null)}>
        <Alert severity={message?.isError ? 'error' : 'success'} variant="filled" onClose={() => setMessage(null)} sx={{ width: '100%' }}>
          {message?.text}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default Weight;
