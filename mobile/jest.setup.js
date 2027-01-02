/* global jest */
// Screens read the safe-area insets; without the provider of the root layout the hook fails.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

// Tests run in the dark scheme, the primary one; React Native's own mock answers "light".
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(() => 'dark'),
}));
