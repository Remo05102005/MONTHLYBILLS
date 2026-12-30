import React, { useRef, useState } from 'react';
import { Box, IconButton, Menu, MenuItem, Typography } from '@mui/material';
import { AddPhotoAlternateOutlined as PhotoIcon, Close as CloseIcon } from '@mui/icons-material';
import { androidAppVersion } from '../utils/androidApp';
import readPhoto, { photoUrl } from '../utils/photo';

// Browsers on Android show only the gallery unless the camera is asked for. iPhones offer both by themselves,
// and the Android app opens its file picker for both.
const asksForCamera = () => /Android/.test(navigator.userAgent) && !androidAppVersion();

/** Takes or picks one picture. onPhoto gets it made small, onError is called when it cannot be opened. */
export default function PhotoButton({ disabled, onPhoto, onError }) {
  const gallery = useRef(null);
  const camera = useRef(null);
  const [menu, setMenu] = useState(null);

  const picked = async (event) => {
    const [file] = event.target.files;
    event.target.value = ''; // so that the same picture can be picked again
    if (!file) return;
    try {
      onPhoto(await readPhoto(file));
    } catch (error) {
      onError();
    }
  };
  const open = (input) => { setMenu(null); input.current?.click(); };

  return (
    <>
      <IconButton disabled={disabled} aria-label="Add a photo" onClick={(e) => (asksForCamera() ? setMenu(e.currentTarget) : open(gallery))}>
        <PhotoIcon />
      </IconButton>
      <input ref={gallery} type="file" accept="image/*" hidden onChange={picked} data-testid="photo" />
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={picked} />
      <Menu anchorEl={menu} open={Boolean(menu)} onClose={() => setMenu(null)}>
        <MenuItem onClick={() => open(camera)}>Take a photo</MenuItem>
        <MenuItem onClick={() => open(gallery)}>Choose a photo</MenuItem>
      </Menu>
    </>
  );
}

/** The picture that goes with the next message. */
export const PhotoPreview = ({ photo, onRemove }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 1.5, pt: 1.5 }}>
    <Box component="img" src={photoUrl(photo)} alt="Your photo" sx={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 2 }} />
    <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>Google&apos;s AI reads this photo. The app does not store it.</Typography>
    <IconButton onClick={onRemove} aria-label="Remove the photo"><CloseIcon /></IconButton>
  </Box>
);
