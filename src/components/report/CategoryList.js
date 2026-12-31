import React, { useState } from 'react';
import { format } from 'date-fns';
import { Box, ButtonBase, Collapse, SvgIcon, Typography } from '@mui/material';
import ExpandIcon from '@mui/icons-material/ExpandMore';
import { SPENT } from '../../khata';
import { categoryHue, categoryIcons } from '../categoryVisuals';
import { entryName, goneText, itemText, rupees } from '../../utils/monthReport';

/** The same picture as in the add form. */
function CategoryIcon({ name }) {
  const known = categoryIcons[name] ? name : 'Others';
  const hue = categoryHue[known];
  return (
    <Box
      aria-hidden
      sx={(theme) => {
        const dark = theme.palette.mode === 'dark';
        return {
          width: 40, height: 40, flex: 'none', borderRadius: '50%', display: 'grid', placeItems: 'center',
          bgcolor: `hsl(${hue} ${dark ? 35 : 75}% ${dark ? 24 : 93}%)`, color: `hsl(${hue} ${dark ? 70 : 60}% ${dark ? 72 : 38}%)`,
        };
      }}
    >
      <SvgIcon viewBox="0 0 24 24" sx={{ fontSize: 21, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }}>
        {categoryIcons[known]}
      </SvgIcon>
    </Box>
  );
}

const lineSx = { display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.5 };

/** One category, with its subcategories. A tap shows the entries behind it. */
function Item({ item, largest, previousName }) {
  const [open, setOpen] = useState(false);
  return (
    <Box component="li" sx={{ borderTop: '1px solid', borderColor: 'divider', '&:first-of-type': { borderTop: 0 } }}>
      <ButtonBase onClick={() => setOpen((o) => !o)} aria-expanded={open} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5, width: '100%', textAlign: 'left', py: 1.5 }}>
        <CategoryIcon name={item.name} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
            <Typography sx={{ fontWeight: 600, minWidth: 0, overflowWrap: 'anywhere' }}>{item.name}</Typography>
            <Typography sx={{ fontWeight: 600, flex: 'none' }}>{rupees(item.amount)}</Typography>
          </Box>
          <Box aria-hidden sx={{ height: 6, borderRadius: 3, bgcolor: 'action.hover', my: 0.75 }}>
            <Box sx={{ height: 6, minWidth: 6, borderRadius: 3, bgcolor: SPENT, width: `${largest > 0 ? Math.max(0, (item.amount / largest) * 100) : 0}%` }} />
          </Box>
          <Typography variant="body2" color="text.secondary">{itemText(item, previousName)}</Typography>
          {item.parts.length > 0 && (
            <Box sx={{ mt: 0.75 }}>
              {item.parts.map((part) => (
                <Box key={part.name} sx={{ ...lineSx, py: 0.375 }}>
                  <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{part.name}</Typography>
                  <Typography variant="body2" sx={{ flex: 'none' }}>{rupees(part.amount)}</Typography>
                </Box>
              ))}
            </Box>
          )}
        </Box>
        <ExpandIcon color="action" sx={{ flex: 'none', mx: -0.75, transform: open ? 'rotate(180deg)' : 'none' }} />
      </ButtonBase>
      <Collapse in={open} unmountOnExit>
        <Box component="ul" aria-label={`${item.name}, all entries`} sx={{ listStyle: 'none', m: 0, mb: 1.5, px: 1.5, py: 1, borderRadius: 2, bgcolor: 'action.hover' }}>
          {item.entries.map((t) => (
            <Box component="li" key={t.id} sx={lineSx}>
              <Box sx={{ display: 'flex', gap: 1.5, minWidth: 0 }}>
                <Typography variant="body2" color="text.secondary" sx={{ flex: 'none', width: 48 }}>{format(new Date(t.date), 'd MMM')}</Typography>
                <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{[entryName(t, item.name), t.description].filter(Boolean).join(', ')}</Typography>
              </Box>
              <Typography variant="body2" sx={{ flex: 'none' }}>{rupees(t.amount)}</Typography>
            </Box>
          ))}
        </Box>
      </Collapse>
    </Box>
  );
}

/** Every category with its share, its change and its subcategories. */
export default function CategoryList({ report }) {
  return (
    <>
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {report.items.map((item) => <Item key={item.name} item={item} largest={report.items[0].amount} previousName={report.previousName} />)}
      </Box>
      {report.gone.length > 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ pt: 1.5, borderTop: report.items.length ? '1px solid' : 0, borderColor: 'divider', overflowWrap: 'anywhere' }}>
          {goneText(report)}
        </Typography>
      )}
    </>
  );
}
