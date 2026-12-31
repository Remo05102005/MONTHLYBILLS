import React from 'react';
import { Box } from '@mui/material';
import { keyframes } from '@mui/material/styles';
import { DEEP_RED, EARNED, FOIL, PAPER, RED } from '../khata';

// What the app shows while it waits. Only transforms move, so that the phone's graphics chip does the work.

const turn = keyframes`0%, 12% { transform: scaleX(1); } 32%, 72% { transform: scaleX(0); } 92%, 100% { transform: scaleX(1); }`;
const write = keyframes`0%, 26% { transform: scaleX(0); } 50%, 100% { transform: scaleX(1); }`;
const pull = keyframes`to { transform: translateX(-14px); }`;
const spin = keyframes`to { transform: rotate(360deg); }`;

// Most waits are over before this. Then nothing flashes.
const late = 'appear 200ms 160ms both';

const thread = 'q1.75-3 3.5 0m3.5 0q1.75 3 3.5 0m3.5 0'.repeat(6);
const lines = [[30, 20, DEEP_RED], [36, 25, RED], [42, 16, EARNED]];

/** A small khata: its page turns and the lines below are written. At 28 px and less, a ring of stitches in the colour of the text. `still` is the emblem of the app. */
const Loader = ({ size = 72, still, sx, ...rest }) => {
  const small = size <= 28;
  return (
    <Box
      component="svg" {...(still ? { 'aria-hidden': true } : { role: 'progressbar' })} viewBox={small ? '0 0 24 24' : '0 0 72 72'}
      sx={{
        width: size, height: size, flex: 'none',
        ...(still ? { display: 'block' } : small ? { animation: `${spin} 1.6s linear infinite` } : {
          animation: late, filter: 'drop-shadow(0 6px 8px rgba(80, 20, 16, 0.35))',
          '& .thread': { animation: `${pull} 0.9s linear infinite` },
          '& .page': { transformOrigin: '15px 36px', animation: `${turn} 2.2s ease-in-out infinite` },
          '& .line': { transformOrigin: '27px 36px', animation: `${write} 2.2s ease-out infinite` },
        }),
        ...sx,
      }}
      {...rest}
    >
      {small ? <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="4.2 5.225" /> : (
        <>
          <clipPath id="khata"><rect width="72" height="72" rx="14" /></clipPath>
          <g clipPath="url(#khata)">
            <rect width="72" height="72" fill={RED} />
            <path d="M0 3.5h72M0 14h72M0 58h72M0 68.5h72" stroke={FOIL} strokeWidth="0.9" />
            <g fill="none" stroke="#FFF3E8" strokeWidth="1.9" strokeLinecap="round">
              <path className="thread" d={`M2 9${thread}`} />
              <path className="thread" d={`M2 63${thread}`} style={{ animationDirection: 'reverse' }} />
            </g>
            <rect x="15" y="17" width="44" height="38" rx="3" fill={PAPER} />
            <path d="M22 17v38M24.2 17v38" stroke={RED} strokeWidth="0.9" />
            {/* The rupee sign below is that of Rozha One. */}
            {lines.map(([y, width, color], i) => <rect key={y} className="line" x="28" y={y - 4} width={width} height="2.6" rx="1.3" fill={color} style={{ animationDelay: `${i * 0.14}s` }} />)}
            <g className="page">
              <rect x="15" y="17" width="44" height="38" rx="3" fill={PAPER} />
              <path d="M22 17v38M24.2 17v38" stroke={RED} strokeWidth="0.9" />
              <path d="M50 23L50 23.9L41.6 23.9Q45.7 24.8 46.4 28.7L50 28.7L50 29.6L46.6 29.6L46.6 30.1Q46.6 33.1 44 34.8Q41.4 36.5 37.1 36.7L37.1 36.9Q39.4 37.2 40.9 38.5Q42.4 39.7 42.9 41.2Q43.5 42.7 43.9 44.2Q44.3 45.7 45.1 46.7Q45.8 47.7 46.9 47.7Q48 47.7 48.7 47.2L49 47.9Q47.5 49 44.6 49Q41.8 49 39.9 47.9Q38 46.7 37.2 45.1Q36.4 43.4 35.9 41.7Q34.6 37.4 32.4 36.8L32.4 35.9L33.8 35.9Q40.2 35.9 40.2 30.1L40.2 29.6L32 29.6L32 28.7L40.1 28.7Q39.5 23.9 34.5 23.9L32 23.9L32 23Z" fill={RED} />
            </g>
            <circle cx="57" cy="53" r="6.5" fill="#F2B632" stroke={RED} strokeWidth="1.5" />
            <circle cx="57" cy="53" r="4.2" fill="none" stroke="#C98A12" />
          </g>
          <rect x="0.75" y="0.75" width="70.5" height="70.5" rx="13.25" fill="none" stroke={FOIL} strokeWidth="1.5" />
        </>
      )}
    </Box>
  );
};

export default Loader;
