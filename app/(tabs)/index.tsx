import { useEffect } from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { dbService } from '@/services/database';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
  Easing,
} from 'react-native-reanimated';

const { width } = Dimensions.get('window');
const CIRCLE_SIZE = 200;
const OUTER_CIRCLE_RADIUS = 100;
const INNER_CIRCLE_RADIUS = 70;
const DOTS_COUNT = 12;

export default function IndexScreen() {
  const router = useRouter();
  const progress = useSharedValue(0);
  const dotOpacity = useSharedValue(0.3);

  useEffect(() => {
    initializeAndRedirect();
    
    // Animate progress bar - continuous rotation
    progress.value = withRepeat(
      withTiming(1, {
        duration: 2000,
        easing: Easing.linear,
      }),
      -1,
      false
    );
    
    // Animate loading dots
    dotOpacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 500 }),
        withTiming(0.3, { duration: 500 })
      ),
      -1,
      true
    );
  }, []);

  const initializeAndRedirect = async () => {
    try {
      await dbService.init();
      setTimeout(() => {
        router.replace('/(tabs)/study');
      }, 2000);
    } catch (error) {
      console.error('Initialization error:', error);
      setTimeout(() => {
        router.replace('/(tabs)/study');
      }, 2000);
    }
  };

  const progressAnimatedStyle = useAnimatedStyle(() => {
    const rotation = progress.value * 360;
    return {
      transform: [{ rotate: `${rotation}deg` }],
    };
  });

  const dotAnimatedStyle = useAnimatedStyle(() => ({
    opacity: dotOpacity.value,
  }));

  // Generate dots around inner circle
  const generateDots = () => {
    const dots = [];
    for (let i = 0; i < DOTS_COUNT; i++) {
      const angle = (i * 360) / DOTS_COUNT;
      const radian = (angle * Math.PI) / 180;
      const x = Math.cos(radian) * INNER_CIRCLE_RADIUS;
      const y = Math.sin(radian) * INNER_CIRCLE_RADIUS;
      dots.push({ x, y, angle });
    }
    return dots;
  };

  const dots = generateDots();

  return (
    <View style={styles.container}>
      {/* Circular Progress Graphic */}
      <View style={styles.circleContainer}>
        {/* Outer Circle (Light Blue) */}
        <View style={styles.outerCircle} />
        
        {/* Progress Bar Segment - animated rotating */}
        <Animated.View style={[styles.progressSegmentContainer, progressAnimatedStyle]}>
          <View style={styles.progressSegment} />
        </Animated.View>

        {/* Inner Circle (Teal) */}
        <View style={styles.innerCircle} />

        {/* Dots around inner circle */}
        {dots.map((dot, index) => (
          <Animated.View
            key={index}
            style={[
              styles.dot,
              {
                left: CIRCLE_SIZE / 2 + dot.x - 4,
                top: CIRCLE_SIZE / 2 + dot.y - 4,
              },
              dotAnimatedStyle,
            ]}
          />
        ))}

        {/* Owl Icon in center */}
        <View style={styles.owlContainer}>
          <Ionicons name="school" size={48} color="#0a7ea4" />
        </View>
      </View>

      {/* Book Icon with Pencil */}
      <View style={styles.bookIconContainer}>
        <Ionicons name="book" size={32} color="#0a7ea4" />
        <View style={styles.pencilContainer}>
          <Ionicons name="create" size={20} color="#0a7ea4" />
        </View>
      </View>

      {/* Title */}
      <Text style={styles.title}>English Master</Text>

      {/* Tagline */}
      <Text style={styles.tagline}>Learn English with flashcards & tests</Text>

      {/* Loading Text with Dots */}
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading</Text>
        <Animated.View style={[styles.loadingDots, dotAnimatedStyle]}>
          <Text style={styles.loadingDot}>.</Text>
          <Text style={styles.loadingDot}>.</Text>
          <Text style={styles.loadingDot}>.</Text>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 20,
  },
  circleContainer: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    marginBottom: 40,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  outerCircle: {
    position: 'absolute',
    width: OUTER_CIRCLE_RADIUS * 2,
    height: OUTER_CIRCLE_RADIUS * 2,
    borderRadius: OUTER_CIRCLE_RADIUS,
    borderWidth: 8,
    borderColor: '#B3E5FC',
  },
  progressSegmentContainer: {
    position: 'absolute',
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  progressSegment: {
    width: 8,
    height: 50,
    backgroundColor: '#64B5F6',
    borderRadius: 4,
    marginTop: 0,
  },
  innerCircle: {
    position: 'absolute',
    width: INNER_CIRCLE_RADIUS * 2,
    height: INNER_CIRCLE_RADIUS * 2,
    borderRadius: INNER_CIRCLE_RADIUS,
    borderWidth: 4,
    borderColor: '#0a7ea4',
  },
  dot: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#64B5F6',
  },
  owlContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#E0F7FA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bookIconContainer: {
    marginBottom: 24,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pencilContainer: {
    position: 'absolute',
    top: -8,
    right: -12,
    transform: [{ rotate: '45deg' }],
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
    textAlign: 'center',
  },
  tagline: {
    fontSize: 14,
    color: '#666',
    marginBottom: 40,
    textAlign: 'center',
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
  },
  loadingText: {
    fontSize: 14,
    color: '#999',
  },
  loadingDots: {
    flexDirection: 'row',
    marginLeft: 4,
  },
  loadingDot: {
    fontSize: 14,
    color: '#999',
  },
});
