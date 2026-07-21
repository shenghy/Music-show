import { useEffect, useRef } from 'react';
import type { MutableRefObject, ReactElement } from 'react';
import type { AudioFeatures, AppSettings } from '../types';
import { completeStartup, failStartup, reportStartupStage } from '../startup/startupProgress';
import { ParticleDirector } from '../visual/ParticleDirector';

type VisualizerStageProps = {
  features: AudioFeatures;
  featureSource: MutableRefObject<AudioFeatures>;
  settings: AppSettings;
};

export function VisualizerStage({ features, featureSource, settings }: VisualizerStageProps): ReactElement {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const directorRef = useRef<ParticleDirector | null>(null);
  const startedAtRef = useRef(performance.now());
  useEffect(() => {
    if (!mountRef.current) {
      return;
    }

    let director: ParticleDirector;
    try {
      director = new ParticleDirector({ mount: mountRef.current, settings });
      reportStartupStage('terrain');
    } catch (error) {
      failStartup();
      throw error;
    }

    let animationFrame: number | null = null;
    let firstFramePending = true;
    directorRef.current = director;

    const render = () => {
      if (firstFramePending) {
        reportStartupStage('firstFrame');
      }

      try {
        director.update(
          featureSource.current,
          (performance.now() - startedAtRef.current) / 1000
        );
        if (firstFramePending) {
          firstFramePending = false;
          completeStartup();
        }
      } catch (error) {
        failStartup();
        throw error;
      }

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
    <div className="visualizer">
      <div ref={mountRef} className="visualizer-canvas" />
      <div className="visualizer-overlay">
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
