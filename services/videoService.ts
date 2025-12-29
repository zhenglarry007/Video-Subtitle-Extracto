
import { VideoFrame } from '../types';

export const extractFrames = async (
  videoFile: File,
  interval: number,
  onProgress: (progress: number, total: number) => void
): Promise<VideoFrame[]> => {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.src = URL.createObjectURL(videoFile);
    video.preload = 'metadata';

    video.onloadedmetadata = async () => {
      const duration = video.duration;
      const frames: VideoFrame[] = [];
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      let currentTime = 0;
      const totalSteps = Math.ceil(duration / interval);

      while (currentTime <= duration) {
        video.currentTime = currentTime;
        
        await new Promise((res) => {
          const seekedHandler = () => {
            video.removeEventListener('seeked', seekedHandler);
            res(null);
          };
          video.addEventListener('seeked', seekedHandler);
        });

        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const base64 = canvas.toDataURL('image/jpeg', 0.8);
          frames.push({
            timestamp: currentTime,
            base64: base64,
            width: canvas.width,
            height: canvas.height
          });
        }

        currentTime += interval;
        onProgress(frames.length, totalSteps);
      }

      URL.revokeObjectURL(video.src);
      resolve(frames);
    };

    video.onerror = (err) => reject(err);
  });
};

/**
 * Crops the bottom part of a base64 image
 * @param base64 The source image
 * @param heightPercentage Percentage from the bottom (0-100)
 */
export const cropBottom = async (base64: string, heightPercentage: number): Promise<string> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const cropHeight = (img.height * heightPercentage) / 100;
      
      canvas.width = img.width;
      canvas.height = cropHeight;
      
      if (ctx) {
        ctx.drawImage(
          img, 
          0, img.height - cropHeight, img.width, cropHeight, // Source
          0, 0, img.width, cropHeight // Destination
        );
      }
      resolve(canvas.toDataURL('image/jpeg', 0.9));
    };
    img.src = base64;
  });
};
