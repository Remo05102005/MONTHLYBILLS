import React from 'react';

// Small pictures in the colours of the book.

const Picture = ({ size = 44, children }) => <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" style={{ flex: 'none' }}>{children}</svg>;

export const Chart = (props) => (
  <Picture {...props}>
    <path d="M6 5v36h37" fill="none" stroke="#74101A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M12 27h6v12h-6z" fill="#F2B632" /><path d="M22 19h6v20h-6z" fill="#C93A34" /><path d="M32 23h6v16h-6z" fill="#0E8A6A" />
    <path d="M12 19l10-9 9 6 10-10" fill="none" stroke="#2B1714" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="22" cy="10" r="2.4" fill="#F2B632" stroke="#2B1714" /><circle cx="31" cy="16" r="2.4" fill="#F2B632" stroke="#2B1714" />
  </Picture>
);

export const Book = (props) => (
  <Picture {...props}>
    <path d="M3 11q11-5 21 1 10-6 21-1v29q-11-4-21 1-10-5-21-1z" fill="#9E1B1E" stroke="#74101A" />
    <path d="M6 9q10-4 18 2v27q-8-5-18-2z" fill="#FFFDFA" stroke="#D9B9AC" /><path d="M42 9q-10-4-18 2v27q8-5 18-2z" fill="#FFF6E8" stroke="#D9B9AC" />
    <path d="M10 15q5-1 10 1M10 21q5-1 10 1M10 27q4-1 7 0" fill="none" stroke="#B3261E" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M28 31v-7M33 30V17M38 29v-9" stroke="#0E8A6A" strokeWidth="3" strokeLinecap="round" />
    <path d="M31 6h5v11l-2.5-2-2.5 2z" fill="#F2B632" />
  </Picture>
);

/** An open page with a quill in its ink pot: nothing is written yet. */
export const EmptyPage = (props) => (
  <Picture {...props}>
    <path d="M3 13q10-4 18 1 8-5 18-1v27q-10-4-18 1-8-5-18-1z" fill="#9E1B1E" stroke="#74101A" />
    <path d="M6 11q9-3 15 2v25q-7-4-15-2z" fill="#FFFDFA" stroke="#D9B9AC" strokeWidth=".8" /><path d="M36 11q-9-3-15 2v25q7-4 15-2z" fill="#FFF6E8" stroke="#D9B9AC" strokeWidth=".8" />
    <path d="M10 14v20M11.5 14v20" stroke="#C4544F" strokeWidth=".7" /><path d="M14 18h4M14 23h4M14 28h4M24 18h8M24 23h8" stroke="#E7D3C8" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M34 33h9l2 9q-6.5 3-13 0z" fill="#2B4C8C" stroke="#1B3466" /><path d="M34 33h9" stroke="#EDBE58" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M37.5 33Q34 17 45 3q3 13-4 21l-2 9z" fill="#F2B632" stroke="#A8660B" strokeWidth=".8" /><path d="M38.5 32Q38 18 44.5 5" fill="none" stroke="#A8660B" strokeWidth=".8" />
  </Picture>
);

export const Boxes = (props) => (
  <Picture {...props}>
    {[[5, 5, '#C93A34'], [26, 5, '#F2B632'], [5, 26, '#0E8A6A'], [26, 26, '#2B4C8C']].map(([x, y, fill]) => <g key={fill}><rect x={x} y={y} width="17" height="17" rx="4" fill={fill} /><circle cx={x + 8.5} cy={y + 8.5} r="3.5" fill="#FFFDFA" /></g>)}
  </Picture>
);

export const Basket = (props) => (
  <Picture {...props}>
    <path d="M9 17h30l-3 25H12z" fill="#C93A34" stroke="#74101A" /><path d="M6 12h36v5H6zM18 12V7h12v5" fill="none" stroke="#74101A" strokeWidth="2.2" strokeLinejoin="round" /><path d="M6 12h36v5H6z" fill="#EDBE58" />
    <path d="M30 28a7 7 0 1 1-2-4.5" fill="none" stroke="#FFFDFA" strokeWidth="2.2" strokeLinecap="round" /><path d="M29.5 19v6h-6" fill="none" stroke="#FFFDFA" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </Picture>
);

export const Phone = (props) => (
  <Picture {...props}>
    <rect x="11" y="3" width="26" height="42" rx="5" fill="#74101A" /><rect x="14" y="7" width="20" height="33" rx="2" fill="#FFF6E8" />
    <rect x="16.5" y="10" width="15" height="11" rx="2" fill="#C93A34" stroke="#EDBE58" /><path d="M17 26h4v4h-4zM22.5 26h4v4h-4zM28 26h4v4h-4zM17 32h4v4h-4zM22.5 32h4v4h-4z" fill="#EDBE58" />
  </Picture>
);

export const Lock = (props) => (
  <Picture {...props}>
    <path d="M15 22v-7a9 9 0 0 1 18 0v7" fill="none" stroke="#A8660B" strokeWidth="4" /><rect x="8" y="20" width="32" height="24" rx="5" fill="#EDBE58" stroke="#A8660B" />
    <path d="M8 26h32M8 38h32" stroke="#A8660B" strokeOpacity=".5" /><circle cx="24" cy="30" r="3.5" fill="#74101A" /><path d="M24 31v7" stroke="#74101A" strokeWidth="3" strokeLinecap="round" />
  </Picture>
);

/** Two sheets with writing, held by a gold pin. */
export const NoteSheet = (props) => (
  <Picture {...props}>
    <path d="M13 9l27 4-4 31-27-4z" fill="#EDBE58" stroke="#A8660B" />
    <path d="M8 7h29v27l-8 8H8z" fill="#FFFDFA" stroke="#B97A1E" /><path d="M37 34h-8v8z" fill="#F6DB9B" stroke="#B97A1E" strokeLinejoin="round" />
    <path d="M13 8v33M14.8 8v33" stroke="#C4544F" strokeWidth=".8" /><path d="M19 18h13M19 24h13M19 30h8" stroke="#9E1B1E" strokeWidth="1.9" strokeLinecap="round" />
    <circle cx="23" cy="7.500" r="4" fill="#C93A34" stroke="#74101A" /><circle cx="21.800" cy="6.300" r="1.100" fill="#FFE9BE" />
  </Picture>
);
