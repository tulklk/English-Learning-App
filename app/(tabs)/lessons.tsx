import AnimatedLessonCard from '@/components/AnimatedLessonCard';
import { dbService, Lesson, UserProgress } from '@/services/database';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
    Alert,
    FlatList,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';

interface LessonWithProgress extends Lesson {
  progress?: UserProgress;
  cardCount: number;
}

export default function LessonsScreen() {
  const router = useRouter();
  const [lessons, setLessons] = useState<LessonWithProgress[]>([]);

  useFocusEffect(
    useCallback(() => {
      loadLessons();
    }, [])
  );

  const loadLessons = async () => {
    const allLessons = await dbService.getAllLessons();
    const allProgress = await dbService.getAllUserProgress();
    
    const lessonsWithProgress = await Promise.all(
      allLessons.map(async (lesson) => {
        const flashcards = await dbService.getFlashcardsByLessonId(lesson.id);
        const progress = allProgress.find((p) => p.lessonId === lesson.id);
        return {
          ...lesson,
          progress,
          cardCount: flashcards.length,
        };
      })
    );

    setLessons(lessonsWithProgress);
  };

  const handleStudy = (lessonId: number) => {
    router.push(`/(tabs)/study?lessonId=${lessonId}`);
  };

  const handleTest = (lessonId: number) => {
    router.push(`/(tabs)/test?lessonId=${lessonId}`);
  };

  const handleDelete = (lessonId: number, lessonTitle: string) => {
    Alert.alert(
      'Delete Lesson',
      `Are you sure you want to delete "${lessonTitle}"? This action cannot be undone.`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await dbService.deleteLesson(lessonId);
              loadLessons(); // Reload the list
            } catch (error) {
              Alert.alert('Error', `Failed to delete lesson: ${error instanceof Error ? error.message : 'Unknown error'}`);
            }
          },
        },
      ]
    );
  };

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'Beginner':
        return { bg: '#E8F5E9', text: '#2E7D32' };
      case 'Intermediate':
        return { bg: '#FFF3E0', text: '#E65100' };
      case 'Advanced':
        return { bg: '#FFEBEE', text: '#C62828' };
      default:
        return { bg: '#E8F5E9', text: '#2E7D32' };
    }
  };

  const renderLessonCard = ({ item, index }: { item: LessonWithProgress; index: number }) => {
    const difficultyColors = getDifficultyColor(item.difficulty);

    return (
      <AnimatedLessonCard
        title={item.title}
        category={item.category}
        difficulty={item.difficulty}
        icon={item.icon}
        cardCount={item.cardCount}
        difficultyColors={difficultyColors}
        onStudy={() => handleStudy(item.id)}
        onTest={() => handleTest(item.id)}
        onDelete={() => handleDelete(item.id, item.title)}
        index={index}
      />
    );
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.appTitle}>English Master</Text>
        <Text style={styles.subtitle}>Learn English with flashcards & tests</Text>
      </View>

      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Your Lessons</Text>
          <Text style={styles.sectionSubtitle}>Choose a lesson to start learning</Text>
        </View>

        <FlatList
          data={lessons}
          renderItem={renderLessonCard}
          keyExtractor={(item) => item.id.toString()}
          scrollEnabled={false}
          contentContainerStyle={styles.lessonsList}
        />

        {/* Create New Lesson Card */}
        <TouchableOpacity
          style={styles.createCard}
          onPress={() => router.push('/create-lesson')}
        >
          <Ionicons name="add" size={48} color="#fff" />
          <Text style={styles.createCardTitle}>Create New Lesson</Text>
          <Text style={styles.createCardSubtitle}>Build your own flashcard set</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    padding: 20,
    paddingTop: 60,
    backgroundColor: '#fff',
  },
  appTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0a7ea4',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  sectionHeader: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: '#666',
  },
  lessonsList: {
    paddingHorizontal: 20,
  },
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
  difficultyBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  difficultyText: {
    fontSize: 12,
    fontWeight: '600',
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
  createCard: {
    backgroundColor: '#0a7ea4',
    borderRadius: 16,
    padding: 32,
    marginHorizontal: 20,
    marginTop: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 150,
  },
  createCardTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
    marginTop: 16,
    marginBottom: 8,
  },
  createCardSubtitle: {
    fontSize: 14,
    color: '#fff',
    opacity: 0.9,
  },
});

