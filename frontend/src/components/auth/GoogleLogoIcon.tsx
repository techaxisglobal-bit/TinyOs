import React from 'react';
import Svg, { Path } from 'react-native-svg';

/** Official four-color Google "G" mark rendered natively with react-native-svg. */
export function GoogleLogoIcon({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M21.805 12.23c0-.68-.06-1.36-.186-2.02H12v3.83h5.505a4.706 4.706 0 0 1-2.04 3.09v2.56h3.296c1.93-1.777 3.044-4.398 3.044-7.46Z"
        fill="#4285F4"
      />
      <Path
        d="M12 22c2.76 0 5.085-.906 6.78-2.46l-3.296-2.56c-.916.623-2.098.976-3.484.976-2.671 0-4.938-1.802-5.747-4.23H2.855v2.64A10.22 10.22 0 0 0 12 22Z"
        fill="#34A853"
      />
      <Path
        d="M6.253 13.726A6.13 6.13 0 0 1 5.93 12c0-.598.106-1.186.323-1.726V7.634H2.855A10.22 10.22 0 0 0 1.77 12c0 1.652.398 3.216 1.085 4.366l3.398-2.64Z"
        fill="#FBBC05"
      />
      <Path
        d="M12 6.044c1.504 0 2.85.518 3.911 1.53l2.927-2.927C17.078 2.989 14.756 2 12 2A10.22 10.22 0 0 0 2.855 7.634l3.398 2.64C7.062 7.846 9.329 6.044 12 6.044Z"
        fill="#EA4335"
      />
    </Svg>
  );
}
