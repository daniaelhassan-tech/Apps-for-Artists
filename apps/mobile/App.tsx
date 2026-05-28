/*
 * Shell entry. Composes a small RootStack (Orientation + Main) with a
 * Drawer inside Main that surfaces the hamburger menu and every
 * journey-level destination.
 *
 * Modes never live in this file. The mode runtime is mounted inside
 * mode-specific wrapper screens (TodaysMix, PhotoMatch, ValueLesson)
 * which each delegate to game-shell's <ModeHost>.
 */

import 'react-native-gesture-handler';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createDrawerNavigator } from '@react-navigation/drawer';
import { ALL_MODES } from '@afa/modes';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { ErrorBoundary } from './src/components/ErrorBoundary';
import { DrawerContent } from './src/navigation/DrawerContent';
import { DevPanel } from './src/screens/DevPanel';
import { Home } from './src/screens/Home';
import { Orientation } from './src/screens/Orientation';
import { CustomSetPicker } from './src/screens/CustomSetPicker';
import { FreePractice } from './src/screens/FreePractice';
import { MyStudio } from './src/screens/MyStudio';
import { PhotoMatch } from './src/screens/PhotoMatch';
import { StudioPass } from './src/screens/StudioPass';
import { SwapSet } from './src/screens/SwapSet';
import { Placeholder } from './src/screens/Placeholder';
import { Practice } from './src/screens/Practice';
import { Settings } from './src/screens/Settings';
import { TodaysMix } from './src/screens/TodaysMix';
import { ValueLesson } from './src/screens/ValueLesson';
import { loadJourneyState } from './src/lib/journeyState';
import { colors } from './src/theme';

type RootStackParamList = {
  Orientation: undefined;
  Main: undefined;
};

type DrawerParamList = {
  Home: undefined;
  TodaysMix: undefined;
  Practice: undefined;
  ValueLesson: undefined;
  FreePractice: undefined;
  PhotoMatch: undefined;
  MyStudio: undefined;
  SwapSet: undefined;
  CustomSetPicker: undefined;
  StudioPass: undefined;
  Settings: undefined;
  DevPanel: undefined;
};

const RootStack = createNativeStackNavigator<RootStackParamList>();
const Drawer = createDrawerNavigator<DrawerParamList>();

export default function App() {
  if (ALL_MODES.length === 0) {
    throw new Error('No game modes registered — check modes/index.ts');
  }

  const initialState = loadJourneyState();
  const initialRoute: keyof RootStackParamList = initialState.orientationDone
    ? 'Main'
    : 'Orientation';

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={styles.root}>
        <SafeAreaProvider>
          <NavigationContainer>
            <RootStack.Navigator
              initialRouteName={initialRoute}
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.paper },
              }}
            >
              <RootStack.Screen name="Orientation">
                {({ navigation }) => (
                  <SafeAreaView style={styles.root}>
                    <Orientation onBegin={() => navigation.replace('Main')} />
                  </SafeAreaView>
                )}
              </RootStack.Screen>
              <RootStack.Screen name="Main" component={MainDrawer} />
            </RootStack.Navigator>
          </NavigationContainer>
          <StatusBar style="auto" />
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}

function MainDrawer() {
  return (
    <Drawer.Navigator
      drawerContent={(props) => <DrawerContent {...props} />}
      screenOptions={{
        headerShown: false,
        drawerStyle: { backgroundColor: colors.paper, width: 280 },
        sceneStyle: { backgroundColor: colors.paper },
      }}
    >
      <Drawer.Screen name="Home">
        {({ navigation }) => (
          <SafeAreaView style={styles.root}>
            <Home
              onOpenDrawer={() => navigation.openDrawer()}
              onOpenStudio={() => navigation.navigate('MyStudio')}
              onBeginTodaysMix={() => navigation.navigate('TodaysMix')}
              onTryAgain={() => navigation.navigate('TodaysMix')}
              onShare={() => navigation.navigate('Home')}
            />
          </SafeAreaView>
        )}
      </Drawer.Screen>
      <Drawer.Screen name="TodaysMix">
        {({ navigation }) => (
          <SafeAreaView style={styles.root}>
            <TodaysMix
              onOpenDrawer={() => navigation.openDrawer()}
              onCleared={() => navigation.navigate('Home')}
            />
          </SafeAreaView>
        )}
      </Drawer.Screen>
      <Drawer.Screen name="Practice">
        {({ navigation }) => (
          <SafeAreaView style={styles.root}>
            <Practice
              onOpenDrawer={() => navigation.openDrawer()}
              onOpenValueLesson={() => navigation.navigate('ValueLesson')}
              onOpenFreePractice={() => navigation.navigate('FreePractice')}
            />
          </SafeAreaView>
        )}
      </Drawer.Screen>
      <Drawer.Screen name="ValueLesson" options={{ drawerItemStyle: { display: 'none' } }}>
        {({ navigation }) => (
          <SafeAreaView style={styles.root}>
            <ValueLesson onBack={() => navigation.navigate('Practice')} />
          </SafeAreaView>
        )}
      </Drawer.Screen>
      <Drawer.Screen name="FreePractice" options={{ drawerItemStyle: { display: 'none' } }}>
        {({ navigation }) => (
          <SafeAreaView style={styles.root}>
            <FreePractice onBack={() => navigation.navigate('Practice')} />
          </SafeAreaView>
        )}
      </Drawer.Screen>
      <Drawer.Screen name="PhotoMatch">
        {({ navigation }) => (
          <SafeAreaView style={styles.root}>
            <PhotoMatch onOpenDrawer={() => navigation.openDrawer()} />
          </SafeAreaView>
        )}
      </Drawer.Screen>
      <Drawer.Screen name="MyStudio">
        {({ navigation }) => (
          <SafeAreaView style={styles.root}>
            <MyStudio
              onOpenDrawer={() => navigation.openDrawer()}
              onOpenSwapSet={() => navigation.navigate('SwapSet')}
            />
          </SafeAreaView>
        )}
      </Drawer.Screen>
      <Drawer.Screen name="SwapSet" options={{ drawerItemStyle: { display: 'none' } }}>
        {({ navigation }) => (
          <SafeAreaView style={styles.root}>
            <SwapSet
              onOpenDrawer={() => navigation.openDrawer()}
              onOpenCustomPicker={() => navigation.navigate('CustomSetPicker')}
              onOpenStudioPass={() => navigation.navigate('StudioPass')}
            />
          </SafeAreaView>
        )}
      </Drawer.Screen>
      <Drawer.Screen name="CustomSetPicker" options={{ drawerItemStyle: { display: 'none' } }}>
        {({ navigation }) => (
          <SafeAreaView style={styles.root}>
            <CustomSetPicker onBack={() => navigation.navigate('SwapSet')} />
          </SafeAreaView>
        )}
      </Drawer.Screen>
      <Drawer.Screen name="StudioPass">
        {({ navigation }) => (
          <SafeAreaView style={styles.root}>
            <StudioPass
              onOpenDrawer={() => navigation.openDrawer()}
              onPurchased={() => navigation.navigate('Home')}
            />
          </SafeAreaView>
        )}
      </Drawer.Screen>
      <Drawer.Screen name="Settings">
        {({ navigation }) => (
          <SafeAreaView style={styles.root}>
            <Settings
              onBack={() => navigation.navigate('Home')}
              onOpenDevPanel={() => navigation.navigate('DevPanel')}
            />
          </SafeAreaView>
        )}
      </Drawer.Screen>
      <Drawer.Screen name="DevPanel" options={{ drawerItemStyle: { display: 'none' } }}>
        {({ navigation }) => (
          <SafeAreaView style={styles.root}>
            <DevPanel onBack={() => navigation.navigate('Settings')} />
          </SafeAreaView>
        )}
      </Drawer.Screen>
    </Drawer.Navigator>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
});
