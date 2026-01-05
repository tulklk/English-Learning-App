import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withDelay,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';

interface AnimatedLessonCardProps {
  title: string;
  category: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  icon: string;
  cardCount: number;
  difficultyColors: { bg: string; text: string };
  onStudy: () => void;
  onTest: () => void;
  onDelete?: () => void;
  index: number;
}

export default function AnimatedLessonCard({
  title,
  category,
  difficulty,
  icon,
  cardCount,
  difficultyColors,
  onStudy,
  onTest,
  onDelete,
  index,
}: AnimatedLessonCardProps) {
  const translateY = useSharedValue(50);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.9);

  useEffect(() => {
    translateY.value = withDelay(
      index * 100,
      withSpring(0, { damping: 15, stiffness: 100 })
    );
    opacity.value = withDelay(
      index * 100,
      withSpring(1, { damping: 15, stiffness: 100 })
    );
    scale.value = withDelay(
      index * 100,
      withSpring(1, { damping: 15, stiffness: 100 })
    );
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <Animated.View style={[styles.lessonCard, animatedStyle]}>
      <View style={styles.lessonCardHeader}>
        <View style={styles.lessonIconContainer}>
          <Text style={styles.lessonIcon}>{icon}</Text>
        </View>
        <View style={styles.lessonInfo}>
          <Text style={styles.lessonTitle}>{title}</Text>
          <Text style={styles.lessonCategory}>{category}</Text>
        </View>
        <View style={styles.headerRight}>
          <View style={[styles.difficultyBadge, { backgroundColor: difficultyColors.bg }]}>
            <Text style={[styles.difficultyText, { color: difficultyColors.text }]}>
              {difficulty}
            </Text>
          </View>
          {onDelete && (
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={onDelete}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="trash-outline" size={20} color="#d32f2f" />
            </TouchableOpacity>
          )}
        </View>
      </View>
      <Text style={styles.cardCount}>{cardCount} flashcards</Text>
      <View style={styles.actionButtons}>
        <TouchableOpacity style={styles.studyButton} onPress={onStudy}>
          <Ionicons name="play" size={16} color="#fff" />
          <Text style={styles.studyButtonText}>Study</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.testButton} onPress={onTest}>
          <Ionicons name="document-text" size={16} color="#666" />
          <Text style={styles.testButtonText}>Test</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  lessonCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  lessonCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  lessonIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#f5f5f5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  lessonIcon: {
    fontSize: 24,
  },
  lessonInfo: {
    flex: 1,
  },
  lessonTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  lessonCategory: {
    fontSize: 14,
    color: '#666',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  difficultyBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  difficultyText: {
    fontSize: 12,
    fontWeight: '600',
  },
  deleteButton: {
    padding: 4,
  },
  cardCount: {
    fontSize: 14,
    color: '#666',
    marginBottom: 16,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  studyButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a7ea4',
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
  },
  studyButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  testButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
  },
  testButtonText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
  },
});

