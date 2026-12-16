import { View } from 'react-native';

/**
 * Root entry screen (`/`) deliberately renders an empty container while the
 * single root guard in `_layout.tsx` performs deterministic initial routing.
 */
export default function IndexScreen() {
  return <View style={{ flex: 1 }} />;
}
