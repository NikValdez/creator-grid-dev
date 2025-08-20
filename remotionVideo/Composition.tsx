import { AbsoluteFill, Sequence, Video, useCurrentFrame, useVideoConfig } from 'remotion'

import React from 'react'

export const MyComposition: React.FC<{
  videos: string[]
  durationInFrames: number
  overlayText?: string
}> = ({ videos, durationInFrames, overlayText }) => {
  const { width } = useVideoConfig()
  const frame = useCurrentFrame()

  // Calculate duration per video
  const framesPerVideo = Math.floor(durationInFrames / videos.length)

  return (
    <AbsoluteFill style={{ backgroundColor: 'black' }}>
      {/* Render videos sequentially */}
      {videos.map((videoSrc, index) => {
        const startFrame = index * framesPerVideo
        const endFrame =
          index === videos.length - 1
            ? durationInFrames // Last video gets remaining frames
            : (index + 1) * framesPerVideo
        const videoDuration = endFrame - startFrame

        return (
          <Sequence key={index} from={startFrame} durationInFrames={videoDuration}>
            <Video
              src={videoSrc}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
              }}
            />
          </Sequence>
        )
      })}

      {/* Optional text overlay on first video */}
      {overlayText && frame < framesPerVideo && (
        <Sequence from={0} durationInFrames={framesPerVideo}>
          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              width: '90%',
              textAlign: 'center',
              fontSize: Math.round(width * 0.08),
              fontFamily: 'Arial, sans-serif',
              fontWeight: 'bold',
              color: 'white',
              padding: '20px',
              backgroundColor: 'rgba(0, 0, 0, 0.5)',
              borderRadius: '10px',
              textShadow: '2px 2px 4px rgba(0,0,0,0.8)',
            }}
          >
            {overlayText}
          </div>
        </Sequence>
      )}
    </AbsoluteFill>
  )
}
