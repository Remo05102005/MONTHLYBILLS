import React from 'react';
import { Box } from '@mui/material';

/** Subbarao, the keeper of the book: red turban with a gold jewel, round glasses and a moustache. */
const Munim = ({ size = 40, sx }) => (
  <Box component="svg" viewBox="0 0 64 64" aria-hidden sx={{ width: size, height: size, flex: 'none', display: 'block', ...sx }}>
    <circle cx="32" cy="32" r="31" fill="#FCEBC8" stroke="#EDBE58" strokeWidth="2" />
    <path d="M9 53q4-10 16-11h14q12 1 16 11a31 31 0 0 1-46 0z" fill="#FFFDFA" />
    <path d="M26 42l6 8 6-8v-5H26z" fill="#C98A5E" />
    <path d="M25 43l7 9 7-9M32 52v10" fill="none" stroke="#D9B9AC" strokeWidth="1.2" />
    <path d="M18.5 27q-3 0-2.5 4t4 4M45.5 27q3 0 2.5 4t-4 4" fill="#C98A5E" />
    <path d="M19 24h26v9q-1 11-13 12-12-1-13-12z" fill="#DDA173" />
    <path d="M15 26Q12 10 31 7q21-1 18 19-8-6-17-6t-17 6z" fill="#A81E22" />
    <path d="M15.5 23Q26 8 47 13M16.5 19Q26 7 41 9.5M20 24Q34 11 49 20" fill="none" stroke="#74101A" strokeWidth="1.3" />
    <path d="M42 10q5-7 9-6-1 6-7 9z" fill="#C93538" />
    <circle cx="32" cy="16" r="3.3" fill="#F2B632" stroke="#A8660B" strokeWidth=".8" />
    <circle cx="32" cy="16" r="1.2" fill="#9E1B1E" />
    <path d="M22 26.5q3-2 6 0M36 26.5q3-2 6 0" fill="none" stroke="#3A221B" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="25.5" cy="30.5" r="4.3" fill="#fff" fillOpacity=".45" stroke="#5B3A20" strokeWidth="1.2" />
    <circle cx="38.5" cy="30.5" r="4.3" fill="#fff" fillOpacity=".45" stroke="#5B3A20" strokeWidth="1.2" />
    <path d="M29.8 30q2.2-1.2 4.4 0" fill="none" stroke="#5B3A20" strokeWidth="1.2" />
    <circle cx="25.8" cy="30.8" r="1.4" fill="#2B1714" /><circle cx="38.2" cy="30.8" r="1.4" fill="#2B1714" />
    <path d="M32 31v4.5" stroke="#B97A4E" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M32 37.2q-3-2-6.5 0-2.5 1.6-5-.4 1.5 4.7 6 4.2 4-.3 5.5-2.4 1.5 2.1 5.5 2.4 4.5.5 6-4.2-2.5 2-5 .4-3.5-2-6.5 0z" fill="#3A221B" />
    <path d="M29 42.3q3 1.3 6 0" fill="none" stroke="#A4522F" strokeWidth="1.2" strokeLinecap="round" />
  </Box>
);

export default Munim;
