import { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { dbService } from '@/services/database';

export default function IndexScreen() {
  const router = useRouter();

  useEffect(() => {
    initializeAndRedirect();
  }, []);

  const initializeAndRedirect = async () => {
    try {
      await dbService.init();
      router.replace('/(tabs)/study');
    } catch (error) {
      console.error('Initialization error:', error);
      router.replace('/(tabs)/study');
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.loadingText}>Loading...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  loadingText: {
    fontSize: 16,
    color: '#666',
  },
});
