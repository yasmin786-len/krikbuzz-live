import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import App from './App.jsx';
import { AppProvider } from './lib/app.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <MotionConfig reducedMotion="user">
      <AppProvider><App /></AppProvider>
    </MotionConfig>
  </BrowserRouter>,
);
