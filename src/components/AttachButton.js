import React, { useRef, useState } from 'react';
import { Box, IconButton, Menu, MenuItem, Typography } from '@mui/material';
import { AttachFile as AttachIcon, Close as CloseIcon, InsertDriveFileOutlined as FileIcon } from '@mui/icons-material';
import { androidAppVersion } from '../utils/androidApp';
import readFile, { FileError, fileUrl, isPicture } from '../utils/attachment';

// Android shows the camera, the gallery or the files, whichever is asked for. Everything else offers all of them at once.
// The Android app has no camera yet: that needs a new version of the app.
const choices = () => {
  if (!/Android/.test(navigator.userAgent)) return null;
  const photoAndFile = [['Choose a photo', 'photo'], ['Choose a file', 'file']];
  return androidAppVersion() ? photoAndFile : [['Take a photo', 'camera'], ...photoAndFile];
};

/** Picks one file. onFile gets it ready to send, onError gets the words to show. */
export default function AttachButton({ disabled, onFile, onError }) {
  const inputs = useRef({});
  const [menu, setMenu] = useState(null);

  const picked = async (event) => {
    const [file] = event.target.files;
    if (!file) return;
    const input = event.target;
    try {
      onFile(await readFile(file));
    } catch (error) {
      onError(error instanceof FileError ? error.message : 'This file could not be opened. Please try another one.');
    }
    input.value = ''; // so that the same file can be picked again
  };
  const open = (name) => { setMenu(null); inputs.current[name]?.click(); };
  const input = (name) => ({ ref: (element) => { inputs.current[name] = element; }, type: 'file', hidden: true, onChange: picked });

  return (
    <>
      <IconButton disabled={disabled} aria-label="Attach a file" onClick={(e) => (choices() ? setMenu(e.currentTarget) : open('file'))}>
        <AttachIcon />
      </IconButton>
      <input {...input('camera')} accept="image/*" capture="environment" />
      <input {...input('photo')} accept="image/*" />
      {/* Without a list of types: on some phones a list hides files that would work. */}
      <input {...input('file')} data-testid="attachment" />
      <Menu anchorEl={menu} open={Boolean(menu)} onClose={() => setMenu(null)}>
        {(choices() || []).map(([label, name]) => <MenuItem key={name} onClick={() => open(name)}>{label}</MenuItem>)}
      </Menu>
    </>
  );
}

/** A picture, or the name of any other file. */
export const Attachment = ({ file, sx }) => (isPicture(file)
  ? <Box component="img" src={fileUrl(file)} alt="Your photo" sx={{ display: 'block', borderRadius: 2, ...sx }} />
  : (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
      <FileIcon fontSize="small" />
      <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{file.name}</Typography>
    </Box>
  ));

/** What goes with the next message. */
export const AttachmentPreview = ({ file, onRemove }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pt: 1.5 }}>
    <Attachment file={file} sx={{ width: 56, height: 56, objectFit: 'cover', border: 1, borderColor: 'divider' }} />
    <IconButton onClick={onRemove} aria-label="Remove the file"><CloseIcon /></IconButton>
  </Box>
);
