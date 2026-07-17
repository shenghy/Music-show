import type { Track } from '../types';

export type BrowserTrack = Track & { mediaUrl: string };

type AudioFileDescriptor = Pick<File, 'name' | 'type'>;
type BrowserAudioFile = AudioFileDescriptor & Pick<File, 'size' | 'lastModified'>;

const AUDIO_EXTENSIONS = new Set(['mp3', 'flac', 'wav', 'ogg', 'm4a', 'aac', 'opus', 'webm']);

export function isSupportedAudioFile(file: AudioFileDescriptor): boolean {
  if (file.type.toLowerCase().startsWith('audio/')) {
    return true;
  }
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  return AUDIO_EXTENSIONS.has(extension);
}

export function createBrowserTracks(
  files: readonly BrowserAudioFile[],
  createObjectUrl: (file: File) => string = URL.createObjectURL
): BrowserTrack[] {
  const tracks: BrowserTrack[] = [];
  for (const file of files) {
    if (!isSupportedAudioFile(file)) {
      continue;
    }
    const title = file.name.replace(/\.[^.]+$/, '') || file.name;
    tracks.push({
      id: `browser-${file.name}-${file.size}-${file.lastModified}`,
      filePath: file.name,
      mediaUrl: createObjectUrl(file as File),
      title,
      artist: '本地文件',
      album: '',
      duration: 0,
      metadataStatus: 'fallback'
    });
  }
  return tracks;
}
