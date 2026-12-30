import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isSameMonth } from 'date-fns';
import { Card, CardActionArea, Typography } from '@mui/material';
import { useAuth } from '../contexts/AuthContext';
import { getPlan } from '../firebase/plan';
import useOnReturn from '../hooks/useOnReturn';
import { billsOfMonth, budgetProgress, hasBudget, perDay } from '../utils/monthPlan';
import BudgetBar from './BudgetBar';

/**
 * The budget and the unpaid bills of the month on Home. Shows nothing until the person has set one up, and nothing
 * when it cannot load: Home works without it.
 */
export default function MonthPlanCard({ transactions, month }) {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid;
  const navigate = useNavigate();
  const [plan, setPlan] = useState(null);

  const load = useCallback(() => {
    if (!uid) return;
    getPlan(uid).then(setPlan).catch((error) => console.error('Error loading the plan:', error));
  }, [uid]);

  useEffect(() => {
    setPlan(null);
    load();
  }, [load]);
  useOnReturn(load);

  const shown = useMemo(() => {
    if (!plan) return null;
    const { total, categories } = budgetProgress(plan, transactions, month);
    const unpaid = isSameMonth(month, new Date()) ? billsOfMonth(plan, transactions, month).filter((b) => !b.paid) : [];
    // Without a total, the limit that is nearest to its end says the most.
    const nearest = [...categories].sort((a, b) => b.spent / b.limit - a.spent / a.limit)[0];
    return { total, nearest, unpaid, over: categories.filter((c) => c.state === 'over') };
  }, [plan, transactions, month]);

  if (!shown || (!hasBudget(plan) && !shown.unpaid.length)) return null;
  const { total, nearest, unpaid, over } = shown;

  return (
    <Card sx={{ mt: 3, borderRadius: 3 }}>
      <CardActionArea onClick={() => navigate('/plan')} sx={{ p: 2 }}>
        {total && <BudgetBar label="Budget" progress={total} note={total.perDay ? `, ${perDay(total)}` : ''} />}
        {!total && nearest && <BudgetBar label={`${nearest.name} budget`} progress={nearest} />}
        {total && over.length > 0 && (
          <Typography variant="body2" color="error.main" sx={{ mt: 0.5 }}>
            Over the limit: {over.map((c) => c.name).join(', ')}
          </Typography>
        )}
        {unpaid.length > 0 && (
          <Typography variant="body2" sx={{ mt: total || nearest ? 1 : 0 }}>
            {unpaid.length} {unpaid.length === 1 ? 'bill' : 'bills'} to pay: {unpaid.map((b) => b.name).join(', ')}
          </Typography>
        )}
      </CardActionArea>
    </Card>
  );
}
