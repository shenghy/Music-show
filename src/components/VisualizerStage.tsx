import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject, ReactElement } from 'react';
import type { AudioFeatures, AppSettings, SongInsight, VisualTheme } from '../types';
import { ParticleDirector } from '../visual/ParticleDirector';
import { createRenderInsight } from '../visual/renderInsight';

type VisualizerStageProps = {
  features: AudioFeatures;
  featureSource: MutableRefObject<AudioFeatures>;
  insight: SongInsight;
  settings: AppSettings;
  visualTheme: VisualTheme;
};

export function VisualizerStage({ features, featureSource, insight, settings, visualTheme }: VisualizerStageProps): ReactElement {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const directorRef = useRef<ParticleDirector | null>(null);
  const startedAtRef = useRef(performance.now());
  const renderInsight = useMemo(() => createRenderInsight(insight, visualTheme), [insight, visualTheme]);
  const insightRef = useRef(renderInsight);

  useEffect(() => {
    insightRef.current = renderInsight;
  }, [renderInsight]);

  useEffect(() => {
    if (!mountRef.current) {
      return;
    }

    const director = new ParticleDirector({ mount: mountRef.current, settings });
    let animationFrame: number | null = null;
    directorRef.current = director;

    const render = () => {
      director.update(
        featureSource.current,
        (performance.now() - startedAtRef.current) / 1000,
        insightRef.current
      );
      animationFrame = requestAnimationFrame(render);
    };

    render();
    return () => {
      if (animationFrame) {
        cancelAnimationFrame(animationFrame);
      }
      directorRef.current?.dispose();
      directorRef.current = null;
    };
  }, []);

  useEffect(() => {
    directorRef.current?.updateSettings(settings);
  }, [settings]);

  return (
    <div className={`visualizer theme-${renderInsight.theme}`}>
      <div ref={mountRef} className="visualizer-canvas" />
      <div className="visualizer-overlay">
        <div>
          <span className="eyebrow">Scene Director</span>
          <h1>{themeTitle(renderInsight.theme)}</h1>
        </div>
        <div className="meter-bank" aria-label="音频频段能量">
          <Meter label="Bass" value={features.bassEnergy} />
          <Meter label="Mid" value={features.midEnergy} />
          <Meter label="Treble" value={features.trebleEnergy} />
        </div>
      </div>
    </div>
  );
}

function Meter({ label, value }: { label: string; value: number }): ReactElement {
  return (
    <div className="meter">
      <span>{label}</span>
      <div className="meter-track">
        <i style={{ transform: `scaleX(${Math.min(1, Math.max(0, value))})` }} />
      </div>
    </div>
  );
}

function themeTitle(theme: SongInsight['theme']): string {
  const labels = {
    sea: '深海声场',
    love_duet: '双声共振',
    landscape: '地脉流动',
    city: '霓虹反应堆',
    abstract: '声音地形'
  };
  return labels[theme];
}
