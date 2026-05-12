import * as Application from 'expo-application';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

interface Props {
  visible: boolean;
  onClose: () => void;
  stats: { bestScore: number; roundsPlayed: number };
}

export function InfoModal({ visible, onClose, stats }: Props) {
  const { bestScore, roundsPlayed } = stats;
  const versionLabel = `${Application.nativeApplicationVersion ?? '1.0.0'} (${
    Application.nativeBuildVersion ?? '1'
  })`;

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <ScrollView contentContainerStyle={styles.scroll}>
            <Text style={styles.title}>Ultramarine</Text>
            <Text style={styles.subtitle}>A calm color-mixing game</Text>

            <View style={styles.divider} />

            <Text style={styles.sectionTitle}>How to play</Text>
            <Text style={styles.body}>
              A target color appears at the top. Tap pigments from the palette to add them to your
              mix. Match the target as closely as you can. Your score reflects how close your mix is
              to the target on a perceptual color scale.
            </Text>

            <Text style={styles.sectionTitle}>Your stats</Text>
            <Text style={styles.body}>
              Best score: {bestScore.toFixed(0)} / 100{'\n'}
              Rounds played: {roundsPlayed}
            </Text>

            <View style={styles.divider} />

            <Text style={styles.footer}>Version {versionLabel}</Text>
            <Text style={styles.footer}>Forebuilder LLC</Text>
          </ScrollView>

          <Pressable style={styles.closeButton} onPress={onClose} accessibilityRole="button">
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  sheet: {
    backgroundColor: '#fff',
    borderRadius: 16,
    maxHeight: '80%',
    width: '100%',
    maxWidth: 480,
    overflow: 'hidden',
  },
  scroll: {
    padding: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#283593',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 16,
  },
  divider: {
    height: 1,
    backgroundColor: '#E0E0E0',
    marginVertical: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#283593',
    marginBottom: 8,
    marginTop: 8,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    color: '#333',
  },
  footer: {
    fontSize: 12,
    color: '#999',
    textAlign: 'center',
  },
  closeButton: {
    paddingVertical: 16,
    backgroundColor: '#283593',
    alignItems: 'center',
  },
  closeText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
