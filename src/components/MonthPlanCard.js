import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isSameMonth } from 'date-fns';
import { Card, CardActionArea, Typography } from '@mui/material';
import { useAuth } from '../contexts/AuthContext';
import { getPlan } from '../firebase/plan';
import useOnReturn from '../hooks/useOnReturn';
import { billReminders, billsOfMonth, budgetProgress, dueText, hasBudget, perDay, rupees } from '../utils/monthPlan';
import BudgetBar from './BudgetBar';

/**
 * The budget and the unpaid bills of the month on Home, first the ones that are late or due soon. Shows nothing until the person has set one up, and nothing
 * when it cannot load: Home works without it. `ready` is false until the expenses of the month are there, because
 * before that every paid bill would look unpaid.
 */
export default function MonthPlanCard({ transactions, month, ready }) {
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
    const bills = billReminders(ready && isSameMonth(month, new Date()) ? billsOfMonth(plan, transactions, month) : []);
    // Without a total, the limit that is nearest to its end says the most.
    const nearest = [...categories].sort((a, b) => b.spent / b.limit - a.spent / a.limit)[0];
    return { total, nearest, bills, over: categories.filter((c) => c.state === 'over') };
  }, [plan, transactions, month, ready]);

  if (!shown || (!hasBudget(plan) && !shown.bills.now.length && !shown.bills.later.length)) return null;
  const { total, nearest, bills: { now, later }, over } = shown;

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
        {now.map((bill, i) => (
          <Typography key={bill.id} variant="body2" color={bill.late ? 'error.main' : 'text.primary'} sx={{ fontWeight: 600, overflowWrap: 'anywhere', mt: i === 0 && (total || nearest) ? 1 : 0 }}>
            {bill.name}{bill.amount > 0 && ` ${rupees(bill.amount)}`}, {dueText(bill)}
          </Typography>
        ))}
        {later.length > 0 && (
          <Typography variant="body2" sx={{ overflowWrap: 'anywhere', mt: !now.length && (total || nearest) ? 1 : 0 }}>
            {later.length} {now.length > 0 && 'more '}{later.length === 1 ? 'bill' : 'bills'} to pay this month: {later.map((b) => b.name).join(', ')}
          </Typography>
        )}
      </CardActionArea>
    </Card>
  );
}
