import type {FC} from 'react';
import {useCue, useProgress, type GraphicProps} from './graphics';

// Your own graphics. Use one with {"type": "custom", "props": {"name": "ring", "percent": 70, "at": 12.3}}.
const Ring: FC<GraphicProps> = ({h, u, theme, props}) => {
  const p = useProgress(useCue(props.at, 0.2), 1);
  const share = (Number(props.percent ?? 100) / 100) * p;
  return (
    <div style={{position: 'absolute', inset: 0, display: 'grid', placeItems: 'center'}}>
      <svg viewBox="0 0 200 200" style={{height: h * 0.6, gridArea: '1 / 1'}}>
        <circle cx="100" cy="100" r="84" fill="none" stroke={theme.raised} strokeWidth="18" />
        <circle cx="100" cy="100" r="84" fill="none" stroke={theme.accent} strokeWidth="18" pathLength={1} strokeDasharray={`${share} 1`} transform="rotate(-90 100 100)" />
      </svg>
      <div style={{gridArea: '1 / 1', fontSize: 130 * u, fontWeight: 700}}>{Math.round(share * 100)}%</div>
    </div>
  );
};

export const custom: Record<string, FC<GraphicProps>> = {ring: Ring};
