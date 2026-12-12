import 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import CameraScreen from './src/screens/CameraScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { AppLockGate } from './src/components/AppLockGate';
import { SettingsProvider, useSettings } from './src/storage/settings';
import { useMonetTheme } from './src/theme/useMonetTheme';

function Root() {
  const { settings, loaded } = useSettings();
  const theme = useMonetTheme();

  if (!loaded) return <View style={{ flex: 1, backgroundColor: theme.background }} />;

  return (
    <AppLockGate>
      {settings.onboarded ? (
        <>
          <CameraScreen />
          <StatusBar style="light" />
        </>
      ) : (
        <>
          <OnboardingScreen />
          <StatusBar style={theme.statusBar} />
        </>
      )}
    </AppLockGate>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SettingsProvider>
          <Root />
        </SettingsProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
