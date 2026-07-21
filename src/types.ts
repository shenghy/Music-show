export type VisualTheme = 'sea' | 'love_duet' | 'landscape' | 'city' | 'abstract';
export type ReactorTheme = 'violet' | 'abyss' | 'magma';
export type GridTheme = ReactorTheme | 'black' | 'techGreen' | 'ricePaper';
export type ReactorThemeSelection = GridTheme;
export type GridDensity = 'low' | 'medium' | 'high';

export interface Track {
  id: string;
  filePath: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  metadataStatus: 'pending' | 'ready' | 'fallback' | 'error';
}

export interface AudioFeatures {
  bassEnergy: number;
  midEnergy: number;
  trebleEnergy: number;
  volume: number;
  beatPulse: number;
  frequencyBins: number[];
}

export interface AppSettings {
  visualIntensity: number;
  particleQuality: 'low' | 'medium' | 'high';
  sensitivity: number;
  terrainHeight: number;
  motionSpeed: number;
  responseRadius: number;
  cameraRotation: boolean;
  gridDensity: GridDensity;
  ripplesEnabled: boolean;
  sparksEnabled: boolean;
  reactorTheme: ReactorThemeSelection;
  impactColorStart: string;
  impactColorEnd: string;
  pulseColorStart: string;
  pulseColorEnd: string;
  trebleHighlightColor: string;
  trebleHighlightThreshold: number;
}
