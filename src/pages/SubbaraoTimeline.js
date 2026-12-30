import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import SubbaraoChat from '../components/AIAssistant';

/** The assistant at its own address. The chat covers the screen, so there is nothing else to draw. */
const SubbaraoTimeline = () => {
  const navigate = useNavigate();
  // "default" is the first page of this visit: there is nothing to go back to.
  const isFirst = useLocation().key === 'default';
  return <SubbaraoChat isOpen onClose={() => (isFirst ? navigate('/', { replace: true }) : navigate(-1))} />;
};

export default SubbaraoTimeline;
