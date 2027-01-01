// Screens read the safe-area insets; without the provider of the root layout the hook fails.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
