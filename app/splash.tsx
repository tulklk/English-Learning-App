import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { dbService } from '@/services/database';
import { Ionicons } from '@expo/vector-icons';

const { width, height } = Dimensions.get('window');

export default function SplashScreen() {
  const router = useRouter();
  const [currentPage, setCurrentPage] = useState(0);

  useEffect(() => {
    initializeApp();
  }, []);

  const initializeApp = async () => {
    try {
      // Initialize database
      await dbService.init();
      
      // Show splash for 2 seconds, then navigate
      setTimeout(() => {
        router.replace('/(tabs)/study');
      }, 2000);
    } catch (error) {
      console.error('Initialization error:', error);
      // Still navigate even if there's an error
      setTimeout(() => {
        router.replace('/(tabs)/study');
      }, 2000);
    }
  };

  return (
    <LinearGradient
      colors={['#1e88e5', '#42a5f5', '#64b5f6']}
      style={styles.container}
    >
      <View style={styles.content}>
        {/* Book Icon with Glass Effect */}
        <View style={styles.iconContainer}>
          <View style={styles.glassEffect}>
            <Ionicons name="book" size={80} color="#fff" />
          </View>
        </View>

        {/* App Title */}
        <Text style={styles.title}>English Master</Text>

        {/* Tagline */}
        <Text style={styles.tagline}>
          ✨ Learn • Practice • Master ✨
        </Text>

        {/* Pagination Dots */}
        <View style={styles.dotsContainer}>
          <View style={[styles.dot, styles.dotActive]} />
          <View style={styles.dot} />
          <View style={styles.dot} />
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainer: {
    marginBottom: 40,
  },
  glassEffect: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 24,
    padding: 32,
    backdropFilter: 'blur(10px)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  title: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 16,
    textAlign: 'center',
  },
  tagline: {
    fontSize: 18,
    color: '#fff',
    textAlign: 'center',
    marginBottom: 60,
  },
  dotsContainer: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 40,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
  },
  dotActive: {
    width: 24,
    backgroundColor: '#fff',
  },
});

