import {
  DefaultTheme,
  NavigationContainer,
  useNavigation,
  type Theme,
} from "@react-navigation/native";
import {
  createNativeStackNavigator,
  type NativeStackNavigationProp,
  type NativeStackScreenProps,
} from "@react-navigation/native-stack";
import HomeScreen from "../screens/HomeScreen";
import ReportScreen from "../screens/ReportScreen";
import type { EvidenceReport } from "../shared/types";
import { colors } from "../theme/colors";

/** Every route in the app and the params it expects. */
export type RootStackParamList = {
  Home: undefined;
  Report: { report: EvidenceReport };
};

/** Props for a screen in the root stack, e.g. `RootScreenProps<"Home">`. */
export type RootScreenProps<RouteName extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, RouteName>;

export type RootNavigation = NativeStackNavigationProp<RootStackParamList>;

/** Typed navigation for components that are not rendered by a screen. */
export function useRootNavigation() {
  return useNavigation<RootNavigation>();
}

const Stack = createNativeStackNavigator<RootStackParamList>();

const navigationTheme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.accent,
    background: colors.canvas,
    card: colors.surface,
    text: colors.ink,
    border: colors.border,
    notification: colors.accent,
  },
};

export default function RootNavigator() {
  return (
    <NavigationContainer theme={navigationTheme}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.canvas },
        }}
      >
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen
          name="Report"
          component={ReportScreen}
          options={{ animation: "slide_from_right", gestureEnabled: true }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
