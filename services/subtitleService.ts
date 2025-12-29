
import { VideoFrame, SubtitleBlock, Settings } from '../types';

/**
 * Calculates string similarity using Levenshtein distance normalized
 */
const getSimilarity = (s1: string, s2: string): number => {
  const longer = s1.length > s2.length ? s1 : s2;
  const shorter = s1.length > s2.length ? s2 : s1;
  const longerLength = longer.length;
  if (longerLength === 0) return 1.0;
  
  const editDistance = (str1: string, str2: string): number => {
    const costs = [];
    for (let i = 0; i <= str1.length; i++) {
      let lastValue = i;
      for (let j = 0; j <= str2.length; j++) {
        if (i === 0) costs[j] = j;
        else if (j > 0) {
          let newValue = costs[j - 1];
          if (str1.charAt(i - 1) !== str2.charAt(j - 1))
            newValue = Math.min(Math.min(newValue, lastValue), costs[j]) + 1;
          costs[j - 1] = lastValue;
          lastValue = newValue;
        }
      }
      if (i > 0) costs[str2.length] = lastValue;
    }
    return costs[str2.length];
  };

  return (longerLength - editDistance(longer, shorter)) / longerLength;
};

export const optimizeSubtitles = (
  frames: VideoFrame[],
  settings: Settings
): SubtitleBlock[] => {
  if (frames.length === 0) return [];

  // Filter frames with no text or invalid text
  const validFrames = frames
    .filter(f => f.ocrText && f.ocrText.trim().length > 0)
    .sort((a, b) => a.timestamp - b.timestamp);

  const blocks: SubtitleBlock[] = [];
  if (validFrames.length === 0) return [];

  let currentBlock: SubtitleBlock = {
    id: 1,
    startTime: validFrames[0].timestamp,
    endTime: validFrames[0].timestamp + settings.interval,
    text: validFrames[0].ocrText || ""
  };

  for (let i = 1; i < validFrames.length; i++) {
    const frame = validFrames[i];
    const similarity = getSimilarity(currentBlock.text, frame.ocrText || "");

    // If text is similar and temporal gap is small, extend current subtitle
    if (similarity > settings.similarityThreshold && (frame.timestamp - currentBlock.endTime) <= settings.interval * 1.5) {
      currentBlock.endTime = frame.timestamp + settings.interval;
    } else {
      // New subtitle block
      blocks.push({ ...currentBlock });
      currentBlock = {
        id: blocks.length + 1,
        startTime: frame.timestamp,
        endTime: frame.timestamp + settings.interval,
        text: frame.ocrText || ""
      };
    }
  }
  blocks.push(currentBlock);

  return blocks;
};

const formatSRTTime = (seconds: number): string => {
  const date = new Date(0);
  date.setMilliseconds(seconds * 1000);
  const hh = date.getUTCHours().toString().padStart(2, '0');
  const mm = date.getUTCMinutes().toString().padStart(2, '0');
  const ss = date.getUTCSeconds().toString().padStart(2, '0');
  const ms = date.getUTCMilliseconds().toString().padStart(3, '0');
  return `${hh}:${mm}:${ss},${ms}`;
};

export const generateSRT = (blocks: SubtitleBlock[]): string => {
  return blocks.map((block, index) => {
    return `${index + 1}\n${formatSRTTime(block.startTime)} --> ${formatSRTTime(block.endTime)}\n${block.text}\n`;
  }).join('\n');
};
