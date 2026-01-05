import React, { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

interface AnimatedProgressBarProps {
  progress: number; // 0-100
  height?: number;
  showPercentage?: boolean;
}

export default function AnimatedProgressBar({
  progress,
  height = 8,
  showPercentage = true,
}: AnimatedProgressBarProps) {
  const width = useSharedValue(0);
  const opacity = useSharedValue(0);

  useEffect(() => {
    width.value = withSpring(progress, {
      damping: 15,
      stiffness: 100,
    });
    opacity.value = withTiming(1, { duration: 300 });
  }, [progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    width: `${width.value}%`,
    opacity: opacity.value,
  }));

  return (
    <View style={styles.container}>
      <View style={[styles.progressBar, { height }]}>
        <Animated.View style={[styles.progressFill, { height }, animatedStyle]} />
      </View>
      {showPercentage && (
        <Text style={styles.percentage}>{Math.round(progress)}%</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressBar: {
    flex: 1,
    backgroundColor: '#e0e0e0',
    borderRadius: 4,
    marginRight: 12,
    overflow: 'hidden',
  },
  progressFill: {
    backgroundColor: '#0a7ea4',
    borderRadius: 4,
  },
  percentage: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0a7ea4',
    minWidth: 50,
  },
});

