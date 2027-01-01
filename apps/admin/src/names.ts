import { readLandmarks } from '@nawaina/api-client';
import type { NamedPoint } from '@nawaina/web/map';
import { useEffect, useState } from 'react';
import { ask, hasFailed } from './request.tsx';

/** The approved names, which everybody may read. Without them the map still shows the way. */
export function useNames() {
  const [names, setNames] = useState<NamedPoint[]>();
  useEffect(() => {
    ask((signal) => readLandmarks({ signal })).then((answer) => {
      if (!hasFailed(answer)) setNames(answer.landmarks);
    });
  }, []);
  return names;
}
