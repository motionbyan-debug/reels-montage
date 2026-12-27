import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/cairo/700.css';
import '@fontsource/tajawal/700.css';
import {useEffect, useState} from 'react';
import {useDelayRender} from 'remotion';

export const FONTS = {
  plex: '"IBM Plex Sans Arabic", sans-serif',
  cairo: '"Cairo", "IBM Plex Sans Arabic", sans-serif',
  tajawal: '"Tajawal", "IBM Plex Sans Arabic", sans-serif',
};

export const useFonts = () => {
  const {delayRender, continueRender, cancelRender} = useDelayRender();
  const [handle] = useState(() => delayRender('fonts'));
  useEffect(() => {
    const faces = ['400 40px "IBM Plex Sans Arabic"', '700 40px "IBM Plex Sans Arabic"', '700 40px "Cairo"', '700 40px "Tajawal"'];
    Promise.all(faces.map((f) => document.fonts.load(f, 'مرحبا Hello 123')))
      .then(() => continueRender(handle))
      .catch(cancelRender);
  }, [handle, continueRender, cancelRender]);
};
