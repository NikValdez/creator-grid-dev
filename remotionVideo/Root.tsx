import { Composition, getInputProps } from 'remotion'

import { MyComposition } from './Composition'
import React from 'react'

export const RemotionRoot: React.FC = () => {
  const inputProps = getInputProps()

  console.log('Input Props', inputProps)
  return (
    <>
      <Composition
        id="MyComposition"
        component={MyComposition}
        durationInFrames={inputProps.durationInFrames as number}
        fps={30}
        width={300}
        height={530}
        defaultProps={{
          videos: [],
          durationInFrames: 60,
          overlayText: undefined,
        }}
      />
    </>
  )
}
