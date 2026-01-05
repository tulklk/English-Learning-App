import AnimatedLessonCard from '@/components/AnimatedLessonCard';
import { dbService, Lesson, UserProgress } from '@/services/database';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
    Alert,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';

interface LessonWithProgress extends Lesson {
  progress?: UserProgress;
  cardCount: number;
  studiedCount: number;
}

interface GroupedLessons {
  [category: string]: {
    [difficulty: string]: LessonWithProgress[];
  };
}

export default function LessonsScreen() {
  const router = useRouter();
  const [lessons, setLessons] = useState<LessonWithProgress[]>([]);
  const [groupedLessons, setGroupedLessons] = useState<GroupedLessons>({});
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());
  const [selectedCategory, setSelectedCategory] = useState<string>('TOEIC'); // Default to TOEIC

  const loadLessons = useCallback(async () => {
    try {
      // Ensure database is initialized and IELTS lessons are added if needed
      await dbService.init();
      
      const allLessons = await dbService.getAllLessons();
      const allProgress = await dbService.getAllUserProgress();
      
      const lessonsWithProgress = await Promise.all(
        allLessons.map(async (lesson) => {
          const flashcards = await dbService.getFlashcardsByLessonId(lesson.id);
          const progress = allProgress.find((p) => p.lessonId === lesson.id);
          const studiedCount = await dbService.getStudiedFlashcardsCount(lesson.id);
          console.log(`[Lessons] Lesson "${lesson.title}": ${studiedCount}/${flashcards.length} studied`);
          return {
            ...lesson,
            progress,
            cardCount: flashcards.length,
            studiedCount,
          };
        })
      );
      
      console.log(`[Lessons] Loaded ${lessonsWithProgress.length} lessons with progress`);

      setLessons(lessonsWithProgress);
      groupLessonsByCategoryAndDifficulty(lessonsWithProgress);
    } catch (error) {
      console.error('Error loading lessons:', error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      console.log('Lessons tab focused, reloading lessons...');
      loadLessons();
    }, [loadLessons])
  );

  const groupLessonsByCategoryAndDifficulty = (lessonsList: LessonWithProgress[]) => {
    const grouped: GroupedLessons = {};
    
    lessonsList.forEach((lesson) => {
      if (!grouped[lesson.category]) {
        grouped[lesson.category] = {};
      }
      if (!grouped[lesson.category][lesson.difficulty]) {
        grouped[lesson.category][lesson.difficulty] = [];
      }
      grouped[lesson.category][lesson.difficulty].push(lesson);
    });

    // Sort difficulties: Beginner -> Intermediate -> Advanced
    const difficultyOrder = ['Beginner', 'Intermediate', 'Advanced'];
    Object.keys(grouped).forEach((category) => {
      const sorted: { [difficulty: string]: LessonWithProgress[] } = {};
      difficultyOrder.forEach((difficulty) => {
        if (grouped[category][difficulty]) {
          sorted[difficulty] = grouped[category][difficulty];
        }
      });
      grouped[category] = sorted;
    });

    setGroupedLessons(grouped);
    
    // Only expand Beginner sections by default
    const beginnerSections = new Set<string>();
    Object.keys(grouped).forEach((category) => {
      // Only add Beginner difficulty sections
      if (grouped[category]['Beginner']) {
        beginnerSections.add(`${category}-Beginner`);
      }
    });
    setExpandedSections(beginnerSections);
  };

  const toggleSection = (sectionKey: string) => {
    const newExpanded = new Set(expandedSections);
    if (newExpanded.has(sectionKey)) {
      newExpanded.delete(sectionKey);
    } else {
      newExpanded.add(sectionKey);
    }
    setExpandedSections(newExpanded);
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

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.appTitle}>English Master</Text>
        <Text style={styles.subtitle}>Learn English with flashcards & tests</Text>
      </View>

      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionHeaderTop}>
            <Text style={styles.sectionTitle}>Your Lessons</Text>
            <TouchableOpacity
              style={styles.createButton}
              onPress={() => router.push('/create-lesson')}
            >
              <Ionicons name="add-circle" size={28} color="#0a7ea4" />
            </TouchableOpacity>
          </View>
          <Text style={styles.sectionSubtitle}>Choose a lesson to start learning</Text>
        </View>

        {/* Category Selector Tabs */}
        <View style={styles.categoryTabs}>
          <TouchableOpacity
            style={[
              styles.categoryTab,
              selectedCategory === 'TOEIC' && styles.categoryTabActive,
            ]}
            onPress={() => setSelectedCategory('TOEIC')}
          >
            <Text
              style={[
                styles.categoryTabText,
                selectedCategory === 'TOEIC' && styles.categoryTabTextActive,
              ]}
            >
              TOEIC
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.categoryTab,
              selectedCategory === 'IELTS' && styles.categoryTabActive,
            ]}
            onPress={() => setSelectedCategory('IELTS')}
          >
            <Text
              style={[
                styles.categoryTabText,
                selectedCategory === 'IELTS' && styles.categoryTabTextActive,
              ]}
            >
              IELTS
            </Text>
          </TouchableOpacity>
        </View>

        {/* Grouped Lessons by Category and Difficulty - Only show selected category */}
        {groupedLessons[selectedCategory] && (() => {
          const categoryLessons = groupedLessons[selectedCategory];
          const difficultyOrder = ['Beginner', 'Intermediate', 'Advanced'];
          
          return (
            <View style={styles.categorySection}>
              {/* Category Header */}
              <View style={styles.categoryHeader}>
                <Text style={styles.categoryTitle}>{selectedCategory}</Text>
                <Text style={styles.categoryCount}>
                  {Object.values(categoryLessons).reduce((sum, lessons) => sum + lessons.length, 0)} lessons
                </Text>
              </View>

              {/* Difficulty Sections */}
              {difficultyOrder.map((difficulty) => {
                const difficultyLessons = categoryLessons[difficulty];
                if (!difficultyLessons || difficultyLessons.length === 0) return null;

                const sectionKey = `${selectedCategory}-${difficulty}`;
                const isExpanded = expandedSections.has(sectionKey);
                const difficultyColors = getDifficultyColor(difficulty);

                return (
                  <View key={sectionKey} style={styles.difficultySection}>
                    {/* Difficulty Header */}
                    <TouchableOpacity
                      style={styles.difficultyHeader}
                      onPress={() => toggleSection(sectionKey)}
                    >
                      <View style={[styles.difficultyBadge, { backgroundColor: difficultyColors.bg }]}>
                        <Text style={[styles.difficultyText, { color: difficultyColors.text }]}>
                          {difficulty}
                        </Text>
                      </View>
                      <Text style={styles.difficultyCount}>{difficultyLessons.length} lessons</Text>
                      <Ionicons
                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                        size={20}
                        color="#666"
                        style={styles.chevronIcon}
                      />
                    </TouchableOpacity>

                    {/* Lessons List */}
                    {isExpanded && (
                      <View style={styles.lessonsList}>
                        {difficultyLessons.map((lesson, index) => (
                          <AnimatedLessonCard
                            key={lesson.id}
                            title={lesson.title}
                            category={lesson.category}
                            difficulty={lesson.difficulty}
                            icon={lesson.icon}
                            cardCount={lesson.cardCount}
                            studiedCount={lesson.studiedCount}
                            difficultyColors={difficultyColors}
                            onStudy={() => handleStudy(lesson.id)}
                            onTest={() => handleTest(lesson.id)}
                            onDelete={() => handleDelete(lesson.id, lesson.title)}
                            index={index}
                          />
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          );
        })()}

        {/* Show message if no lessons in selected category */}
        {!groupedLessons[selectedCategory] && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyStateText}>No lessons available for {selectedCategory}</Text>
          </View>
        )}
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
  sectionHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    flex: 1,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: '#666',
  },
  createButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f0f8ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12,
  },
  categoryTabs: {
    flexDirection: 'row',
    marginHorizontal: 20,
    marginBottom: 20,
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    padding: 4,
  },
  categoryTab: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryTabActive: {
    backgroundColor: '#0a7ea4',
  },
  categoryTabText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
  },
  categoryTabTextActive: {
    color: '#fff',
  },
  lessonsList: {
    paddingHorizontal: 20,
  },
  emptyState: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyStateText: {
    fontSize: 16,
    color: '#999',
    textAlign: 'center',
  },
  categorySection: {
    marginBottom: 24,
    paddingHorizontal: 20,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 2,
    borderBottomColor: '#0a7ea4',
  },
  categoryTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#0a7ea4',
  },
  categoryCount: {
    fontSize: 14,
    color: '#666',
    fontWeight: '600',
  },
  difficultySection: {
    marginBottom: 16,
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  difficultyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#fff',
  },
  difficultyCount: {
    flex: 1,
    fontSize: 14,
    color: '#666',
    marginLeft: 12,
  },
  chevronIcon: {
    marginLeft: 8,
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
});

