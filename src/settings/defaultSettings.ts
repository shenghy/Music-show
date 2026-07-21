import type { AppSettings } from '../types.js';

export const defaultSettings: AppSettings = {
  visualIntensity: 0.85,
  particleQuality: 'medium',
  sensitivity: 1,
  terrainHeight: 1,
  motionSpeed: 1,
  responseRadius: 0.85,
  cameraRotation: true,
  gridDensity: 'medium',
  ripplesEnabled: true,
  sparksEnabled: true,
  reactorTheme: 'violet',
  impactColorStart: '#24105e',
  impactColorEnd: '#6329b8',
  pulseColorStart: '#4f7dff',
  pulseColorEnd: '#9b5cff',
  trebleHighlightColor: '#ffd84d',
  trebleHighlightThreshold: 0.75
};
