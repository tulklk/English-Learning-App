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
  studiedCount?: number;
  testResults?: {
    'multiple-choice'?: { score: number; totalQuestions: number };
    'fill-blank'?: { score: number; totalQuestions: number };
    'matching'?: { score: number; totalQuestions: number };
  };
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
  studiedCount = 0,
  testResults,
  difficultyColors,
  onStudy,
  onTest,
  onDelete,
  index,
}: AnimatedLessonCardProps) {
  // Debug: Log studiedCount
  useEffect(() => {
    if (studiedCount > 0) {
      console.log(`[AnimatedLessonCard] "${title}": ${studiedCount} studied`);
    }
  }, [studiedCount, title]);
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
          <Text style={styles.lessonTitle} numberOfLines={2} ellipsizeMode="tail">
            {title}
          </Text>
          <Text style={styles.lessonCategory} numberOfLines={1} ellipsizeMode="tail">
            {category}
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
      <View style={styles.metaRow}>
        <View style={[styles.difficultyBadge, { backgroundColor: difficultyColors.bg }]}>
          <Text style={[styles.difficultyText, { color: difficultyColors.text }]}>
            {difficulty}
          </Text>
        </View>
        <View style={styles.cardCountContainer}>
          <View>
            <Text style={styles.cardCount}>{cardCount} flashcards</Text>
            {studiedCount !== undefined && studiedCount > 0 && (
              <Text style={styles.studiedCount}>{studiedCount} studied</Text>
            )}
            {testResults && (
              <View style={styles.testResultsContainer}>
                {testResults['multiple-choice'] && (
                  <View style={styles.testResultBadge}>
                    {testResults['multiple-choice'].score === testResults['multiple-choice'].totalQuestions ? (
                      <View style={styles.testResultPerfect}>
                        <Ionicons name="checkmark-circle" size={12} color="#4CAF50" />
                        <Text style={styles.testResultTextPerfect}>
                          MC: {testResults['multiple-choice'].score}/{testResults['multiple-choice'].totalQuestions}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.testResultWithErrors}>
                        <Ionicons name="alert-circle" size={12} color="#F44336" />
                        <Text style={styles.testResultTextWithErrors}>
                          MC: {testResults['multiple-choice'].score}/{testResults['multiple-choice'].totalQuestions}
                        </Text>
                      </View>
                    )}
                  </View>
                )}
                {testResults['fill-blank'] && (
                  <View style={styles.testResultBadge}>
                    {testResults['fill-blank'].score === testResults['fill-blank'].totalQuestions ? (
                      <View style={styles.testResultPerfect}>
                        <Ionicons name="checkmark-circle" size={12} color="#4CAF50" />
                        <Text style={styles.testResultTextPerfect}>
                          FB: {testResults['fill-blank'].score}/{testResults['fill-blank'].totalQuestions}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.testResultWithErrors}>
                        <Ionicons name="alert-circle" size={12} color="#F44336" />
                        <Text style={styles.testResultTextWithErrors}>
                          FB: {testResults['fill-blank'].score}/{testResults['fill-blank'].totalQuestions}
                        </Text>
                      </View>
                    )}
                  </View>
                )}
                {testResults['matching'] && (
                  <View style={styles.testResultBadge}>
                    {testResults['matching'].score === testResults['matching'].totalQuestions ? (
                      <View style={styles.testResultPerfect}>
                        <Ionicons name="checkmark-circle" size={12} color="#4CAF50" />
                        <Text style={styles.testResultTextPerfect}>
                          MT: {testResults['matching'].score}/{testResults['matching'].totalQuestions}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.testResultWithErrors}>
                        <Ionicons name="alert-circle" size={12} color="#F44336" />
                        <Text style={styles.testResultTextWithErrors}>
                          MT: {testResults['matching'].score}/{testResults['matching'].totalQuestions}
                        </Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
            )}
          </View>
        </View>
      </View>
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
    fontSize: 15,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
    lineHeight: 20,
  },
  lessonCategory: {
    fontSize: 12,
    color: '#666',
  },
  deleteButton: {
    padding: 4,
    marginLeft: 8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 12,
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
  cardCountContainer: {
    flex: 1,
    alignItems: 'flex-end',
  },
  cardCount: {
    fontSize: 14,
    color: '#666',
    textAlign: 'right',
  },
  studiedCount: {
    fontSize: 12,
    color: '#0a7ea4',
    fontWeight: '600',
    marginTop: 2,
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
  testResultsContainer: {
    marginTop: 4,
    gap: 2,
  },
  testResultBadge: {
    marginTop: 2,
  },
  testResultPerfect: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
    gap: 4,
  },
  testResultTextPerfect: {
    fontSize: 10,
    color: '#2E7D32',
    fontWeight: '600',
  },
  testResultWithErrors: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
    gap: 4,
  },
  testResultTextWithErrors: {
    fontSize: 10,
    color: '#C62828',
    fontWeight: '600',
  },
});

