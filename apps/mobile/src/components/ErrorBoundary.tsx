/*
 * Root JS error boundary. Catches any render or module-load error inside
 * the React tree and renders a calm fallback with the message + stack.
 *
 * Native crashes (e.g. a TurboModule init failure) still take down the
 * process — only Hermes-side errors are catchable here. But if the JS
 * tree throws (e.g. a screen file fails to load), this surfaces enough
 * info to debug without the user staring at a blank closed app.
 */

import { Component, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from '../theme';

interface State {
  err: Error | null;
}

interface Props {
  children: ReactNode;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { err: null };

  static getDerivedStateFromError(err: Error): State {
    return { err };
  }

  componentDidCatch(err: Error, info: { componentStack?: string }) {
    // eslint-disable-next-line no-console
    console.error('[ErrorBoundary]', err, info.componentStack);
  }

  render() {
    if (this.state.err) {
      return (
        <View style={styles.root}>
          <ScrollView contentContainerStyle={styles.scroll}>
            <Text style={styles.title}>Something broke.</Text>
            <Text style={styles.body}>
              The app caught a JS error before it could finish loading. The detail below tells the
              developer what to fix.
            </Text>
            <View style={styles.errBox}>
              <Text style={styles.errName}>{this.state.err.name}</Text>
              <Text style={styles.errMessage}>{this.state.err.message}</Text>
              {this.state.err.stack && <Text style={styles.errStack}>{this.state.err.stack}</Text>}
            </View>
          </ScrollView>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  scroll: { padding: space.s4, paddingTop: space.s6 },
  title: {
    fontSize: type.displayL,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.5,
    marginBottom: space.s3,
  },
  body: {
    fontSize: type.bodyM,
    color: colors.inkSoft,
    lineHeight: type.bodyM * 1.5,
    marginBottom: space.s4,
  },
  errBox: {
    padding: space.s4,
    borderRadius: radius.card,
    backgroundColor: colors.paperWarm,
    borderWidth: 1,
    borderColor: colors.warm,
    gap: space.s2,
  },
  errName: {
    fontSize: type.bodyM,
    fontWeight: '700',
    color: colors.warm,
  },
  errMessage: {
    fontSize: type.bodyM,
    color: colors.ink,
    fontFamily: 'Courier',
  },
  errStack: {
    fontSize: type.bodyS,
    color: colors.inkSoft,
    fontFamily: 'Courier',
    marginTop: space.s2,
  },
});
