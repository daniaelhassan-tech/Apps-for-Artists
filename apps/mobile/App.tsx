import { PIGMENTS } from '@afa/paint-data';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';

export default function App() {
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <View style={styles.headerWrap}>
        <Text style={styles.header}>Apps for Artists</Text>
        <Text style={styles.subheader}>v0.1 palette · {PIGMENTS.length} pigments</Text>
      </View>
      <ScrollView contentContainerStyle={styles.grid}>
        {PIGMENTS.map((pigment) => (
          <View key={pigment.id} style={styles.tile}>
            <View style={[styles.swatch, { backgroundColor: pigment.masstoneHex }]} />
            <Text style={styles.tileName} numberOfLines={2}>
              {pigment.name}
            </Text>
            <Text style={styles.tileCode}>{pigment.ciCode}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#FAFAF7',
  },
  headerWrap: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
  },
  header: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1C1C1A',
    letterSpacing: -0.5,
  },
  subheader: {
    fontSize: 14,
    color: '#7A7A75',
    marginTop: 4,
  },
  grid: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  tile: {
    width: '48%',
    marginBottom: 14,
    padding: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 4,
    elevation: 1,
  },
  swatch: {
    width: '100%',
    height: 90,
    borderRadius: 10,
    marginBottom: 10,
  },
  tileName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1C1C1A',
    minHeight: 32,
  },
  tileCode: {
    fontSize: 11,
    color: '#7A7A75',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
});
